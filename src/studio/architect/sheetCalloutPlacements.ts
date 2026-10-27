import { CALLOUT_RADIUS_MM } from "./sheetCallouts.ts";

/**
 * D-12: where a cross-sheet reference is drawn on its sheet.
 *
 * A reference (sheetReferenceRules.ts) is a record in the sheet register. A placement says where on its own sheet that reference is printed as a callout. It is
 * part of the design (`calloutPlacements` in the architect project, optional, so earlier designs stay valid): it prints on the issued sheet, so it is saved,
 * backed up, restored and undone with the design. The position is in paper millimetres from the sheet's top-left corner, the bubble's centre.
 */
export const CALLOUT_PLACEMENT_LIMIT = 200;
export type CalloutPlacement = { referenceId: string; x: number; y: number };

/** The sheet frame is 8 mm in from the paper edge; the title block takes the bottom 42 mm (see exportDrawingPdf and the paper preview). */
const FRAME_MM = 8, TITLE_BLOCK_MM = 42;

/**
 * Put a reference's callout at a point on a sheet of this paper size (millimetres). A reference has one place; placing it again moves it. When the ids of the
 * references that still exist are given, the places of references that have been removed are dropped from the result.
 */
export function placeCallout(
  list: readonly CalloutPlacement[],
  referenceId: string,
  at: { x: number; y: number },
  paper: readonly [number, number],
  existingReferenceIds?: ReadonlySet<string>,
): CalloutPlacement[] {
  const margin = FRAME_MM + CALLOUT_RADIUS_MM;
  const [w, h] = paper;
  const lowest = h - TITLE_BLOCK_MM - CALLOUT_RADIUS_MM - 2;
  if (!Number.isFinite(at.x) || !Number.isFinite(at.y) || at.x < margin || at.x > w - margin || at.y < margin || at.y > lowest)
    throw Error("Place the callout inside the sheet's frame, above the title block.");
  const placement = { referenceId, x: Math.round(at.x * 10) / 10, y: Math.round(at.y * 10) / 10 };
  const kept = existingReferenceIds ? list.filter((p) => p.referenceId === referenceId || existingReferenceIds.has(p.referenceId)) : [...list];
  if (kept.some((p) => p.referenceId === referenceId)) return kept.map((p) => (p.referenceId === referenceId ? placement : p));
  if (kept.length >= CALLOUT_PLACEMENT_LIMIT) throw Error("The design has the maximum number of placed callouts.");
  return [...kept, placement];
}

export function removeCalloutPlacement(list: readonly CalloutPlacement[], referenceId: string): CalloutPlacement[] {
  return list.filter((p) => p.referenceId !== referenceId);
}
