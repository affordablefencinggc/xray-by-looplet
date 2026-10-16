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
  const binary = useStudio(state => state.activePlanBinary);
  const setPane = useStudio(state => state.setPane);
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
        const boxes = resolveEvidence(view, ids).map((box) => ({ bbox: box.bbox, raw: box.raw }));
        if (boxes.length === 0) return;
        show({ documentId: binary.documentId, label, boxes });
        setPane("measure");
      }}
    />
  );
}
