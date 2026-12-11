import {
  add,
  sub,
  mul,
  unit,
  distance,
  intersection,
  projectPoint,
  cross,
  wallThickness,
  type Point,
  type ArchitectProject,
} from "./model.ts";
export type SnapKind =
  | "endpoint"
  | "midpoint"
  | "center"
  | "intersection"
  | "perpendicular"
  | "tangent"
  | "extension"
  | "centreline"
  | "wall-face"
  | "origin"
  | "grid";
export const SNAP_KINDS: SnapKind[] = [
  "endpoint",
  "midpoint",
  "center",
  "intersection",
  "perpendicular",
  "tangent",
  "extension",
  "centreline",
  "wall-face",
  "origin",
  "grid",
];
export const SNAP_LABELS: Record<SnapKind, string> = {
  endpoint: "Endpoint",
  midpoint: "Midpoint",
  center: "Centre",
  intersection: "Intersection",
  perpendicular: "Perpendicular",
  tangent: "Tangent",
  extension: "Extension",
  centreline: "Wall centreline",
  "wall-face": "Wall face",
  origin: "Origin (0,0)",
  grid: "Grid",
};
export interface SnapOptions {
  /** Settable grid snap interval in mm (0 disables grid snapping). */
  gridMm?: number;
  /** Prefer outer/inner wall face corners when tracing roofs and slabs. */
  preferOuterFace?: boolean;
}
export function snapPoint(
  p: Point,
  project: ArchitectProject,
  levelId: string,
  tolerance: number,
  kinds: SnapKind[],
  anchor: Point | null = null,
  options: SnapOptions = {},
) {
  const candidates: { point: Point; kind: SnapKind; priority: number }[] = [],
    walls = project.walls.filter((e) => e.levelId === levelId),
    segments = [...walls, ...project.lines.filter((e) => e.levelId === levelId)],
    push = (point: Point, kind: SnapKind, priority = 2) => {
      if (kinds.includes(kind) && distance(point, p) <= tolerance) candidates.push({ point, kind, priority });
    };

  // Origin (0, 0) snap (CR-04)
  push([0, 0], "origin", 1);

  for (const e of segments) {
    push(e.a, "endpoint", 1);
    push(e.b, "endpoint", 1);
    push(mul(add(e.a, e.b), 0.5), "midpoint", 1);
    // Wall centreline / segment snap (on-segment projection, excluding endpoints already covered)
    const onSeg = projectPoint(p, e.a, e.b, true);
    if (distance(onSeg, e.a) > 0.5 && distance(onSeg, e.b) > 0.5) {
      push(onSeg, "centreline", 3);
    }
    const foot = projectPoint(p, e.a, e.b, false);
    if (distance(e.a, foot) + distance(foot, e.b) > distance(e.a, e.b) + 0.01)
      push(foot, "extension", 4);
    if (anchor) push(projectPoint(anchor, e.a, e.b, false), "perpendicular", 2);
  }

  // Wall outer & inner face snaps + face corner vertices (CR-04)
  const faceCornerPriority = options.preferOuterFace ? 0 : 2;
  const faceEdgePriority = options.preferOuterFace ? 1 : 3;
  for (const w of walls) {
    const halfT = wallThickness(w) / 2;
    if (halfT <= 0) continue;
    const d = unit(w.a, w.b);
    const n: Point = [-d[1], d[0]];
    for (const sign of [-1, 1]) {
      const fa = add(w.a, mul(n, halfT * sign));
      const fb = add(w.b, mul(n, halfT * sign));
      push(fa, "wall-face", faceCornerPriority);
      push(fb, "wall-face", faceCornerPriority);
      const onFace = projectPoint(p, fa, fb, true);
      if (distance(onFace, fa) > 0.5 && distance(onFace, fb) > 0.5) {
        push(onFace, "wall-face", faceEdgePriority);
      }
    }
  }
  for (let i = 0; i < segments.length; i++)
    for (let j = i + 1; j < segments.length; j++) {
      const hit = intersection(segments[i].a, segments[i].b, segments[j].a, segments[j].b);
      if (hit) push(hit, "intersection", 1);
    }
  const circles: {
      center: Point;
      radius: number;
      startAngle?: number;
      endAngle?: number;
      clockwise?: boolean;
    }[] = [...project.circles, ...project.arcs].filter((c) => c.levelId === levelId),
    inArc = (c: (typeof circles)[number], pt: Point) => {
      if (c.startAngle === undefined || c.endAngle === undefined) return true;
      const normalize = (n: number) => ((n % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2),
        angle = Math.atan2(pt[1] - c.center[1], pt[0] - c.center[0]);
      return c.clockwise
        ? normalize(c.startAngle - angle) <= normalize(c.startAngle - c.endAngle) + 1e-7
        : normalize(angle - c.startAngle) <= normalize(c.endAngle - c.startAngle) + 1e-7;
    };
  for (const c of circles) {
    push(c.center, "center", 1);
    if (c.startAngle !== undefined && c.endAngle !== undefined)
      for (const angle of [c.startAngle, c.endAngle])
        push(add(c.center, [Math.cos(angle) * c.radius, Math.sin(angle) * c.radius]), "endpoint", 1);
    if (anchor) {
      const d = distance(anchor, c.center),
        angle = Math.atan2(anchor[1] - c.center[1], anchor[0] - c.center[0]);
      if (d > 0.001) {
        for (const sign of [1, -1]) {
          const pt = add(c.center, [
            Math.cos(angle) * c.radius * sign,
            Math.sin(angle) * c.radius * sign,
          ]);
          if (inArc(c, pt)) push(pt, "perpendicular", 2);
        }
      }
      if (d > c.radius) {
        const delta = Math.acos(c.radius / d);
        for (const a of [angle + delta, angle - delta]) {
          const pt = add(c.center, [Math.cos(a) * c.radius, Math.sin(a) * c.radius]);
          if (inArc(c, pt)) push(pt, "tangent", 2);
        }
      }
    }
    for (const segment of segments) {
      const v = sub(segment.b, segment.a),
        q = sub(segment.a, c.center),
        A = v[0] ** 2 + v[1] ** 2,
        B = 2 * (q[0] * v[0] + q[1] * v[1]),
        C = q[0] ** 2 + q[1] ** 2 - c.radius ** 2,
        discriminant = B * B - 4 * A * C;
      if (discriminant >= 0)
        for (const sign of [-1, 1]) {
          const t = (-B + sign * Math.sqrt(discriminant)) / (2 * A);
          if (t >= 0 && t <= 1) {
            const pt = add(segment.a, mul(v, t));
            if (inArc(c, pt)) push(pt, "intersection", 1);
          }
        }
    }
  }
  for (let i = 0; i < circles.length; i++)
    for (let j = i + 1; j < circles.length; j++) {
      const a = circles[i],
        b = circles[j],
        d = distance(a.center, b.center);
      if (d < 0.001 || d > a.radius + b.radius || d < Math.abs(a.radius - b.radius)) continue;
      const along = (a.radius * a.radius - b.radius * b.radius + d * d) / (2 * d),
        height = Math.sqrt(Math.max(0, a.radius * a.radius - along * along)),
        u = unit(a.center, b.center),
        mid = add(a.center, mul(u, along));
      for (const sign of [-1, 1]) {
        const pt = add(mid, mul([-u[1], u[0]], height * sign));
        if (inArc(a, pt) && inArc(b, pt)) push(pt, "intersection", 1);
      }
    }
  // An extension is a guide, not a connection. Near an existing endpoint,
  // prefer joining it even when the pointer is closer to its extended line.
  const hasEndpoint = candidates.some((candidate) => candidate.kind === "endpoint");
  const filtered = candidates.filter((candidate) => !hasEndpoint || candidate.kind !== "extension");
  if (filtered.length > 0) {
    filtered.sort((a, b) => a.priority - b.priority || distance(a.point, p) - distance(b.point, p));
    const best = filtered[0]!;
    return { point: best.point, kind: best.kind };
  }
  // Grid snap fallback when no geometric snap hit (CR-04)
  const gridMm = options.gridMm ?? 0;
  if (gridMm > 0 && kinds.includes("grid")) {
    const gx = Math.round(p[0] / gridMm) * gridMm;
    const gy = Math.round(p[1] / gridMm) * gridMm;
    return {
      point: [Math.round(gx * 10) / 10, Math.round(gy * 10) / 10] as Point,
      kind: "grid" as SnapKind,
    };
  }
  return { point: p, kind: null };
}
export function constrainPoint(
  anchor: Point,
  p: Point,
  mode: "free" | "ortho" | "polar",
  angleDegrees: number,
  lengthMm: number | null = null,
): Point {
  if (
    mode === "polar" &&
    (!Number.isFinite(angleDegrees) || angleDegrees <= 0 || angleDegrees > 180)
  )
    throw Error("Polar angle must be greater than 0 and at most 180 degrees.");
  const v = sub(p, anchor),
    angle = Math.atan2(v[1], v[0]),
    step = ((mode === "ortho" ? 90 : angleDegrees) * Math.PI) / 180,
    a = mode === "free" ? angle : Math.round(angle / step) * step,
    len = lengthMm ?? distance(anchor, p);
  return [anchor[0] + Math.cos(a) * len, anchor[1] + Math.sin(a) * len];
}
export function offsetSegment(a: Point, b: Point, offset: number) {
  const d = unit(a, b),
    normal: Point = [-d[1], d[0]];
  return { a: add(a, mul(normal, offset)), b: add(b, mul(normal, offset)) };
}
export function mirrorPoint(p: Point, a: Point, b: Point): Point {
  return sub(mul(projectPoint(p, a, b, false), 2), p);
}
export function trimSegment(a: Point, b: Point, c: Point, d: Point, keep: Point) {
  const cut = intersection(a, b, c, d);
  if (!cut) throw Error("The trim boundary must cross the selected segment.");
  return distance(keep, a) < distance(keep, b) ? { a, b: cut } : { a: cut, b };
}
export function extendSegment(a: Point, b: Point, c: Point, d: Point) {
  const hit = intersection(a, b, c, d, false);
  if (!hit) throw Error("Parallel segments cannot meet.");
  if (distance(a, hit) + distance(hit, b) <= distance(a, b) + 0.001)
    throw Error("The intersection is already inside the selected segment.");
  return distance(a, hit) < distance(b, hit) ? { a: hit, b } : { a, b: hit };
}
// Tangential circular fillet between two intersecting reference segments.
export function fillet(a: Point, b: Point, c: Point, d: Point, radius: number) {
  const corner = intersection(a, b, c, d, false);
  if (!corner || radius <= 0) throw Error("Fillet needs intersecting lines and a positive radius.");
  const end1 = distance(a, corner) > distance(b, corner) ? a : b,
    end2 = distance(c, corner) > distance(d, corner) ? c : d,
    u = unit(corner, end1),
    v = unit(corner, end2),
    angle = Math.acos(Math.max(-1, Math.min(1, u[0] * v[0] + u[1] * v[1])));
  if (angle < 0.01 || Math.abs(Math.PI - angle) < 0.01)
    throw Error("These lines do not form a fillet corner.");
  const run = radius / Math.tan(angle / 2);
  if (run > Math.min(distance(corner, end1), distance(corner, end2)))
    throw Error("Radius is too large for these segments.");
  const tangent1 = add(corner, mul(u, run)),
    tangent2 = add(corner, mul(v, run)),
    bisector = mul(add(u, v), 1 / distance([0, 0], add(u, v))),
    center = add(corner, mul(bisector, radius / Math.sin(angle / 2)));
  return {
    a: end1,
    b: tangent1,
    c: tangent2,
    d: end2,
    center,
    radius,
    startAngle: Math.atan2(tangent1[1] - center[1], tangent1[0] - center[0]),
    endAngle: Math.atan2(tangent2[1] - center[1], tangent2[0] - center[0]),
    clockwise: cross(sub(tangent1, center), sub(tangent2, center)) < 0,
  };
}

/** What the drawing entry field understood: a length along the aim, or a complete point. */
export type TypedEntry =
  | { kind: "length"; length: number }
  | { kind: "point"; point: Point; form: "polar" | "absolute" | "relative" };
const TYPED_ENTRY_HELP =
  "Type a length (4500), a length and angle (4500<30), coordinates (1200,3400) or an offset from the last point (@4000,0).";
const MAX_TYPED_MM = 1_000_000;
const POLAR = /^@?(-?\d+(?:\.\d+)?)\s*<\s*(-?\d+(?:\.\d+)?)$/;
const RELATIVE = /^@(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/;
const ABSOLUTE = /^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/;
const LENGTH = /^(\d+(?:\.\d+)?)$/;
/**
 * Typed numeric entry. Angles are in degrees from the model X axis toward +Y, the same sense polar tracking steps use.
 * Relative and polar forms need a previous point; a bare length uses the aim direction and is resolved by the caller.
 */
export function parseTypedEntry(text: string, anchor: Point | null): TypedEntry {
  const t = text.trim();
  const check = (...values: number[]) => {
    if (!values.every((v) => Number.isFinite(v) && Math.abs(v) <= MAX_TYPED_MM))
      throw Error("Typed values must be within 1,000,000 mm. " + TYPED_ENTRY_HELP);
  };
  let m = t.match(POLAR);
  if (m) {
    const length = Number(m[1]), degrees = Number(m[2]);
    check(length, degrees);
    if (length <= 0) throw Error("A typed length must be greater than 0. " + TYPED_ENTRY_HELP);
    if (!anchor) throw Error("Place the first point before typing a length and angle.");
    const a = (degrees * Math.PI) / 180;
    return { kind: "point", form: "polar", point: [anchor[0] + Math.cos(a) * length, anchor[1] + Math.sin(a) * length] };
  }
  m = t.match(RELATIVE);
  if (m) {
    const dx = Number(m[1]), dy = Number(m[2]);
    check(dx, dy);
    if (!anchor) throw Error("Place the first point before typing an offset.");
    if (dx === 0 && dy === 0) throw Error("An offset of 0,0 places nothing. " + TYPED_ENTRY_HELP);
    return { kind: "point", form: "relative", point: [anchor[0] + dx, anchor[1] + dy] };
  }
  m = t.match(ABSOLUTE);
  if (m) {
    const x = Number(m[1]), y = Number(m[2]);
    check(x, y);
    return { kind: "point", form: "absolute", point: [x, y] };
  }
  m = t.match(LENGTH);
  if (m) {
    const length = Number(m[1]);
    check(length);
    if (length <= 0) throw Error("Length must be greater than 0. " + TYPED_ENTRY_HELP);
    return { kind: "length", length };
  }
  // #221: a bare negative number is a mistyped length, not "unrecognised text".
  if (/^-\s*\d+(?:\.\d+)?$/.test(t)) throw Error("Length must be greater than 0. " + TYPED_ENTRY_HELP);
  throw Error(TYPED_ENTRY_HELP);
}
