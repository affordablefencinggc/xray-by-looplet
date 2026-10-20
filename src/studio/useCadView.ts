import { useEffect, useMemo, useState } from "react";
import type { PlanBinary } from "./documentContract";
import { requestCadView, type CadView } from "./cadView.ts";
import { reproducesRecordedSheet } from "./cadSheetGuard.ts";
import { useStudio } from "./store";

export type CadViewState = {
  /** none: this document keeps the legacy renderer. */
  status: "none" | "loading" | "ready" | "error";
  view: CadView | null;
  error: string | null;
};

const NONE: CadViewState = { status: "none", view: null, error: null };

type CadViewDocument = {
  id: string;
  sha256?: string | null;
  kind?: string;
};

type CadViewBinary = Pick<PlanBinary, "documentId" | "sha256" | "kind">;

/** State needed to establish that a runtime CAD view belongs to the active project. */
export type CadViewSourceScopeState = {
  job: {
    id: string;
    activeDocumentId: string | null;
    documents: readonly CadViewDocument[];
  };
  activePlanProjectId: string | null;
  activePlanBinary: CadViewBinary | null;
};

/** The full identity of a CAD view while it is allowed to exist in this UI session. */
export type CadViewSourceScope = {
  projectId: string;
  documentId: string;
  sourceSha256: string;
};

function nonEmpty(value: string | null | undefined): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function sourceHash(value: string | null | undefined): string | null {
  return typeof value === "string" && /^[a-f0-9]{64}$/i.test(value) ? value.toLowerCase() : null;
}

/**
 * Fail closed while a project transition is in flight. A copied document ID
 * and hash never prove that the new project owns the old project's loaded
 * bytes; `activePlanProjectId` is the ownership boundary.
 */
export function cadViewSourceScope(
  state: CadViewSourceScopeState,
  binary: CadViewBinary | null = state.activePlanBinary,
): CadViewSourceScope | null {
  const active = state.activePlanBinary;
  const projectId = state.job.id;
  if (!active || !binary || !nonEmpty(projectId) || state.activePlanProjectId !== projectId) return null;
  if (
    active.documentId !== binary.documentId ||
    sourceHash(active.sha256) !== sourceHash(binary.sha256) ||
    active.kind !== binary.kind ||
    state.job.activeDocumentId !== binary.documentId
  ) return null;
  const sourceSha256 = sourceHash(binary.sha256);
  if (!sourceSha256 || !nonEmpty(binary.documentId)) return null;
  const document = state.job.documents.find((item) => item.id === binary.documentId);
  if (!document || sourceHash(document.sha256) !== sourceSha256) return null;
  if (document.kind && binary.kind !== document.kind) return null;
  return { projectId, documentId: binary.documentId, sourceSha256 };
}

/** Recheck a settled async response before it can update CAD view state. */
export function cadViewSourceScopeMatches(
  state: CadViewSourceScopeState,
  expected: CadViewSourceScope,
): boolean {
  const current = cadViewSourceScope(state);
  return current !== null &&
    current.projectId === expected.projectId &&
    current.documentId === expected.documentId &&
    current.sourceSha256 === expected.sourceSha256;
}

/**
 * The PDF sheet for a CAD document, when the document was imported with one.
 *
 * Whether a document uses the sheet is recorded once on its revision
 * (`cadView`), never decided here. A recorded sheet is only drawn when the
 * engine reproduces exactly the bytes the job was measured on; anything else is
 * an explicit error, not a silent switch back to a different coordinate space.
 */
export function useCadViewFor(binary: PlanBinary | null): CadViewState {
  const job = useStudio(state => state.job);
  const activePlanProjectId = useStudio(state => state.activePlanProjectId);
  const activePlanBinary = useStudio(state => state.activePlanBinary);
  const sourceScope = useMemo(
    () => cadViewSourceScope({ job, activePlanProjectId, activePlanBinary }, binary),
    [job, activePlanProjectId, activePlanBinary, binary],
  );
  const recorded = sourceScope
    ? (job.documents.find(item => item.id === sourceScope.documentId)?.cadView ?? null)
    : null;
  const expectedPdf = recorded?.pdfSha256 ?? null;
  const recordedSheet = recorded;
  const [state, setState] = useState<{ key: string; value: CadViewState } | null>(null);
  const key = sourceScope && expectedPdf
    ? JSON.stringify(["xray.cad-view/runtime-v2", sourceScope.projectId, sourceScope.documentId, sourceScope.sourceSha256, expectedPdf])
    : null;

  useEffect(() => {
    if (!binary || !sourceScope || !expectedPdf || binary.kind !== "dxf" || !key) return;
    let cancelled = false;
    requestCadView(binary.bytes, binary.sha256, {
      cacheScope: { projectId: sourceScope.projectId, documentId: sourceScope.documentId },
    })
      .then(view => {
        if (cancelled || !cadViewSourceScopeMatches(useStudio.getState(), sourceScope)) return;
        const page = view.map.pages[0];
        const same = recordedSheet !== null && reproducesRecordedSheet(
          recordedSheet,
          { pdfSha256: view.pdfSha256, widthPt: page.widthPt, heightPt: page.heightPt, ratio: page.ratio, mmPerPt: page.mmPerPt },
        );
        if (!same) {
          setState({ key, value: { status: "error", view: null, error: "The CAD sheet this job was measured on can no longer be reproduced by the engine. Measurements were not moved; re-import the drawing to redraw it." } });
        } else setState({ key, value: { status: "ready", view, error: null } });
      })
      .catch(reason => {
        if (cancelled || !cadViewSourceScopeMatches(useStudio.getState(), sourceScope)) return;
        const message = reason instanceof Error ? reason.message : "The CAD sheet could not be drawn.";
        setState({ key, value: { status: "error", view: null, error: `This drawing was measured on a CAD sheet that is unavailable here. ${message}` } });
      });
    return () => { cancelled = true; };
  }, [binary, sourceScope, expectedPdf, recordedSheet, key]);

  if (!binary || !sourceScope || !expectedPdf || binary.kind !== "dxf" || !key) return NONE;
  if (state?.key === key) return state.value;
  return { status: "loading", view: null, error: null };
}
