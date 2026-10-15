import { useMemo, type ReactNode } from "react";
import { CadSheetContext, type CadSheetState } from "./DocumentPreview";
import { useCadViewFor } from "./useCadView";
import { useStudio } from "./store";

/**
 * Resolves the CAD sheet of the active document once and shares it with every
 * preview of that document, so the sheet view, the measure view and the model
 * overlays all draw the same page and agree on coordinates.
 */
export function CadSheetProvider({ children }: { children: ReactNode }) {
  const binary = useStudio(state => state.activePlanBinary);
  const cad = useCadViewFor(binary);
  const value = useMemo<CadSheetState | null>(() => {
    if (!binary || cad.status === "none") return null;
    return {
      documentId: binary.documentId,
      status: cad.status === "ready" ? "ready" : cad.status === "error" ? "error" : "loading",
      pdfBytes: cad.view?.pdfBytes ?? null,
      error: cad.error,
    };
  }, [binary, cad.status, cad.view, cad.error]);
  return <CadSheetContext.Provider value={value}>{children}</CadSheetContext.Provider>;
}
