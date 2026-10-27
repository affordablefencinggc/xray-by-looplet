/**
 * Two count markers closer than this (source-page units, under 2 mm on paper and about a screen pixel off
 * on a fitted sheet) are possible duplicates. The Marker tool already refuses a second click under 0.5 units
 * from an existing marker, so this catches the click that lands a pixel off, and markers added another way.
 */
export const MARKER_DUPLICATE_DISTANCE = 5;

/**
 * T-08: two area measurements on the same sheet and takeoff item whose areas (each outline with its deductions cut
 * out) cover each other by at least this share of the smaller one, measured exactly, are possible duplicates, for
 * example a room traced twice. Smaller overlaps are ordinary neighbours that share a boundary or overlap in a
 * sliver and are not held.
 */
export const AREA_DUPLICATE_SHARE = 0.5;

export type TakeoffOverlapDisposition = "clear" | "needs-review" | "scan-incomplete" | "reviewed-included" | "excluded-duplicate";

type OverlapEntity = { entityType: "run" | "sketch" | "marker" | "area"; entityId: string; label: string };
type OverlapPair = {
  left: OverlapEntity;
  right: OverlapEntity;
  decision: "include-both" | "exclude-left" | "exclude-right" | null;
};

/** Display/export status for a measurement based on the deterministic overlap scan. */
export function takeoffOverlapDisposition(
  totals: {
    overlapPairs: readonly OverlapPair[];
    overlapIssues: readonly { entityKeys: readonly string[] }[];
  },
  measurement: { entityType: string; entityId: string },
): { status: TakeoffOverlapDisposition; partners: string[] } {
  if (measurement.entityType !== "run" && measurement.entityType !== "sketch" && measurement.entityType !== "marker" && measurement.entityType !== "area") return { status: "clear", partners: [] };
  const key = `${measurement.entityType}:${measurement.entityId}`;
  if (totals.overlapIssues.some((issue) => issue.entityKeys.includes(key))) {
    return { status: "scan-incomplete", partners: [] };
  }
  const pairs = totals.overlapPairs.filter((pair) =>
    `${pair.left.entityType}:${pair.left.entityId}` === key ||
    `${pair.right.entityType}:${pair.right.entityId}` === key);
  if (pairs.length === 0) return { status: "clear", partners: [] };
  const isLeft = (pair: OverlapPair) => `${pair.left.entityType}:${pair.left.entityId}` === key;
  const excluded = pairs.some((pair) =>
    (pair.decision === "exclude-left" && isLeft(pair)) || (pair.decision === "exclude-right" && !isLeft(pair)));
  const partners = [...new Set(pairs.map((pair) => isLeft(pair) ? pair.right.label : pair.left.label))];
  if (pairs.some((pair) => pair.decision === null)) return { status: "needs-review", partners };
  if (excluded) return { status: "excluded-duplicate", partners };
  return { status: "reviewed-included", partners };
}
