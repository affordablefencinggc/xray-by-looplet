import { calloutLimits } from "./sheetCalloutGeometry.ts";

/**
 * D-12: where a cross-sheet reference is drawn on its sheet.
 *
 * A reference (sheetReferenceRules.ts) is a record in the sheet register. A placement says where on its own sheet that reference is printed as a callout. It is
 * part of the design (`calloutPlacements` in the architect project, optional, so earlier designs stay valid): it prints on the issued sheet, so it is saved,
 * backed up, restored and undone with the design. The position is in paper millimetres from the sheet's top-left corner, the bubble's centre.
 */
export const CALLOUT_PLACEMENT_LIMIT = 200;
export type CalloutPlacement = { referenceId: string; x: number; y: number };

/**
 * Put a reference's callout at a point on a sheet of this paper size (millimetres). A reference has one place; placing it again moves it. When the ids of the
 * references that still exist are given, the places of references that have been removed are dropped from the result. The callout just placed goes last in the
 * list: where two callouts would print on top of each other the later one gives way (sheetCalloutSpacing.ts), so the one a person has just put somewhere is the
 * one that prints beside what was already there.
 */
export function placeCallout(
  list: readonly CalloutPlacement[],
  referenceId: string,
  at: { x: number; y: number },
  paper: readonly [number, number],
  existingReferenceIds?: ReadonlySet<string>,
): CalloutPlacement[] {
  const limits = calloutLimits(paper);
  if (!Number.isFinite(at.x) || !Number.isFinite(at.y) || at.x < limits.minX || at.x > limits.maxX || at.y < limits.minY || at.y > limits.maxY)
    throw Error("Place the callout inside the sheet's frame, above the title block.");
  const placement = { referenceId, x: Math.round(at.x * 10) / 10, y: Math.round(at.y * 10) / 10 };
  const kept = existingReferenceIds ? list.filter((p) => p.referenceId === referenceId || existingReferenceIds.has(p.referenceId)) : [...list];
  const others = kept.filter((p) => p.referenceId !== referenceId);
  if (others.length === kept.length && kept.length >= CALLOUT_PLACEMENT_LIMIT) throw Error("The design has the maximum number of placed callouts.");
  return [...others, placement];
}

export function removeCalloutPlacement(list: readonly CalloutPlacement[], referenceId: string): CalloutPlacement[] {
  return list.filter((p) => p.referenceId !== referenceId);
}

/**
 * Bring the places of the given references (the ones made on one sheet) inside the frame of a paper of this size, leaving every other place as it is. A place
 * that a click on that paper would have accepted is returned untouched. `moved` says how many were brought in, so the person can be told.
 */
export function clampCalloutPlacements(
  list: readonly CalloutPlacement[],
  referenceIds: ReadonlySet<string>,
  paper: readonly [number, number],
): { list: CalloutPlacement[]; moved: number } {
  const limits = calloutLimits(paper);
  // A value inside the limits is kept exactly; one outside goes to the nearest limit, taken inwards to a tenth of a millimetre like a placed one.
  const inside = (value: number, low: number, high: number) => (value < low ? Math.ceil(low * 10) / 10 : value > high ? Math.floor(high * 10) / 10 : value);
  let moved = 0;
  const out = list.map((placement) => {
    if (!referenceIds.has(placement.referenceId)) return placement;
    const x = inside(placement.x, limits.minX, limits.maxX), y = inside(placement.y, limits.minY, limits.maxY);
    if (x === placement.x && y === placement.y) return placement;
    moved++;
    return { ...placement, x, y };
  });
  return { list: out, moved };
}

/**
 * Why a reference cannot be placed on this sheet, or null when it can: the reference has to still exist and has to have been made on this sheet. A callout that
 * is waiting for a click is checked again when the click comes, because the sheet or the reference list may have changed since it was armed.
 */
export function placementRefusal(references: readonly { id: string; fromSheetId: string }[], referenceId: string, sheetId: string): string | null {
  const reference = references.find((r) => r.id === referenceId);
  if (!reference) return "That reference no longer exists, so it cannot be placed.";
  if (reference.fromSheetId !== sheetId) return "That reference was made on another sheet. Open that sheet to place it.";
  return null;
}
