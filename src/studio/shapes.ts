/**
 * Shapes drawn from a few clicks: rectangle, circle, arc and angle.
 *
 * All of this is pure geometry in one flat coordinate space. Callers convert the
 * clicked points into document space first (so an anisotropic or rotated sheet
 * transform cannot turn a circle into an ellipse) and map the result back.
 */

export type Pt = { x: number; y: number };

/** Points closer than this, in document units, are the same point. */
const EPS = 1e-9;

export const CIRCLE_SIDES = 96;
/** An arc is drawn as short chords; at this step the chord shortfall is under 0.01% of the length. */
export const ARC_STEP_RAD = 0.04;
export const MAX_ARC_POINTS = 400;

const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);

/** Axis-aligned rectangle from two opposite corners, clockwise from the first corner. */
export function rectangleFromCorners(a: Pt, b: Pt): Pt[] | null {
  const width = Math.abs(b.x - a.x), height = Math.abs(b.y - a.y);
  const scale = Math.max(Math.abs(a.x), Math.abs(a.y), Math.abs(b.x), Math.abs(b.y), 1);
  if (!(width > EPS * scale) || !(height > EPS * scale)) return null;
  return [{ x: a.x, y: a.y }, { x: b.x, y: a.y }, { x: b.x, y: b.y }, { x: a.x, y: b.y }];
}

/**
 * A circle as a many sided polygon. The vertices sit slightly outside the true circle so the
 * polygon's AREA equals pi r^2 exactly; the perimeter is then within 0.02% of the true one.
 */
export function circleRing(
  centre: Pt,
  edge: Pt,
  sides = CIRCLE_SIDES,
): { ring: Pt[]; radius: number; vertexRadius: number } | null {
  const radius = dist(centre, edge);
  const scale = Math.max(Math.abs(centre.x), Math.abs(centre.y), 1);
  if (!(radius > EPS * scale) || !Number.isInteger(sides) || sides < 8 || sides > 720) return null;
  const step = (2 * Math.PI) / sides;
  const vertexRadius = radius * Math.sqrt((2 * Math.PI) / (sides * Math.sin(step)));
  const start = Math.atan2(edge.y - centre.y, edge.x - centre.x);
  const ring: Pt[] = [];
  for (let i = 0; i < sides; i += 1) {
    const angle = start + step * i;
    ring.push({ x: centre.x + vertexRadius * Math.cos(angle), y: centre.y + vertexRadius * Math.sin(angle) });
  }
  return { ring, radius, vertexRadius };
}

export function polygonArea(ring: readonly Pt[]): number {
  let twice = 0;
  for (let i = 0; i < ring.length; i += 1) {
    const p = ring[i], q = ring[(i + 1) % ring.length];
    twice += (p.x - ring[0].x) * (q.y - ring[0].y) - (q.x - ring[0].x) * (p.y - ring[0].y);
  }
  return Math.abs(twice) / 2;
}

export function ringLength(ring: readonly Pt[]): number {
  let total = 0;
  for (let i = 0; i < ring.length; i += 1) total += dist(ring[i], ring[(i + 1) % ring.length]);
  return total;
}

export type ArcResult = { points: Pt[]; radius: number; sweepRad: number; length: number; centre: Pt };

/**
 * The circular arc that starts at `a`, passes through `b` and ends at `c`, as a polyline whose
 * first and last points are exactly `a` and `c`. `length` is the true arc length, not the polyline's.
 * Returns null for points that are in a line (no finite circle) or that coincide.
 */
