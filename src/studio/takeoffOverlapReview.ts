/**
 * Two count markers closer than this (source-page units, well under a millimetre on paper) are possible
 * duplicates: a double click or two placements on the same snap point. Markers a clear unit apart are distinct.
 */
export const MARKER_DUPLICATE_DISTANCE = 0.75;

export type TakeoffOverlapDisposition = "clear" | "needs-review" | "scan-incomplete" | "reviewed-included" | "excluded-duplicate";

type OverlapEntity = { entityType: "run" | "sketch" | "marker"; entityId: string; label: string };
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
  if (measurement.entityType !== "run" && measurement.entityType !== "sketch" && measurement.entityType !== "marker") return { status: "clear", partners: [] };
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
