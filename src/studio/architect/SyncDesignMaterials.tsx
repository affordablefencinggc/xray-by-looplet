import { useDesignConfirmation } from "./useDesignConfirmation";
﻿import { useRef, useState } from "react";
import { restoreMaterialDatabase, saveMaterialDatabase } from "../projectMaterialsPersistence";
import { inspectPlanBytes } from "../documents";
import { useStudio } from "../store";
import {
  designMaterialSyncBlockedReason,
  designSyncSummary,
  ifcViewerCoverageForDesign,
  syncDesignMaterials,
} from "./materialBridge";
import { parseIfcSourceModelTag } from "../formats/ifcMaterialBridge";
import type { ProjectMaterials } from "../construction/projectMaterials";
import { exportMaterialSnapshotPdf } from "./sheets";
import type { ArchitectProject } from "./model";
import type { AlterationBasis } from "./alterationStage";
import { AUTHORED_EXPORT_SCALE_EVIDENCE, authoredExportScale } from "../authoredExport";
import { saveScaleRecovery } from "../scaleRecovery";

/**
 * A material sync creates an authored source PDF before writing its register rows. The generated
 * document has to stay bound to the same open project and design revision at each write boundary.
 */
export type DesignMaterialSyncScope = Readonly<{
  projectId: string;
  designRevision: number;
  documentId?: string;
  sourceSha256?: string;
}>;

export type DesignMaterialSyncState = Readonly<{
  job: { id: string; activeDocumentId: string | null };
  activePlanProjectId: string | null;
  activePlanBinary: { documentId: string; sha256: string } | null;
}>;

export function designMaterialSyncScopeMatches(
  state: DesignMaterialSyncState,
  currentDesign: Pick<ArchitectProject, "id" | "revision">,
  expected: DesignMaterialSyncScope,
): boolean {
  if (
    currentDesign.id !== expected.projectId ||
    currentDesign.revision !== expected.designRevision ||
    state.job.id !== expected.projectId
  )
    return false;
  if (expected.documentId === undefined || expected.sourceSha256 === undefined) return true;
  const binary = state.activePlanBinary;
  return (
    state.job.activeDocumentId === expected.documentId &&
    state.activePlanProjectId === expected.projectId &&
    binary?.documentId === expected.documentId &&
    binary.sha256 === expected.sourceSha256
  );
}

