import type { ArchitectProject, Point } from "./model.ts";
import { withoutHidden } from "./drawingLayers.ts";

/**
 * C-01 and C-02: the polyline and the spline as drafting objects.
 *
 * A polyline is one object of two or more points (a closed one of three or more) drawn as straight segments; it is written to a DXF as one LWPOLYLINE with its vertices exact. A spline is a
 * cubic B-spline given by its control points (four to 200) on a clamped uniform knot vector, with a tolerance in millimetres: the plan, the sheets and a DXF reader that draws a spline see the
 * curve within that tolerance, and the DXF carries the control points, the degree, the knots and the tolerance exactly (as a SPLINE, with the tolerance as its fit tolerance).
 */
export const MIN_POLYLINE_POINTS = 2;
export const MAX_POLYLINE_POINTS = 2000;
export const SPLINE_DEGREE = 3;
export const MIN_SPLINE_POINTS = 4;
export const MAX_SPLINE_POINTS = 200;
export const DEFAULT_SPLINE_TOLERANCE = 1;
export const MIN_SPLINE_TOLERANCE = 0.01;
export const MAX_SPLINE_TOLERANCE = 100;
/** The most points the flattened curve of one spline may have (a safety bound for a tiny tolerance on a long curve). */
const MAX_CURVE_POINTS = 20000;
const MAX_DEPTH = 14;

const dist = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);
/** The distance from a point to a segment. */
function toSegment(p: Point, a: Point, b: Point): number {
  const dx = b[0] - a[0], dy = b[1] - a[1], len2 = dx * dx + dy * dy;
  if (len2 === 0) return dist(p, a);
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2));
  return dist(p, [a[0] + t * dx, a[1] + t * dy]);
}

// ---- the B-spline ------------------------------------------------------------------------------------------------------------------------------------------------------------

/** The clamped uniform knot vector for `count` control points: `degree + 1` zeros, the whole numbers between, and `degree + 1` copies of the last. */
export function clampedKnots(count: number, degree = SPLINE_DEGREE): number[] {
  const knots: number[] = [];
  for (let i = 0; i <= degree; i++) knots.push(0);
  for (let i = 1; i <= count - degree - 1; i++) knots.push(i);
  for (let i = 0; i <= degree; i++) knots.push(count - degree);
  return knots;
}

/** The point of the B-spline at parameter `u` (de Boor's algorithm). `u` runs from knots[degree] to knots[points.length]. */
export function evaluateBSpline(points: readonly Point[], knots: readonly number[], degree: number, u: number): Point {
  const n = points.length;
  let k = degree;
  if (u >= knots[n]!) k = n - 1;
  else while (k < n - 1 && !(u >= knots[k]! && u < knots[k + 1]!)) k++;
  const d: Point[] = [];
  for (let j = 0; j <= degree; j++) d.push([points[k - degree + j]![0], points[k - degree + j]![1]]);
  for (let r = 1; r <= degree; r++)
    for (let j = degree; j >= r; j--) {
      const i = k - degree + j, span = knots[i + degree - r + 1]! - knots[i]!, alpha = span === 0 ? 0 : (u - knots[i]!) / span;
      d[j] = [(1 - alpha) * d[j - 1]![0] + alpha * d[j]![0], (1 - alpha) * d[j - 1]![1] + alpha * d[j]![1]];
    }
  return d[degree]!;
}

/**
 * The control points of the Bezier curve that is the B-spline between `u0` and `u1`, both within the knot span `k` (where the spline is one polynomial): each is de Boor's algorithm run with u0 at some
 * levels and u1 at the others (the spline's blossom), so they are exact, not fitted.
 */
function bezierPiece(points: readonly Point[], knots: readonly number[], degree: number, k: number, u0: number, u1: number): Point[] {
  const out: Point[] = [];
  for (let i = 0; i <= degree; i++) {
    const d: Point[] = [];
    for (let j = 0; j <= degree; j++) d.push([points[k - degree + j]![0], points[k - degree + j]![1]]);
    for (let r = 1; r <= degree; r++) {
      const u = r <= degree - i ? u0 : u1;
      for (let j = degree; j >= r; j--) {
        const at = k - degree + j, span = knots[at + degree - r + 1]! - knots[at]!, alpha = span === 0 ? 0 : (u - knots[at]!) / span;
        d[j] = [(1 - alpha) * d[j - 1]![0] + alpha * d[j]![0], (1 - alpha) * d[j - 1]![1] + alpha * d[j]![1]];
      }
    }
    out.push(d[degree]!);
  }
  return out;
}

