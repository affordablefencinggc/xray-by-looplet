import type { SourceBuilding } from "./sourceBuilding.ts";

/**
 * What the person should know about HOW the walls of a traced model were read, beyond the counts: the walls came from a pale tint or are thicker than
 * the usual limit, or some wall-like shapes were left out. Said in the view itself, not only in the collapsed limits, because a model that looks
 * finished but is missing part of the building is worse than a refusal.
 */
export function planTraceReadNotes(summary: SourceBuilding["summary"]): string[] {
  const notes: string[] = [];
  if (summary.readMode === "tinted")
    notes.push("The walls on this sheet are painted in a pale tint, paler than the dark fill this reader normally needs, so the most common wall-like fill was read as the walls. Check the model against the plan.");
  if (summary.readMode === "thick")
    notes.push(`Some walls are thicker than 400 mm (up to ${Math.round(summary.thicknessMm?.max ?? 0)} mm). They were read as masonry or retaining walls, and their thickness is measured from the drawing.`);
  const thick = summary.excludedThickBands ?? 0;
  if (thick > 0)
    notes.push(`${thick} filled band${thick === 1 ? "" : "s"} thicker than 400 mm ${thick === 1 ? "was" : "were"} not read as ${thick === 1 ? "a wall" : "walls"}. If the building has thicker walls, they are missing from this model.`);
  const outside = summary.excludedOutsideRegion ?? 0;
  if (outside > 0)
    notes.push(`${outside} wall-like band${outside === 1 ? "" : "s"} outside the area the drawing occupies ${outside === 1 ? "was" : "were"} not used (a title block or a frame is the usual reason). If part of the building is missing from the model, this is why.`);
  return notes;
}

/**
 * The opening count with what is known about the openings: "13 openings (4 doors, 3 windows, 6 not classified)". A door is an opening a swing arc sits on,
 * a window one that paired interior tracks confirm; the rest are not classified, because a gap says nothing on its own. An older scene without the
 * classification gets the plain count.
 */
export function openingsText(summary: SourceBuilding["summary"]): string {
  const breakdown = openingsBreakdown(summary);
  return breakdown === null ? `${summary.openings} openings` : `${summary.openings} openings (${breakdown})`;
}

/** "2 doors, 0 windows, 1 not classified", or null for an older scene that was never classified. */
function openingsBreakdown(summary: SourceBuilding["summary"]): string | null {
  const { doors, unclassifiedOpenings } = summary;
  if (doors === undefined || unclassifiedOpenings === undefined) return null;
  const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;
  return `${plural(doors, "door")}, ${plural(summary.ruleConfirmedWindows ?? 0, "window")}, ${unclassifiedOpenings} not classified`;
}

/** The line shown with the model about its openings, or null for an older scene that was never classified. A bare gap is never guessed to be a door or a window. */
export function openingsNote(summary: SourceBuilding["summary"]): string | null {
  const breakdown = openingsBreakdown(summary);
  if (breakdown === null) return null;
  return `Openings: ${summary.openings} (${breakdown}). A door has a swing arc drawn on it; a window has paired interior lines confirming it; a bare gap is not guessed.`;
}
