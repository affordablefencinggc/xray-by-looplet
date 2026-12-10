/**
 * Snapping to the drawing's own linework, plus ortho/polar angle locking.
 *
 * Everything here is pure and works in source-page units (the same top-left,
 * y-down units a measurement point is stored in), so a snapped point is exactly
 * a point on the drawing and never depends on zoom, pan or the screen.
 *
 * Linework comes from two places: the CAD view's own geometry (exact entity
 * endpoints) and the vector paths of a PDF page. A scanned page has none, and
 * snapping then simply does nothing rather than guessing.
 */

export type Point = { x: number; y: number };

/** Straight segments are flat [x1, y1, x2, y2, ...]; `points` are flat [x, y, ...]
 * snap-only points (the ends of arcs and curves, whose flattened pieces are not
 * real endpoints and so are not offered as segments). */
export type Linework = {
  lines: ArrayLike<number>;
  points: ArrayLike<number>;
  /** Flattened chords of Bezier curves (circles and arcs) used for edge/ray snapping only — never offered as false endpoints or midpoints (#223). */
  curveLines?: ArrayLike<number>;
  /** True when the source had more geometry than the cap; snapping is then partial. */
  truncated: boolean;
};

export type SnapKind = "endpoint" | "intersection" | "midpoint" | "perpendicular" | "nearest";

export type LineworkSnap = { point: Point; kind: SnapKind; distance: number };

export const MAX_SEGMENTS = 400_000;

/** How much of the radius each kind gives away. A closer endpoint beats a
 * midpoint, but a midpoint right under the cursor beats a far endpoint. */
const KIND_BIAS: Record<SnapKind, number> = {
  endpoint: 0,
  intersection: 0.05,
  midpoint: 0.2,
  perpendicular: 0.3,
  nearest: 1,
};

/** Fraction of the pick radius within which the nearest point on a line is offered. */
const NEAREST_REACH = 0.5;
/** Segments within reach that each contribute their own points. */
const MAX_FOUND_SEGMENTS = 2000;
/** Of those, the nearest this many are checked pairwise for crossings (O(n^2)). */
const MAX_CROSSING_SEGMENTS = 48;
const MAX_CELL_ENTRIES = 4_000_000;

export type LineIndex = {
  linework: Linework;
  cell: number;
  minX: number;
  minY: number;
  cols: number;
  rows: number;
  cells: Map<number, number[]>;
  curveCells: Map<number, number[]>;
  pointCells: Map<number, number[]>;
  /** True when the grid stopped early, so some segments cannot be found by a query. */
  incomplete: boolean;
};

export function emptyLinework(): Linework {
  return { lines: [], points: [], truncated: false };
}

export function lineworkSegmentCount(linework: Linework): number {
  return Math.floor(linework.lines.length / 4);
}

/** Drop anything that is not a finite number and cap the size. Used on every
 * externally supplied linework before it is indexed. */
export function sanitizeLinework(input: {
  lines: ArrayLike<number>;
  points?: ArrayLike<number>;
  curveLines?: ArrayLike<number>;
  truncated?: boolean;
}): Linework {
  const lines: number[] = [];
  let truncated = Boolean(input.truncated);
  for (let i = 0; i + 3 < input.lines.length; i += 4) {
    const a = input.lines[i], b = input.lines[i + 1], c = input.lines[i + 2], d = input.lines[i + 3];
    if (!(Number.isFinite(a) && Number.isFinite(b) && Number.isFinite(c) && Number.isFinite(d))) continue;
    if (a === c && b === d) continue;
    if (lines.length / 4 >= MAX_SEGMENTS) { truncated = true; break; }
    lines.push(a, b, c, d);
  }
  const points: number[] = [];
  const raw = input.points ?? [];
  for (let i = 0; i + 1 < raw.length; i += 2) {
    if (Number.isFinite(raw[i]) && Number.isFinite(raw[i + 1])) points.push(raw[i], raw[i + 1]);
    if (points.length / 2 >= MAX_SEGMENTS) { truncated = true; break; }
  }
  const curveLines: number[] = [];
  const rawCurves = input.curveLines ?? [];
  for (let i = 0; i + 3 < rawCurves.length; i += 4) {
    const a = rawCurves[i], b = rawCurves[i + 1], c = rawCurves[i + 2], d = rawCurves[i + 3];
    if (!(Number.isFinite(a) && Number.isFinite(b) && Number.isFinite(c) && Number.isFinite(d))) continue;
    if (a === c && b === d) continue;
    if (curveLines.length / 4 >= MAX_SEGMENTS) { truncated = true; break; }
    curveLines.push(a, b, c, d);
  }
  return curveLines.length ? { lines, points, curveLines, truncated } : { lines, points, truncated };
}