/** A Bezier curve's control points split at its middle (de Casteljau): the control points of its first half and of its second. */
function halve(c: readonly Point[]): [Point[], Point[]] {
  const first: Point[] = [c[0]!], second: Point[] = [c[c.length - 1]!];
  let row: readonly Point[] = c;
  while (row.length > 1) {
    const prev = row;
    row = prev.slice(1).map((p, i): Point => [(prev[i]![0] + p[0]) / 2, (prev[i]![1] + p[1]) / 2]);
    first.push(row[0]!);
    second.unshift(row[row.length - 1]!);
  }
  return [first, second];
}

/**
 * The B-spline as a polyline that stays within `tolerance` of it: each knot span is halved until every control point of the piece's Bezier curve is within the tolerance of the piece's chord. A curve
 * lies within the convex hull of its control points, and the points within the tolerance of a segment are a convex region, so the whole piece is then within the tolerance, not only the points
 * looked at (review finding 16: three sample points let a cubic stray 101.6 mm with a tolerance of 100). A span's control points are worked out once and halved with the span. The safety bounds
 * (MAX_DEPTH halvings of a span, MAX_CURVE_POINTS points) stop the halving before that only for a tolerance far below a curve's size. The first point is the curve's start and the last its end.
 */
export function flattenBSpline(points: readonly Point[], knots: readonly number[], degree: number, tolerance: number): Point[] {
  const n = points.length, start = knots[degree]!, end = knots[n]!;
  const at = (u: number) => evaluateBSpline(points, knots, degree, u);
  const breaks = [...new Set(knots.slice(degree, n + 1))].filter((u) => u >= start && u <= end).sort((a, b) => a - b);
  const out: Point[] = [at(start)];
  const piece = (u0: number, u1: number, a: Point, b: Point, depth: number, control: readonly Point[]) => {
    const flat = depth >= MAX_DEPTH || out.length >= MAX_CURVE_POINTS || control.every((q) => toSegment(q, a, b) <= tolerance);
    if (flat && depth >= 1) out.push(b);
    else {
      const um = (u0 + u1) / 2, m = at(um), [first, second] = halve(control);
      piece(u0, um, a, m, depth + 1, first);
      piece(um, u1, m, b, depth + 1, second);
    }
  };
  // The knot span each piece lies in (the one that starts at its first break), found as evaluateBSpline finds it.
  const spanAt = (u: number) => { let k = degree; while (k < n - 1 && !(u >= knots[k]! && u < knots[k + 1]!)) k++; return k; };
  for (let i = 0; i + 1 < breaks.length; i++) {
    const u0 = breaks[i]!, u1 = breaks[i + 1]!;
    piece(u0, u1, at(u0), at(u1), 0, bezierPiece(points, knots, degree, spanAt(u0), u0, u1));
  }
  return out;
}

type SplineLike = { controlPoints: Point[]; tolerance: number };
/** The spline of an object, as a polyline within its tolerance. */
export const flattenSpline = (s: SplineLike): Point[] => flattenBSpline(s.controlPoints, clampedKnots(s.controlPoints.length), SPLINE_DEGREE, s.tolerance);
/** The length of the curve, measured along its flattened polyline. */
export function splineLength(s: SplineLike): number {
  const line = flattenSpline(s);
  let total = 0;
  for (let i = 1; i < line.length; i++) total += dist(line[i - 1]!, line[i]!);
  return total;
}

// ---- the polyline ------------------------------------------------------------------------------------------------------------------------------------------------------------

type PolylineLike = { points: Point[]; closed: boolean };
/** The straight segments of a polyline, the closing one included for a closed polyline. */
export function polylineSegments(poly: PolylineLike): [Point, Point][] {
  const out: [Point, Point][] = [];
  for (let i = 1; i < poly.points.length; i++) out.push([poly.points[i - 1]!, poly.points[i]!]);
  if (poly.closed && poly.points.length > 2) out.push([poly.points.at(-1)!, poly.points[0]!]);
  return out;
}
export const polylineLength = (poly: PolylineLike): number => polylineSegments(poly).reduce((sum, [a, b]) => sum + dist(a, b), 0);

/** The selected polyline or spline of a design, found by its id, with the heading the inspector gives its panel. Anything else, or nothing, is null. */
export type Curve =
  | { kind: "polyline"; heading: "Polyline"; object: NonNullable<ArchitectProject["polylines"]>[number] }
  | { kind: "spline"; heading: "Spline"; object: NonNullable<ArchitectProject["splines"]>[number] };
