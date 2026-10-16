import { useEffect, useState } from "react";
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

/**
 * The PDF sheet for a CAD document, when the document was imported with one.
 *
 * Whether a document uses the sheet is recorded once on its revision
 * (`cadView`), never decided here. A recorded sheet is only drawn when the
 * engine reproduces exactly the bytes the job was measured on; anything else is
 * an explicit error, not a silent switch back to a different coordinate space.
 */
export function useCadViewFor(binary: PlanBinary | null): CadViewState {
  const recorded = useStudio(state =>
    binary ? (state.job.documents.find(item => item.id === binary.documentId)?.cadView ?? null) : null);
  const expectedPdf = recorded?.pdfSha256 ?? null;
  const recordedSheet = recorded;
  const documentId = binary?.documentId ?? null;
  const sha = binary?.sha256 ?? null;
  const [state, setState] = useState<{ key: string; value: CadViewState } | null>(null);
  const key = `${documentId}:${sha}:${expectedPdf}`;

  useEffect(() => {
    if (!binary || !expectedPdf || binary.kind !== "dxf") return;
    let cancelled = false;
    requestCadView(binary.bytes, binary.sha256)
      .then(view => {
        if (cancelled) return;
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
        if (cancelled) return;
        const message = reason instanceof Error ? reason.message : "The CAD sheet could not be drawn.";
        setState({ key, value: { status: "error", view: null, error: `This drawing was measured on a CAD sheet that is unavailable here. ${message}` } });
      });
    return () => { cancelled = true; };
  }, [binary, expectedPdf, recordedSheet, key]);

  if (!binary || !expectedPdf || binary.kind !== "dxf") return NONE;
  if (state?.key === key) return state.value;
  return { status: "loading", view: null, error: null };
}