export function arcThrough(a: Pt, b: Pt, c: Pt, maxStep = ARC_STEP_RAD): ArcResult | null {
  const scale = Math.max(dist(a, b), dist(b, c), dist(a, c));
  if (!(scale > EPS)) return null;
  const cross = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  // sin(angle) between the chords; a near zero value means the three points are in a line
  if (Math.abs(cross) <= 1e-9 * dist(a, b) * dist(a, c) || dist(a, b) < EPS || dist(a, c) < EPS || dist(b, c) < EPS) return null;
  // circumcentre, computed relative to `a` to avoid cancellation with large page offsets
  const bx = b.x - a.x, by = b.y - a.y, cx = c.x - a.x, cy = c.y - a.y;
  const dd = 2 * (bx * cy - by * cx);
  const ux = (cy * (bx * bx + by * by) - by * (cx * cx + cy * cy)) / dd;
  const uy = (bx * (cx * cx + cy * cy) - cx * (bx * bx + by * by)) / dd;
  const centre = { x: a.x + ux, y: a.y + uy };
  const radius = Math.hypot(ux, uy);
  if (!Number.isFinite(radius) || radius <= 0 || radius > 1e12) return null;
  const thetaA = Math.atan2(a.y - centre.y, a.x - centre.x);
  const thetaC = Math.atan2(c.y - centre.y, c.x - centre.x);
  const ccw = cross > 0;
  let sweep = thetaC - thetaA;
  if (ccw) { while (sweep <= 0) sweep += 2 * Math.PI; while (sweep > 2 * Math.PI) sweep -= 2 * Math.PI; }
  else { while (sweep >= 0) sweep -= 2 * Math.PI; while (sweep < -2 * Math.PI) sweep += 2 * Math.PI; }
  const pieces = Math.min(MAX_ARC_POINTS - 1, Math.max(2, Math.ceil(Math.abs(sweep) / maxStep)));
  const points: Pt[] = [{ x: a.x, y: a.y }];
  for (let i = 1; i < pieces; i += 1) {
    const angle = thetaA + (sweep * i) / pieces;
    points.push({ x: centre.x + radius * Math.cos(angle), y: centre.y + radius * Math.sin(angle) });
  }
  points.push({ x: c.x, y: c.y });
  return { points, radius, sweepRad: sweep, length: radius * Math.abs(sweep), centre };
}

/** The angle at `vertex` between the arms to `a` and `b`, in degrees (0 to 180), or null for a zero length arm. */
export function angleAt(a: Pt, vertex: Pt, b: Pt): number | null {
  const ax = a.x - vertex.x, ay = a.y - vertex.y, bx = b.x - vertex.x, by = b.y - vertex.y;
  const la = Math.hypot(ax, ay), lb = Math.hypot(bx, by);
  const scale = Math.max(Math.abs(vertex.x), Math.abs(vertex.y), 1);
  if (!(la > EPS * scale) || !(lb > EPS * scale)) return null;
  return (Math.atan2(Math.abs(ax * by - ay * bx), ax * bx + ay * by) * 180) / Math.PI;
}

/** How many clicks each shape tool needs before it draws. */
export const SHAPE_CLICKS = { rect: 2, circle: 2, arc: 3, angle: 3 } as const;
export type ShapeTool = keyof typeof SHAPE_CLICKS;
export const isShapeTool = (tool: string): tool is ShapeTool => tool in SHAPE_CLICKS;

export type ShapeBuild =
  | { error: string }
  | { type: "ring"; tool: "rect" | "circle"; points: Pt[]; areaDoc: number; radiusDoc: number | null }
  | { type: "polyline"; tool: "arc"; points: Pt[]; lengthDoc: number; radiusDoc: number }
  | { type: "angle"; tool: "angle"; degrees: number };

/** What a shape tool draws from its clicks, in document space; shared by the committed shape and its live preview. */
export function buildShape(tool: ShapeTool, doc: readonly Pt[]): ShapeBuild {
  if (doc.length < SHAPE_CLICKS[tool]) return { error: "More points are needed." };
  if (tool === "rect") {
    const ring = rectangleFromCorners(doc[0], doc[1]);
    if (!ring) return { error: "The two corners need a different width and a different height." };
    return { type: "ring", tool, points: ring, areaDoc: polygonArea(ring), radiusDoc: null };
  }
  if (tool === "circle") {
    const circle = circleRing(doc[0], doc[1]);
    if (!circle) return { error: "Click the centre, then a point on the edge, away from the centre." };
    return { type: "ring", tool, points: circle.ring, areaDoc: polygonArea(circle.ring), radiusDoc: circle.radius };
  }
  if (tool === "arc") {
    const arc = arcThrough(doc[0], doc[1], doc[2]);
    if (!arc) return { error: "Those three points are in a line. Use Run for a straight length." };
    let lengthDoc = 0;
    for (let i = 1; i < arc.points.length; i += 1) lengthDoc += dist(arc.points[i - 1], arc.points[i]);
    return { type: "polyline", tool, points: arc.points, lengthDoc, radiusDoc: arc.radius };
  }
  const degrees = angleAt(doc[0], doc[1], doc[2]);
  if (degrees === null) return { error: "Both arms of an angle need some length. Click the end of one arm, the corner, then the end of the other." };
  return { type: "angle", tool, degrees };
}