export function curveOf(p: ArchitectProject, id: string | null | undefined): Curve | null {
  if (!id) return null;
  const polyline = (p.polylines ?? []).find((e) => e.id === id);
  if (polyline) return { kind: "polyline", heading: "Polyline", object: polyline };
  const spline = (p.splines ?? []).find((e) => e.id === id);
  return spline ? { kind: "spline", heading: "Spline", object: spline } : null;
}

// ---- changes (each returns a draft for the caller to commit) -----------------------------------------------------------------------------------------------------------------------

const newId = () => globalThis.crypto.randomUUID();
/** The points with a repeat of the point before it taken out (a double click puts the same point twice). */
export const withoutRepeats = (points: readonly Point[]): Point[] => points.filter((p, i) => i === 0 || dist(p, points[i - 1]!) > 0.001).map((p) => [p[0], p[1]] as Point);
const bad = (n: number) => !Number.isFinite(n) || Math.abs(n) > 1e6;

export function addPolyline(p: ArchitectProject, levelId: string, points: readonly Point[], closed: boolean, makeId: () => string = newId): { draft: ArchitectProject; id: string } {
  const kept = withoutRepeats(points), least = closed ? 3 : MIN_POLYLINE_POINTS;
  if (kept.length < least) throw Error(closed ? "A closed polyline needs at least three different points." : "A polyline needs at least two different points.");
  if (kept.length > MAX_POLYLINE_POINTS) throw Error(`A polyline has at most ${MAX_POLYLINE_POINTS} points.`);
  if (kept.some((q) => bad(q[0]) || bad(q[1]))) throw Error("A polyline point must be within a kilometre of the origin.");
  const draft = structuredClone(p), id = makeId();
  (draft.polylines ??= []).push({ id, revision: 1, levelId, points: kept, closed });
  return { draft, id };
}
const polylineOf = (p: ArchitectProject, id: string) => {
  const found = (p.polylines ?? []).find((e) => e.id === id);
  if (!found) throw Error("That polyline is not in the design.");
  return found;
};
export function movePolylinePoint(p: ArchitectProject, id: string, index: number, to: Point): ArchitectProject {
  polylineOf(p, id);
  if (bad(to[0]) || bad(to[1])) throw Error("A polyline point must be within a kilometre of the origin.");
  const draft = structuredClone(p), poly = polylineOf(draft, id);
  if (!poly.points[index]) throw Error("That polyline has no such point.");
  poly.points[index] = [to[0], to[1]];
  return draft;
}
/** A new point after point `index`, halfway to the next one (or, past the last point of an open polyline, one step on). */
export function insertPolylinePoint(p: ArchitectProject, id: string, index: number): ArchitectProject {
  const draft = structuredClone(p), poly = polylineOf(draft, id), a = poly.points[index];
  if (!a) throw Error("That polyline has no such point.");
  if (poly.points.length >= MAX_POLYLINE_POINTS) throw Error(`A polyline has at most ${MAX_POLYLINE_POINTS} points.`);
  const next = poly.points[index + 1] ?? (poly.closed ? poly.points[0]! : undefined), at: Point = next ? [(a[0] + next[0]) / 2, (a[1] + next[1]) / 2] : [a[0] + 500, a[1]];
  poly.points.splice(index + 1, 0, at);
  return draft;
}
export function removePolylinePoint(p: ArchitectProject, id: string, index: number): ArchitectProject {
  const draft = structuredClone(p), poly = polylineOf(draft, id), least = poly.closed ? 3 : MIN_POLYLINE_POINTS;
  if (!poly.points[index]) throw Error("That polyline has no such point.");
  if (poly.points.length <= least) throw Error(`A ${poly.closed ? "closed " : ""}polyline needs at least ${least} points. Delete the polyline instead.`);
  poly.points.splice(index, 1);
  return draft;
}
export function setPolylineClosed(p: ArchitectProject, id: string, closed: boolean): ArchitectProject {
  const draft = structuredClone(p), poly = polylineOf(draft, id);
  if (closed && poly.points.length < 3) throw Error("A closed polyline needs at least three points.");
  poly.closed = closed;
  return draft;
}

