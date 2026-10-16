/**
 * Decides whether the engine's current drawing of a CAD sheet is the sheet a job
 * was measured on.
 *
 * Measurements are stored in the sheet's page units, so what must hold is the
 * coordinate space: the page size and the scale. Byte-for-byte equality of the
 * PDF is the strongest evidence, but an engine upgrade can improve how a
 * drawing is rendered without moving a single point; refusing that would make
 * every recorded job unviewable for no reason. Anything that cannot be shown to
 * share the coordinate space is refused, never guessed.
 */
export type RecordedCadSheet = {
  pdfSha256: string;
  widthPt?: number;
  heightPt?: number;
  ratio: string | null;
  mmPerPt: number | null;
};

export type DrawnCadSheet = {
  pdfSha256: string;
  widthPt: number;
  heightPt: number;
  ratio: string | null;
  mmPerPt: number | null;
};

const PAGE_TOLERANCE_PT = 0.01;
const SCALE_TOLERANCE = 1e-9;

export function reproducesRecordedSheet(recorded: RecordedCadSheet, drawn: DrawnCadSheet): boolean {
  if (recorded.pdfSha256 === drawn.pdfSha256) return true;
  // Sheets recorded before page geometry was kept cannot be shown to match.
  if (recorded.widthPt === undefined || recorded.heightPt === undefined) return false;
  if (Math.abs(recorded.widthPt - drawn.widthPt) > PAGE_TOLERANCE_PT) return false;
  if (Math.abs(recorded.heightPt - drawn.heightPt) > PAGE_TOLERANCE_PT) return false;
  if (recorded.ratio !== drawn.ratio) return false;
  if (recorded.mmPerPt === null || drawn.mmPerPt === null) return recorded.mmPerPt === drawn.mmPerPt;
  return Math.abs(recorded.mmPerPt - drawn.mmPerPt) <= SCALE_TOLERANCE * Math.max(1, Math.abs(recorded.mmPerPt));
}