/** A uniform grid. Queries touch only the cells around the pointer, so a sheet
 * with hundreds of thousands of segments still snaps instantly. */
export function buildLineIndex(linework: Linework): LineIndex {
  const { lines, points } = linework;
  const curveLines = linework.curveLines ?? [];
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  const grow = (x: number, y: number) => {
    if (x < minX) minX = x; if (y < minY) minY = y;
    if (x > maxX) maxX = x; if (y > maxY) maxY = y;
  };
  for (let i = 0; i + 3 < lines.length; i += 4) { grow(lines[i], lines[i + 1]); grow(lines[i + 2], lines[i + 3]); }
  for (let i = 0; i + 3 < curveLines.length; i += 4) { grow(curveLines[i], curveLines[i + 1]); grow(curveLines[i + 2], curveLines[i + 3]); }
  for (let i = 0; i + 1 < points.length; i += 2) grow(points[i], points[i + 1]);
  if (!Number.isFinite(minX)) {
    return { linework, cell: 1, minX: 0, minY: 0, cols: 1, rows: 1, cells: new Map(), curveCells: new Map(), pointCells: new Map(), incomplete: false };
  }
  const count = Math.floor(lines.length / 4) + Math.floor(curveLines.length / 4) + Math.floor(points.length / 2);
  const span = Math.max(maxX - minX, maxY - minY, 1e-6);
  // About 4 entries per cell on average, never more than 2048 cells a side.
  const side = Math.min(2048, Math.max(1, Math.ceil(Math.sqrt(count / 4))));
  const cell = span / side;
  const cols = Math.max(1, Math.ceil((maxX - minX) / cell) + 1);
  const rows = Math.max(1, Math.ceil((maxY - minY) / cell) + 1);
  const cells = new Map<number, number[]>();
  const curveCells = new Map<number, number[]>();
  const pointCells = new Map<number, number[]>();
  let entries = 0;
  let incomplete = false;
  const col = (x: number) => Math.min(cols - 1, Math.max(0, Math.floor((x - minX) / cell)));
  const row = (y: number) => Math.min(rows - 1, Math.max(0, Math.floor((y - minY) / cell)));
  const add = (map: Map<number, number[]>, key: number, id: number) => {
    const list = map.get(key);
    if (list) list.push(id); else map.set(key, [id]);
    entries += 1;
  };
  const rasterizeSegments = (segArr: ArrayLike<number>, targetMap: Map<number, number[]>) => {
    for (let i = 0, id = 0; i + 3 < segArr.length; i += 4, id += 1) {
      const c0 = col(Math.min(segArr[i], segArr[i + 2])), c1 = col(Math.max(segArr[i], segArr[i + 2]));
      const r0 = row(Math.min(segArr[i + 1], segArr[i + 3])), r1 = row(Math.max(segArr[i + 1], segArr[i + 3]));
      if (entries > MAX_CELL_ENTRIES) { incomplete = true; break; }
      const ax = segArr[i], ay = segArr[i + 1], bx = segArr[i + 2], by = segArr[i + 3];
      if (c0 === c1 || r0 === r1 || (c1 - c0 + 1) * (r1 - r0 + 1) <= 256) {
        for (let r = r0; r <= r1; r += 1) for (let c = c0; c <= c1; c += 1) add(targetMap, r * cols + c, id);
      } else {
        // A long diagonal: cover exactly the cells it crosses, one column at a time, so
        // no cell it clips at a corner is missed.
        const left = Math.min(ax, bx), right = Math.max(ax, bx);
        const slope = (by - ay) / (bx - ax);
        for (let c = c0; c <= c1; c += 1) {
          const x0 = Math.max(left, minX + c * cell), x1 = Math.min(right, minX + (c + 1) * cell);
          const y0 = ay + (x0 - ax) * slope, y1 = ay + (x1 - ax) * slope;
          const rLo = row(Math.min(y0, y1)), rHi = row(Math.max(y0, y1));
          for (let r = rLo; r <= rHi; r += 1) add(targetMap, r * cols + c, id);
        }
      }
    }
  };
  rasterizeSegments(lines, cells);
  rasterizeSegments(curveLines, curveCells);
  for (let i = 0, id = 0; i + 1 < points.length; i += 2, id += 1) add(pointCells, row(points[i + 1]) * cols + col(points[i]), id);
  return { linework, cell, minX, minY, cols, rows, cells, curveCells, pointCells, incomplete };
}

