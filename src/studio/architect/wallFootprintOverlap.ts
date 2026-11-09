import { polygonArea, polygonIntersection, rectangle } from "./geometry.ts";
import { wallThickness, type Point, type Wall } from "./model.ts";

/**
 * Q-04: two walls whose solids overlap although they do not lie on one line (the model check's first overlap test only compares walls that are collinear within 1 mm).
 * The footprint of a wall is its centre line widened by its thickness, with square ends: the definition the room finder uses. The shared area is the app's own
 * polygon intersection of the two footprints (geometry.ts), so it is the area the two solids both occupy in plan.
 *
 * Only walls running (almost) parallel are judged. A corner, a T and a cross also share a small piece of footprint (an L of two 200 mm walls shares 0.01 m2,
 * a T 0.02 m2, a cross 0.04 m2) but that is a junction, not an overlap, and is left alone; so is a slight kink where two walls meet end to end.
 */
export const PARALLEL_LIMIT_DEG = 5;
/** Shared plan area below this (m2) is a sliver, not an overlap. */
export const MIN_SHARED_M2 = 0.01;

export type WallSolidOverlap = {
  /** Plan area both solids occupy, in m2. */
  sharedM2: number;
  /** How far the shared region reaches along the first wall, in mm. */
  sharedLengthMm: number;
  /** Distance from the first wall's centre line, at the middle of the shared stretch, to the second wall's centre line, in mm. */
  centreLinesApartMm: number;
  /** Angle between the two centre lines, 0 to 5 degrees. */
  angleDeg: number;
};

const r4 = (v: number) => Math.round(v * 1e4) / 1e4;

/** The overlap of two walls' solids, or null when they are not running parallel, only touch, sit apart, or share less than MIN_SHARED_M2. */
export function wallSolidOverlap(a: Wall, b: Wall): WallSolidOverlap | null {
  const la = Math.hypot(a.b[0] - a.a[0], a.b[1] - a.a[1]), lb = Math.hypot(b.b[0] - b.a[0], b.b[1] - b.a[1]);
  if (!(la >= 1) || !(lb >= 1)) return null;
  const ua: Point = [(a.b[0] - a.a[0]) / la, (a.b[1] - a.a[1]) / la], ub: Point = [(b.b[0] - b.a[0]) / lb, (b.b[1] - b.a[1]) / lb];
  const angleDeg = Math.atan2(Math.abs(ua[0] * ub[1] - ua[1] * ub[0]), Math.abs(ua[0] * ub[0] + ua[1] * ub[1])) * 180 / Math.PI;
  if (angleDeg > PARALLEL_LIMIT_DEG) return null;
  const ta = wallThickness(a), tb = wallThickness(b);
  if (!(ta > 0) || !(tb > 0)) return null;
  const shared = polygonIntersection(rectangle(a.a, a.b, -ta / 2, ta / 2), rectangle(b.a, b.b, -tb / 2, tb / 2));
  const sharedM2 = polygonArea(shared) / 1e6;
  if (!(sharedM2 >= MIN_SHARED_M2)) return null;
  let lo = Infinity, hi = -Infinity;
  for (const polygon of shared) for (const ring of polygon) for (const [x, y] of ring) {
    const t = (x - a.a[0]) * ua[0] + (y - a.a[1]) * ua[1];
    if (t < lo) lo = t;
    if (t > hi) hi = t;
  }
  const mid = (lo + hi) / 2, p: Point = [a.a[0] + ua[0] * mid, a.a[1] + ua[1] * mid];
  const apart = Math.abs((p[0] - b.a[0]) * ub[1] - (p[1] - b.a[1]) * ub[0]);
  return { sharedM2: r4(sharedM2), sharedLengthMm: r4(hi - lo), centreLinesApartMm: r4(apart), angleDeg: r4(angleDeg) };
}

/** The words, elements and numbers of the model-check finding for one overlap (the model check adds the finding's code). */
export function describeWallSolidOverlap(a: Wall, b: Wall, found: WallSolidOverlap, levelLabel: string) {
  const ta = wallThickness(a), tb = wallThickness(b), clear = (ta + tb) / 2;
  return {
    elements: [a.id, b.id],
    numbers: { sharedM2: found.sharedM2, sharedLengthMm: found.sharedLengthMm, centreLinesApartMm: found.centreLinesApartMm, angleDeg: found.angleDeg, touchingAtMm: r4(clear) },
    message: `Walls "${a.name}" and "${b.name}" on level ${levelLabel} do not lie on one line, but their solids overlap: they share ${found.sharedM2.toFixed(2)} m2 of plan along ${Math.round(found.sharedLengthMm)} mm, `
      + `where their centre lines are ${Math.round(found.centreLinesApartMm)} mm apart and the walls are ${Math.round(ta)} mm and ${Math.round(tb)} mm thick, so two solids fill the same place. `
      + `Move one so their centre lines are at least ${Math.round(clear)} mm apart (they then only touch), or delete one.`,
  };
}
