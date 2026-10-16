import { create } from "zustand";

/**
 * Evidence being pointed at on a source sheet. Boxes are in the sheet's page
 * units (PDF points, top-left origin). Kept out of the main studio store: it is
 * transient view state, never part of a job or its persistence.
 */
export type EvidenceHighlightBox = {
  bbox: [number, number, number, number];
  raw: string;
};

export type EvidenceHighlight = {
  documentId: string;
  label: string;
  boxes: EvidenceHighlightBox[];
};

type EvidenceHighlightStore = {
  highlight: EvidenceHighlight | null;
  show: (highlight: EvidenceHighlight) => void;
  clear: () => void;
};

export const useEvidenceHighlight = create<EvidenceHighlightStore>((set) => ({
  highlight: null,
  show: (highlight) => set({ highlight }),
  clear: () => set({ highlight: null }),
}));