export function addSpline(p: ArchitectProject, levelId: string, controlPoints: readonly Point[], tolerance = DEFAULT_SPLINE_TOLERANCE, makeId: () => string = newId): { draft: ArchitectProject; id: string } {
  const kept = withoutRepeats(controlPoints);
  if (kept.length < MIN_SPLINE_POINTS) throw Error(`A spline needs at least ${MIN_SPLINE_POINTS} different control points.`);
  if (kept.length > MAX_SPLINE_POINTS) throw Error(`A spline has at most ${MAX_SPLINE_POINTS} control points.`);
  if (kept.some((q) => bad(q[0]) || bad(q[1]))) throw Error("A control point must be within a kilometre of the origin.");
  if (!(tolerance >= MIN_SPLINE_TOLERANCE && tolerance <= MAX_SPLINE_TOLERANCE)) throw Error(`The spline tolerance must be between ${MIN_SPLINE_TOLERANCE} and ${MAX_SPLINE_TOLERANCE} mm.`);
  const draft = structuredClone(p), id = makeId();
  (draft.splines ??= []).push({ id, revision: 1, levelId, controlPoints: kept, tolerance });
  return { draft, id };
}
const splineOf = (p: ArchitectProject, id: string) => {
  const found = (p.splines ?? []).find((e) => e.id === id);
  if (!found) throw Error("That spline is not in the design.");
  return found;
};
export function moveSplinePoint(p: ArchitectProject, id: string, index: number, to: Point): ArchitectProject {
  splineOf(p, id);
  if (bad(to[0]) || bad(to[1])) throw Error("A control point must be within a kilometre of the origin.");
  const draft = structuredClone(p), spline = splineOf(draft, id);
  if (!spline.controlPoints[index]) throw Error("That spline has no such control point.");
  spline.controlPoints[index] = [to[0], to[1]];
  return draft;
}
export function insertSplinePoint(p: ArchitectProject, id: string, index: number): ArchitectProject {
  const draft = structuredClone(p), spline = splineOf(draft, id), a = spline.controlPoints[index];
  if (!a) throw Error("That spline has no such control point.");
  if (spline.controlPoints.length >= MAX_SPLINE_POINTS) throw Error(`A spline has at most ${MAX_SPLINE_POINTS} control points.`);
  const next = spline.controlPoints[index + 1], at: Point = next ? [(a[0] + next[0]) / 2, (a[1] + next[1]) / 2] : [a[0] + 500, a[1]];
  spline.controlPoints.splice(index + 1, 0, at);
  return draft;
}
export function removeSplinePoint(p: ArchitectProject, id: string, index: number): ArchitectProject {
  const draft = structuredClone(p), spline = splineOf(draft, id);
  if (!spline.controlPoints[index]) throw Error("That spline has no such control point.");
  if (spline.controlPoints.length <= MIN_SPLINE_POINTS) throw Error(`A spline needs at least ${MIN_SPLINE_POINTS} control points. Delete the spline instead.`);
  spline.controlPoints.splice(index, 1);
  return draft;
}
export function setSplineTolerance(p: ArchitectProject, id: string, tolerance: number): ArchitectProject {
  if (!(tolerance >= MIN_SPLINE_TOLERANCE && tolerance <= MAX_SPLINE_TOLERANCE)) throw Error(`The spline tolerance must be between ${MIN_SPLINE_TOLERANCE} and ${MAX_SPLINE_TOLERANCE} mm.`);
  const draft = structuredClone(p);
  splineOf(draft, id).tolerance = tolerance;
  return draft;
}

// ---- snapping ----------------------------------------------------------------------------------------------------------------------------------------------------------------

/**
 * The design as the plan's snaps should see it: without the objects on hidden layers, with every polyline segment as a line (so its ends, middles and crossings snap) and each spline's two
 * ends as a point (a line of no length). Only the snaps read it; it is never stored.
 */
export function snapSource(p: ArchitectProject): ArchitectProject {
  const base = withoutHidden(p);
  if (!base.polylines?.length && !base.splines?.length) return base;
  const virtual: ArchitectProject["lines"] = [];
  for (const poly of base.polylines ?? []) polylineSegments(poly).forEach(([a, b], i) => virtual.push({ id: `${poly.id}#${i}`, revision: 1, levelId: poly.levelId, a, b }));
  for (const spline of base.splines ?? [])
    for (const [i, end] of [spline.controlPoints[0]!, spline.controlPoints.at(-1)!].entries()) virtual.push({ id: `${spline.id}#end${i}`, revision: 1, levelId: spline.levelId, a: end, b: end });
  return { ...base, lines: [...base.lines, ...virtual] };
}