function cellRange(index: LineIndex, p: Point, radius: number) {
  const c0 = Math.max(0, Math.floor((p.x - radius - index.minX) / index.cell));
  const c1 = Math.min(index.cols - 1, Math.floor((p.x + radius - index.minX) / index.cell));
  const r0 = Math.max(0, Math.floor((p.y - radius - index.minY) / index.cell));
  const r1 = Math.min(index.rows - 1, Math.floor((p.y + radius - index.minY) / index.cell));
  return { c0, c1, r0, r1 };
}

type Segment = { id: number; ax: number; ay: number; bx: number; by: number };

function segmentsNearInMap(
  index: LineIndex,
  cellMap: Map<number, number[]>,
  segArr: ArrayLike<number>,
  p: Point,
  radius: number,
): Segment[] {
  if (!segArr.length || !cellMap.size) return [];
  const { c0, c1, r0, r1 } = cellRange(index, p, radius);
  const seen = new Set<number>();
  const found: Array<Segment & { d: number }> = [];
  for (let r = r0; r <= r1; r += 1) {
    for (let c = c0; c <= c1; c += 1) {
      const ids = cellMap.get(r * index.cols + c);
      if (!ids) continue;
      for (const id of ids) {
        if (seen.has(id)) continue;
        seen.add(id);
        const ax = segArr[id * 4], ay = segArr[id * 4 + 1], bx = segArr[id * 4 + 2], by = segArr[id * 4 + 3];
        const d = distanceToSegment(p, ax, ay, bx, by);
        if (d <= radius) found.push({ id, ax, ay, bx, by, d });
      }
    }
  }
  found.sort((a, b) => a.d - b.d);
  return found.slice(0, MAX_FOUND_SEGMENTS);
}

function segmentsNear(index: LineIndex, p: Point, radius: number): Segment[] {
  return segmentsNearInMap(index, index.cells, index.linework.lines, p, radius);
}

function curveSegmentsNear(index: LineIndex, p: Point, radius: number): Segment[] {
  const curveLines = index.linework.curveLines;
  if (!curveLines?.length) return [];
  return segmentsNearInMap(index, index.curveCells, curveLines, p, radius);
}

export function distanceToSegment(p: Point, ax: number, ay: number, bx: number, by: number): number {
  const q = closestOnSegment(p, ax, ay, bx, by);
  return Math.hypot(p.x - q.x, p.y - q.y);
}

function closestOnSegment(p: Point, ax: number, ay: number, bx: number, by: number): Point {
  const dx = bx - ax, dy = by - ay;
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return { x: ax, y: ay };
  const t = Math.max(0, Math.min(1, ((p.x - ax) * dx + (p.y - ay) * dy) / len2));
  return { x: ax + dx * t, y: ay + dy * t };
}

/** Where two segments cross (end points included), or null for parallel/disjoint. */
export function segmentIntersection(a: Segment, b: Segment): Point | null {
  const rx = a.bx - a.ax, ry = a.by - a.ay;
  const sx = b.bx - b.ax, sy = b.by - b.ay;
  const denom = rx * sy - ry * sx;
  if (Math.abs(denom) < 1e-12) return null;
  const qpx = b.ax - a.ax, qpy = b.ay - a.ay;
  const t = (qpx * sy - qpy * sx) / denom;
  const u = (qpx * ry - qpy * rx) / denom;
  const eps = 1e-9;
  if (t < -eps || t > 1 + eps || u < -eps || u > 1 + eps) return null;
  return { x: a.ax + rx * t, y: a.ay + ry * t };
}

/** Where a ray from `origin` along unit vector (ux, uy) meets a segment. */
function rayHit(origin: Point, ux: number, uy: number, s: Segment): Point | null {
  const sx = s.bx - s.ax, sy = s.by - s.ay;
  const denom = ux * sy - uy * sx;
  if (Math.abs(denom) < 1e-12) return null;
  const qx = s.ax - origin.x, qy = s.ay - origin.y;
  const t = (qx * sy - qy * sx) / denom;
  const u = (qx * uy - qy * ux) / denom;
  if (t < 0 || u < -1e-9 || u > 1 + 1e-9) return null;
  return { x: origin.x + ux * t, y: origin.y + uy * t };
}