export function SyncDesignMaterials({
  project: p,
  register,
  basis,
  onError,
  onSynced,
}: {
  project: ArchitectProject;
  register?: ProjectMaterials | null;
  basis?: AlterationBasis | null;
  onError: (s: string) => void;
  onSynced?: () => void;
}) {
  const { confirmDesign, confirmation } = useDesignConfirmation();
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    latest = useRef(p);
  latest.current = p;
  const ifcCoverage = ifcViewerCoverageForDesign(p, register);
  const awaitingIfcRegister = register === null && parseIfcSourceModelTag(p.notes) !== null;
  const blockedReason = designMaterialSyncBlockedReason(p, basis);
  if (ifcCoverage) {
    return (
      <p
        role="status"
        className="arch-note"
        data-testid="design-ifc-covered-badge"
      >
        <strong>{ifcCoverage.summary}</strong> · 0 unsynced duplicates (source: {ifcCoverage.sourceName} in Takeoff → Project material takeoff).
      </p>
    );
  }
  if (awaitingIfcRegister) {
    return (
      <p role="status" className="arch-note" data-testid="design-ifc-covered-loading">
        Checking IFC Viewer takeoff coverage…
      </p>
    );
  }
  return (
    <>
      <button
        className="design-sync-btn"
        disabled={busy || !!blockedReason}
        onClick={async () => {
          setBusy(true);
          setMessage("");
          try {
            const syncScope: DesignMaterialSyncScope = {
              projectId: p.id,
              designRevision: p.revision,
            };
            const blocked = designMaterialSyncBlockedReason(p, basis);
            if (blocked) throw Error(blocked);
            const session = await restoreMaterialDatabase(p.id);
            if (session.blocked)
              throw Error(session.error ?? "Material register recovery required.");
            const counts = designSyncSummary(p, session.value, basis);
            if (counts.ifcCovered) {
              setMessage(`${counts.ifcCovered.summary} · 0 unsynced duplicates.`);
              onSynced?.();
              return;
            }
            if (counts.blockedReason) throw Error(counts.blockedReason);
            if (!counts.add && !counts.update && !counts.retire) {
              setMessage("Material register already matches this design revision.");
              return;
            }
            const prompt = basis
              ? `Sync reviewed alteration work quantities? Add ${counts.add}, update ${counts.update}, retire ${counts.retire} rows to zero. Basis: ${basis.reference}. A source PDF snapshot will be saved. Source-plan takeoffs remain separate.`
              : `Sync authored design quantities? Add ${counts.add}, update ${counts.update}, retire ${counts.retire} rows to zero. A source PDF snapshot will be saved. Source-plan takeoffs remain separate.`;
            if (!(await confirmDesign(prompt)))
              return;
            const snapshot = await exportMaterialSnapshotPdf(p),
              name = basis
                ? `Reviewed alteration revision ${p.revision} basis ${basis.reference.slice(0, 30)}.pdf`
                : `Authored design revision ${p.revision}.pdf`,
              imported = await inspectPlanBytes({ name, bytes: snapshot.bytes, source: "web" });
            if (!designMaterialSyncScopeMatches(useStudio.getState(), latest.current, syncScope))
              throw Error("Design changed during preparation. Retry sync.");
            await useStudio.getState().importPlan(imported);
            // The sheet is X-Ray's own, drawn at the design's sheet scale: it is calibrated now, so the next day it does not ask for a scale or a calibration.
            try {
              const ratio = authoredExportScale(p.sheet.scale), now = useStudio.getState();
              if (ratio && now.sheet === 0) {
                const recoveryKey = saveScaleRecovery(window.localStorage, now.sheet, { projectId: now.job.id, revision: now.job.revision, sha256: imported.binary.sha256, calibration: now.currentCalibration });
                now.applyPrintedSheetScale(ratio, AUTHORED_EXPORT_SCALE_EVIDENCE(ratio), now.job.revision, recoveryKey);
              }
            } catch { /* the quantities sync does not depend on the sheet scale */ }
            const sourceScope: DesignMaterialSyncScope = {
              ...syncScope,
              documentId: imported.binary.documentId,
              sourceSha256: imported.binary.sha256,
            };
            if (!designMaterialSyncScopeMatches(useStudio.getState(), latest.current, sourceScope))
              throw Error("Design, project or generated source changed before material sync. Retry sync.");
            const next = syncDesignMaterials(
              p,
              session.value,
              {
                sha256: imported.binary.sha256,
                name,
                pageCount: snapshot.pageCount,
                discipline: "Architectural",
              },
              basis,
            );
            // This last source-aware recheck is intentionally adjacent to the material
            // write. A copied document ID and SHA alone must not author rows in a new project.
            if (!designMaterialSyncScopeMatches(useStudio.getState(), latest.current, sourceScope))
              throw Error("Design, project or generated source changed before material rows were saved. Retry sync.");
            const saved = await saveMaterialDatabase(session, next);
            if (!designMaterialSyncScopeMatches(useStudio.getState(), latest.current, sourceScope))
              throw Error("Design, project or generated source changed while material rows were saved. Retry sync.");
            if (saved.error) throw Error(saved.error);
            onSynced?.();
            setMessage(
              `${counts.add} added, ${counts.update} updated, ${counts.retire} retired. Source PDF saved; review in Components → Project material takeoff.`,
            );
          } catch (e) {
            onError(e instanceof Error ? e.message : String(e));
          } finally {
            setBusy(false);
          }
        }}
      >
        {busy ? "Saving evidence and quantities…" : "Sync to project material register"}
      </button>
      {blockedReason && <p role="status" className="arch-note">{blockedReason}</p>}
      {message && (
        <p role="status" className="arch-note">
          {message}
        </p>
      )}
      {confirmation}
    </>
  );
}
