import type { Calibration, CalibrationCandidate, CalibrationPoint, DocumentToCanvasTransform } from "./calibration.ts";

/**
 * T-02: a scanned sheet stretched across or down.
 *
 * A scanner or copier can stretch a page a little more one way than the other. One scale is then right only along the
 * direction it was measured. Two references, one mostly across the page and one mostly down it, give one scale for each
 * page axis. For a reference running dx units across and dy units down with real length L:
 *
 *   L^2 = dx^2 * sx^2 + dy^2 * sy^2
 *
 * Two such references give two equations in sx^2 and sy^2, solved here. Each length is then hypot(dx * sx, dy * sy), and
 * each area is the page area times sx * sy. The axes are the source page's own (x across it, y down it), whatever way the
 * view is turned.
 *
 * Only a stretch along the page's own axes is represented. A skew or a non-linear distortion is not modelled, and nothing
 * is averaged: a sheet uses either one scale or both of these, chosen by the person.
 *
 * This module has no runtime imports, so the calibration panel and its render test can use it directly.
 */
export const MAX_AXIS_STRETCH = 0.1;
/** How square the two references must be to the page: |sin(a - b) * sin(a + b)| of their angles, 1 for one across and one down. */
export const MIN_AXIS_SEPARATION = 0.5;

export type AxisScales = { x: number; y: number; stretch: number };
export type AxisLockOffer = (AxisScales & { candidateIds: [string, string] }) | { candidateIds: [string, string]; reason: string };

function toDocument(point: CalibrationPoint, transform: DocumentToCanvasTransform): CalibrationPoint {
  const determinant = transform.a * transform.d - transform.b * transform.c;
  if (!Number.isFinite(determinant) || Math.abs(determinant) <= Number.EPSILON) throw new Error("Document-to-canvas transform must be invertible.");
  const x = point.x - transform.e, y = point.y - transform.f;
  return { x: (transform.d * x - transform.c * y) / determinant, y: (-transform.b * x + transform.a * y) / determinant };
}

/** The page-axis scales two references imply, or an error in words. */
export function solveAxisScales(first: CalibrationCandidate, second: CalibrationCandidate, transform: DocumentToCanvasTransform): AxisScales {
  const along = (candidate: CalibrationCandidate) => {
    if (!candidate.points || candidate.knownDistanceM === null) throw new Error("Separate scales across and down need two references, each measured between two points on the sheet.");
    const start = toDocument(candidate.points[0], transform), end = toDocument(candidate.points[1], transform);
    return { across: (end.x - start.x) ** 2, down: (end.y - start.y) ** 2, length: candidate.knownDistanceM ** 2 };
  };
  const p = along(first), q = along(second);
  const determinant = p.across * q.down - q.across * p.down;
  if (!(Math.abs(determinant) / ((p.across + p.down) * (q.across + q.down)) >= MIN_AXIS_SEPARATION)) {
    throw new Error("For separate scales, one reference must run mostly across the page and the other mostly down it.");
  }
  const xSquared = (p.length * q.down - q.length * p.down) / determinant;
  const ySquared = (p.across * q.length - q.across * p.length) / determinant;
  if (!(xSquared > 0) || !(ySquared > 0) || !Number.isFinite(xSquared) || !Number.isFinite(ySquared)) {
    throw new Error("These two references cannot both be right on a sheet stretched only across or down. Check the distances typed and the points picked.");
  }
  const x = Math.sqrt(xSquared), y = Math.sqrt(ySquared);
  const stretch = Math.max(x, y) / Math.min(x, y) - 1;
  if (stretch > MAX_AXIS_STRETCH) {
    throw new Error(`The two references put the scales across and down ${Math.round(stretch * 100)}% apart, more than a scanned sheet is stretched (at most ${MAX_AXIS_STRETCH * 100}%). Check the distances typed and the points picked.`);
  }
  return { x, y, stretch };
}

/**
 * What the calibration panel may offer: separate scales, only while exactly two references measured between two points
 * conflict. Otherwise there is nothing to offer (null), or the reason it cannot be offered.
 */
export function axisLockOffer(calibration: Pick<Calibration, "conflict" | "candidates" | "transform" | "locked" | "pageRotationDeg"> | null): AxisLockOffer | null {
  if (!calibration || calibration.locked || !calibration.conflict || calibration.conflict.candidateIds.length !== 2) return null;
  const candidateIds = [...calibration.conflict.candidateIds].sort() as [string, string];
  const [first, second] = candidateIds.map((id) => calibration.candidates.find((candidate) => candidate.id === id));
  if (!first || !second || !first.points || !second.points) return null;
  if (first.pageRotationDeg !== calibration.pageRotationDeg || second.pageRotationDeg !== calibration.pageRotationDeg) {
    return { candidateIds, reason: "Both references must be picked with the page turned the same way as now." };
  }
  try {
    return { ...solveAxisScales(first, second, calibration.transform), candidateIds };
  } catch (error) {
    return { candidateIds, reason: error instanceof Error ? error.message : "These two references cannot give separate scales." };
  }
}
