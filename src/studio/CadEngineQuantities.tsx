import { useMemo } from "react";
import { CadQuantitiesList } from "./CadQuantitiesList";
import { useEvidenceHighlight } from "./evidenceHighlight";
import { parseTakeoff, resolveEvidence } from "./takeoffResult.ts";
import { useCadViewFor } from "./useCadView";
import { useStudio } from "./store";

/**
 * Quantities the engine read from the active CAD drawing, with the evidence
 * ringed on the sheet. Only offered for a document that was drawn as a CAD
 * sheet at import (DocumentRevision.cadView); every other source keeps its
 * existing quantities workspace.
 */
export function CadEngineQuantities() {
  const activePlanBinary = useStudio(state => state.activePlanBinary);
  const projectId = useStudio(state => state.job.id);
  const activePlanProjectId = useStudio(state => state.activePlanProjectId);
  // During a project change, bytes from the departing project can remain in
  // transient state briefly. Do not read those bytes or stamp their evidence
  // with the arriving project's ID.
  const binary = activePlanProjectId === projectId ? activePlanBinary : null;
  const cad = useCadViewFor(binary);
  const show = useEvidenceHighlight(state => state.show);
  const view = useMemo(
    () => (cad.view ? parseTakeoff(cad.view.takeoff, cad.view.map) : null),
    [cad.view],
  );

  if (cad.status === "loading") {
    return <div className="integrity-notice" role="status"><strong>Reading quantities</strong><span>The engine is reading the original drawing.</span></div>;
  }
  if (cad.status === "error" || !cad.view) {
    return <div className="integrity-notice" role="alert"><strong>Quantities unavailable</strong><span>{cad.error ?? "The CAD sheet could not be drawn."}</span></div>;
  }
  if (cad.view.takeoffError) {
    return <div className="integrity-notice" role="status"><strong>No engine quantities</strong><span>{cad.view.takeoffError} The sheet is still available to measure on.</span></div>;
  }
  if (!view || !binary) {
    return <div className="integrity-notice" role="status"><strong>No engine quantities</strong><span>The engine found nothing to count or measure in this drawing.</span></div>;
  }

  return (
    <CadQuantitiesList
      view={view}
      onShowEvidence={(label, ids) => {
        // This callback can outlive the render that created it. Re-check the
        // current owner before writing a transient highlight or changing pane.
        const current = useStudio.getState();
        const currentBinary = current.activePlanProjectId === current.job.id
          ? current.activePlanBinary
          : null;
        if (
          current.job.id !== projectId ||
          !currentBinary ||
          currentBinary.documentId !== binary.documentId ||
          currentBinary.sha256 !== binary.sha256
        ) return;
        const boxes = resolveEvidence(view, ids).map((box) => ({ bbox: box.bbox, raw: box.raw }));
        if (boxes.length === 0) return;
        show({
          projectId: current.job.id,
          documentId: currentBinary.documentId,
          sourceSha256: currentBinary.sha256,
          label,
          boxes,
        });
        current.setPane("measure");
      }}
    />
  );
}