export type SnapOptions = {
  /** Pick radius in source units (screen pixels divided by the page scale). */
  radius: number;
  /** The previous point of the measurement in progress, for perpendicular snaps. */
  from?: Point | null;
  /** When an angle lock is active: the ray along which a point may be snapped. */
  ray?: { ux: number; uy: number } | null;
  kinds?: ReadonlySet<SnapKind> | null;
};

/** The best snap near `p`, or null. Endpoints and curve ends, then crossings,
 * midpoints, the foot of a perpendicular from `from`, and finally the nearest
 * point on a line. */
export function snapToLinework(index: LineIndex, p: Point, options: SnapOptions): LineworkSnap | null {
  const { radius } = options;
  if (!(radius > 0) || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return null;
  const allowed = (kind: SnapKind) => !options.kinds || options.kinds.has(kind);
  let best: LineworkSnap | null = null;
  let bestScore = Infinity;
  const offer = (point: Point, kind: SnapKind, fullNearestReach = false) => {
    if (!allowed(kind)) return;
    const distance = Math.hypot(point.x - p.x, point.y - p.y);
    if (distance > radius) return;
    // Sliding onto a straight line only when clearly on it; real points and curved circle/arc edges keep full reach (#223).
    if (kind === "nearest" && !fullNearestReach && distance > radius * NEAREST_REACH) return;
    const score = distance + KIND_BIAS[kind] * radius;
    if (score < bestScore) { bestScore = score; best = { point: { x: point.x, y: point.y }, kind, distance }; }
  };

  const segments = segmentsNear(index, p, radius);
  const curveSegments = curveSegmentsNear(index, p, radius);
  for (const s of segments) {
    offer({ x: s.ax, y: s.ay }, "endpoint");
    offer({ x: s.bx, y: s.by }, "endpoint");
    offer({ x: (s.ax + s.bx) / 2, y: (s.ay + s.by) / 2 }, "midpoint");
  }
  // Ends of arcs and curves.
  const pts = index.linework.points;
  const { c0, c1, r0, r1 } = cellRange(index, p, radius);
  for (let r = r0; r <= r1; r += 1) {
    for (let c = c0; c <= c1; c += 1) {
      const ids = index.pointCells.get(r * index.cols + c);
      if (ids) for (const id of ids) offer({ x: pts[id * 2], y: pts[id * 2 + 1] }, "endpoint");
    }
  }
  // With an angle lock only the locked direction's own hits count, never an off-axis crossing.
  if (allowed("intersection") && !options.ray) {
    const near = segments.slice(0, MAX_CROSSING_SEGMENTS);
    for (let i = 0; i < near.length; i += 1) {
      for (let j = i + 1; j < near.length; j += 1) {
        const hit = segmentIntersection(near[i], near[j]);
        if (hit) offer(hit, "intersection");
      }
    }
  }
  if (options.from && allowed("perpendicular")) {
    for (const s of segments) {
      const dx = s.bx - s.ax, dy = s.by - s.ay;
      const len2 = dx * dx + dy * dy;
      if (len2 === 0) continue;
      const t = ((options.from.x - s.ax) * dx + (options.from.y - s.ay) * dy) / len2;
      if (t > 0 && t < 1) offer({ x: s.ax + dx * t, y: s.ay + dy * t }, "perpendicular");
    }
  }
  if (options.ray && allowed("intersection")) {
    // Hold the angle and stop exactly where the ray meets a line or curve edge.
    const origin = options.from;
    if (origin) {
      for (const s of segments) {
        const hit = rayHit(origin, options.ray.ux, options.ray.uy, s);
        if (hit) offer(hit, "intersection");
      }
      for (const s of curveSegments) {
        const hit = rayHit(origin, options.ray.ux, options.ray.uy, s);
        if (hit) offer(hit, "intersection");
      }
    }
  }
  if (allowed("nearest")) {
    for (const s of segments) offer(closestOnSegment(p, s.ax, s.ay, s.bx, s.by), "nearest");
    // #223: Snap smoothly onto drawn circle and arc edges without exposing chord vertices as endpoints.
    for (const s of curveSegments) offer(closestOnSegment(p, s.ax, s.ay, s.bx, s.by), "nearest", true);
  }
  return best;
}

// -- ortho / polar -------------------------------------------------------------

export type AngleLock = "off" | "ortho" | "polar";

export type AngleLockResult = {
  point: Point;
  /** The locked direction as a unit vector, or null when the pointer was not locked. */
  ray: { ux: number; uy: number } | null;
  /** The locked angle in degrees from the +x axis, y down (so 90 is straight down). */
  angleDeg: number | null;
};

export const POLAR_STEPS = [5, 10, 15, 22.5, 30, 45, 90] as const;
const POLAR_TOLERANCE_DEG = 4;

/** Hold the segment from `origin` to `pointer` on an axis (ortho) or on the
 * nearest multiple of `stepDeg` when within a few degrees of it (polar). */
export function constrainAngle(
  origin: Point | null,
  pointer: Point,
  lock: AngleLock,
  stepDeg = 45,
): AngleLockResult {
  const free: AngleLockResult = { point: pointer, ray: null, angleDeg: null };
  if (!origin || lock === "off") return free;
  const dx = pointer.x - origin.x, dy = pointer.y - origin.y;
  const length = Math.hypot(dx, dy);
  if (!(length > 1e-9)) return free;
  const raw = (Math.atan2(dy, dx) * 180) / Math.PI;
  let target: number;
  if (lock === "ortho") {
    target = Math.round(raw / 90) * 90;
  } else {
    const step = Number.isFinite(stepDeg) && stepDeg > 0 ? stepDeg : 45;
    target = Math.round(raw / step) * step;
    if (Math.abs(raw - target) > POLAR_TOLERANCE_DEG) return free;
  }
  const rad = (target * Math.PI) / 180;
  const ux = Math.abs(Math.cos(rad)) < 1e-12 ? 0 : Math.cos(rad);
  const uy = Math.abs(Math.sin(rad)) < 1e-12 ? 0 : Math.sin(rad);
  // Keep the pointer's distance along the locked direction.
  const along = Math.max(0, dx * ux + dy * uy);
  let normalised = target % 360;
  if (normalised > 180) normalised -= 360;
  if (normalised <= -180) normalised += 360;
  return {
    point: { x: origin.x + ux * along, y: origin.y + uy * along },
    ray: { ux, uy },
    angleDeg: normalised,
  };
}

export type ResolvedPoint = {
  point: Point;
  /** False when an object snap overrode the angle lock, so the lock must not be shown. */
  lockHeld: boolean;
  /** What the point locked onto, if anything. */
  snap: LineworkSnap | null;
  lock: AngleLockResult;
};

/** The one place that turns a raw pointer position into the point a click
 * records. Object snaps override the angle lock (as in CAD); with the lock
 * on, a line that crosses the locked direction is also a snap target. */
export function resolveLinePoint(
  index: LineIndex | null,
  pointer: Point,
  options: {
    radius: number;
    from?: Point | null;
    lock?: AngleLock;
    polarStepDeg?: number;
    snapEnabled: boolean;
  },
): ResolvedPoint {
  const lock = constrainAngle(options.from ?? null, pointer, options.lock ?? "off", options.polarStepDeg);
  if (!options.snapEnabled || !index) return { point: lock.point, snap: null, lock, lockHeld: lock.ray !== null };
  const from = options.from ?? null;
  const pointKinds = new Set<SnapKind>(["endpoint", "intersection", "midpoint", "perpendicular"]);
  // A real point of the drawing under the cursor always wins, even off the lock.
  let snap = snapToLinework(index, pointer, { radius: options.radius, from, kinds: pointKinds });
  if (!snap && lock.ray) {
    // Otherwise stay on the locked direction and stop where it meets a line.
    snap = snapToLinework(index, lock.point, { radius: options.radius, from, ray: lock.ray, kinds: new Set<SnapKind>(["intersection"]) });
  } else if (!snap) {
    snap = snapToLinework(index, pointer, { radius: options.radius, from, kinds: new Set<SnapKind>(["nearest"]) });
  }
  const point = snap ? snap.point : lock.point;
  let lockHeld = lock.ray !== null;
  if (lockHeld && from && lock.ray && snap) {
    // An object snap that is not on the held direction overrides the lock.
    const off = Math.abs((point.x - from.x) * lock.ray.uy - (point.y - from.y) * lock.ray.ux);
    lockHeld = off < 1e-6 * Math.max(1, Math.hypot(point.x - from.x, point.y - from.y));
  }
  return { point, snap, lock, lockHeld };
}
