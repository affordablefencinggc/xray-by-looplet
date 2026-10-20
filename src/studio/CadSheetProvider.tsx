import { useContext, useMemo, type ReactNode } from "react";
import {
  CadSheetContext,
  EvidenceHighlightContext,
  type CadSheetState,
  type EvidenceHighlightState,
} from "./DocumentPreview";
import { evidenceHighlightForSource, useEvidenceHighlight } from "./evidenceHighlight";
import { useCadViewFor } from "./useCadView";
import { useStudio } from "./store";

/**
 * Resolves the CAD sheet of the active document once and shares it with every
 * preview of that document, so the sheet view, the measure view and the model
 * overlays all draw the same page and agree on coordinates. Also supplies the
 * evidence currently being pointed at, scoped to the active document.
 */
export function CadSheetProvider({ children }: { children: ReactNode }) {
  const projectId = useStudio(state => state.job.id);
  const activePlanProjectId = useStudio(state => state.activePlanProjectId);
  const activePlanBinary = useStudio(state => state.activePlanBinary);
  // Never let a departing project's still-mounted bytes be rendered under the
  // project that is replacing it. The store marks the owner explicitly.
  const binary = activePlanProjectId === projectId ? activePlanBinary : null;
  const cad = useCadViewFor(binary);
  const highlight = useEvidenceHighlight(state => state.highlight);
  const clear = useEvidenceHighlight(state => state.clear);
  const sourceScope = binary
    ? { projectId, documentId: binary.documentId, sourceSha256: binary.sha256 }
    : null;
  // This selector gates rendering itself. It is deliberately pure: a project
  // that does not own the transient selection must not clear another project's
  // selection while it is merely being viewed.
  const visibleHighlight = evidenceHighlightForSource(highlight, sourceScope);

  const sheet = useMemo<CadSheetState | null>(() => {
    if (!binary || cad.status === "none") return null;
    return {
      documentId: binary.documentId,
      status: cad.status === "ready" ? "ready" : cad.status === "error" ? "error" : "loading",
      pdfBytes: cad.view?.pdfBytes ?? null,
      error: cad.error,
    };
  }, [binary, cad.status, cad.view, cad.error]);

  const evidence = useMemo<EvidenceHighlightState | null>(
    () => (visibleHighlight ? { ...visibleHighlight, clear } : null),
    [visibleHighlight, clear],
  );

  return (
    <CadSheetContext.Provider value={sheet}>
      <EvidenceHighlightContext.Provider value={evidence}>{children}</EvidenceHighlightContext.Provider>
    </CadSheetContext.Provider>
  );
}

/** Says what is ringed on the sheet and lets the user put it away. */
export function EvidenceHighlightNotice() {
  const evidence = useContext(EvidenceHighlightContext);
  if (!evidence) return null;
  return (
    <section className="integrity-notice evidence-notice" role="status" aria-label="Evidence on the sheet">
      <strong>Evidence for {evidence.label}</strong>
      <span>{evidence.boxes.length} {evidence.boxes.length === 1 ? "place" : "places"} ringed on the sheet.</span>
      <button className="pill" type="button" onClick={evidence.clear}>Clear</button>
    </section>
  );
}
