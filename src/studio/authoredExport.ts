/**
 * A drawing X-Ray made itself from the person's own design: "Authored design revision 42.pdf" (the quantity snapshot kept when the design is synced to the material
 * register) and "Reviewed alteration revision 42 basis ....pdf". It is not a plan someone else drew, so it is not traced into a 3D model, and its first sheet is at the
 * scale the design's own sheet was drawn at, so it needs no calibration step.
 */
const AUTHORED_EXPORT_NAME = /^(?:Authored design revision \d+|Reviewed alteration revision \d+ basis .+)\.pdf$/;

export function isAuthoredDesignExportName(name: string | null | undefined): boolean {
  return typeof name === "string" && AUTHORED_EXPORT_NAME.test(name);
}

/** The first sheet of an authored export is the design's own sheet; its scale ratio is the design sheet's scale, between 1:1 and 1:1000. */
export function authoredExportScale(sheetScale: unknown): number | null {
  const ratio = Number(sheetScale);
  return Number.isFinite(ratio) && ratio >= 1 && ratio <= 1000 ? ratio : null;
}

export const AUTHORED_EXPORT_SCALE_EVIDENCE = (ratio: number) => `Made by X-Ray from the person's own design: the first sheet was drawn at 1:${ratio}, so no scale had to be read or typed.`;
