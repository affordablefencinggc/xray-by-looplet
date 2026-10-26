import { WALL_THICKNESS_MAX_MM, WALL_THICKNESS_MIN_MM } from "./planTrace.ts";

/** What the person typed as a wall thickness, in millimetres, or null when it is not a plain number the reader can use (60 to 400, at most two decimals). */
export function parseWallThickness(text: string): number | null {
  const trimmed = text.trim();
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(trimmed)) return null;
  const value = Number(trimmed);
  return value >= WALL_THICKNESS_MIN_MM && value <= WALL_THICKNESS_MAX_MM ? value : null;
}

/** The sentence that goes with the question: the drawn line weight is offered as something to check, never as the answer. */
export function wallThicknessHint(suggestedMm: number | null): string {
  return suggestedMm === null
    ? "The lines on this sheet are hairlines or very heavy, so they do not say how thick the walls are."
    : `The lines on this sheet are drawn about ${suggestedMm} mm wide at the sheet's scale. A drawn line weight is not always the wall thickness, so check it.`;
}

/** The note under a model that was built from single lines: what it rests on, in plain words. */
export function strokedWallsNote(thicknessMm: number): string {
  return `Built from single lines with the ${thicknessMm} mm wall thickness you typed. The drawing does not say how thick these walls are, and every long straight line on the sheet counts as a wall.`;
}
