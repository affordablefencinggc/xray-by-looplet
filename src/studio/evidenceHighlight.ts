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
  /** The project that produced this transient evidence selection. */
  projectId: string;
  documentId: string;
  /** The exact immutable source revision whose page coordinates the boxes use. */
  sourceSha256: string;
  label: string;
  boxes: EvidenceHighlightBox[];
};

/**
 * The only source scope in which a transient highlight may be shown.  It is
 * deliberately separate from the visible box data so callers cannot mistake a
 * matching document ID for a matching project source.
 */
export type EvidenceHighlightSource = {
  projectId: string | null | undefined;
  documentId: string | null | undefined;
  sourceSha256: string | null | undefined;
};

const hasIdentity = (value: unknown): value is string =>
  typeof value === "string" && value.trim().length > 0;

/**
 * Returns a highlight only for its exact project and immutable source bytes.
 * Legacy highlights without a project or source hash fail closed rather than
 * appearing while a copied project with the same document ID is open.
 */
export function evidenceHighlightForSource(
  highlight: EvidenceHighlight | null | undefined,
  source: EvidenceHighlightSource | null | undefined,
): EvidenceHighlight | null {
  if (!highlight || !source) return null;
  if (
    !hasIdentity(highlight.projectId) ||
    !hasIdentity(highlight.documentId) ||
    !hasIdentity(highlight.sourceSha256) ||
    !hasIdentity(source.projectId) ||
    !hasIdentity(source.documentId) ||
    !hasIdentity(source.sourceSha256)
  ) return null;
  return highlight.projectId === source.projectId &&
    highlight.documentId === source.documentId &&
    highlight.sourceSha256 === source.sourceSha256
    ? highlight
    : null;
}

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
