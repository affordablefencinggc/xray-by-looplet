import type { MultiPolygon } from "polygon-clipping";
import type { Point, Wall } from "./model.ts";

export const CURVED_WALL_MIN_BULGE_MM = 1;
export const CURVED_WALL_MAX_BULGE_MM = 50_000;
export const CURVED_WALL_SEGMENTS = 24;

export type CurvedWallArc = {
  center: Point;
  radius: number;
  startAngle: number;
  endAngle: number;
  /** Signed sweep angle in radians (positive CCW, negative CW). */
  sweepAngle: number;
  arcLength: number;
  chordLength: number;
  bulgeMm: number;
  midPoint: Point;
};

export function isCurvedWall(w: Pick<Wall, "bulgeMm">): boolean {
  return typeof w.bulgeMm === "number" && Number.isFinite(w.bulgeMm) && Math.abs(w.bulgeMm) >= CURVED_WALL_MIN_BULGE_MM;
}

/**
 * Computes exact circular-arc geometry from endpoints a -> b and signed perpendicular
 * sagitta offset bulgeMm (positive = curves to left normal [-dy, dx], negative = right).
 */
export function curvedWallArcGeometry(a: Point, b: Point, bulgeMm: number): CurvedWallArc | null {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const chord = Math.hypot(dx, dy);
  if (chord < 1e-3 || !Number.isFinite(bulgeMm) || Math.abs(bulgeMm) < CURVED_WALL_MIN_BULGE_MM) {
    return null;
  }

  // Cap sagitta cleanly to a semicircle (|bulge| <= 0.49 * chord) so geometry stays strictly non-degenerate
  const maxSafeBulge = chord * 0.49;
  const s = Math.max(-maxSafeBulge, Math.min(maxSafeBulge, bulgeMm));
  const absS = Math.abs(s);
  const halfChord = chord * 0.5;

  // Circle radius R from half-chord c and sagitta h: R = (c^2 + h^2) / (2h)
  const radius = (halfChord * halfChord + absS * absS) / (2 * absS);
  const ux = dx / chord;
  const uy = dy / chord;
  // Left normal of a -> b
  const nx = -uy;
  const ny = ux;
  const sign = s >= 0 ? 1 : -1;

  const midChordX = (a[0] + b[0]) * 0.5;
  const midChordY = (a[1] + b[1]) * 0.5;
  // Center sits along -sign * normal at distance (R - absS) from chord midpoint
  const distToCenter = radius - absS;
  const cx = midChordX - sign * nx * distToCenter;
  const cy = midChordY - sign * ny * distToCenter;

  const startAngle = Math.atan2(a[1] - cy, a[0] - cx);
  const endAngle = Math.atan2(b[1] - cy, b[0] - cx);

  // Midpoint on arc sits at midChord + s * normal
  const midPoint: Point = [midChordX + nx * s, midChordY + ny * s];
  const midAngle = Math.atan2(midPoint[1] - cy, midPoint[0] - cx);

  // Compute exact signed sweep from startAngle through midAngle to endAngle
  const normAngle = (ang: number) => {
    let v = ang % (Math.PI * 2);
    if (v <= -Math.PI) v += Math.PI * 2;
    if (v > Math.PI) v -= Math.PI * 2;
    return v;
  };
  const d1 = normAngle(midAngle - startAngle);
  const d2 = normAngle(endAngle - midAngle);
  const sweepAngle = d1 + d2;
  const arcLength = radius * Math.abs(sweepAngle);

  return {
    center: [cx, cy],
    radius,
    startAngle,
    endAngle,
    sweepAngle,
    arcLength,
    chordLength: chord,
    bulgeMm: s,
    midPoint,
  };
}

/** True centerline length of a wall in mm (exact arc length for curved walls, chord for straight walls). */
export function wallTrueLength(w: Pick<Wall, "a" | "b" | "bulgeMm">): number {
  if (isCurvedWall(w)) {
    const arc = curvedWallArcGeometry(w.a, w.b, w.bulgeMm!);
    if (arc) return arc.arcLength;
  }
  return Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
}

/** Samples centerline points along a curved wall (or returns [a, b] for straight walls). */
export function wallCenterlinePoints(
  w: Pick<Wall, "a" | "b" | "bulgeMm">,
  segments = CURVED_WALL_SEGMENTS,
): Point[] {
  if (!isCurvedWall(w)) return [w.a, w.b];
  const arc = curvedWallArcGeometry(w.a, w.b, w.bulgeMm!);
  if (!arc) return [w.a, w.b];
  const n = Math.max(8, Math.min(64, Math.round(segments)));
  const pts: Point[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const ang = arc.startAngle + arc.sweepAngle * t;
    pts.push([arc.center[0] + Math.cos(ang) * arc.radius, arc.center[1] + Math.sin(ang) * arc.radius]);
  }
  // Pin endpoints exactly to authored coordinates
  pts[0] = [w.a[0], w.a[1]];
  pts[pts.length - 1] = [w.b[0], w.b[1]];
  return pts;
}

/**
 * Generates a clean, closed, non-self-intersecting MultiPolygon ribbon for a curved wall layer
 * between signed normal offsets [lo, hi] (same sign convention as straight wallOutline).
 */
export function curvedWallRibbonPolygon(
  a: Point,
  b: Point,
  bulgeMm: number,
  lo: number,
  hi: number,
  segments = CURVED_WALL_SEGMENTS,
): MultiPolygon | null {
  const arc = curvedWallArcGeometry(a, b, bulgeMm);
  if (!arc) return null;

  const n = Math.max(8, Math.min(64, Math.round(segments)));
  // Radial sign: at midPoint, outward radial vector equals (sign * leftNormal)
  // so moving +offset along leftNormal changes radius by (sign * offset)
  const sign = arc.bulgeMm >= 0 ? 1 : -1;
  const rLo = Math.max(10, arc.radius + sign * lo);
  const rHi = Math.max(10, arc.radius + sign * hi);
  if (Math.abs(rHi - rLo) < 0.5) return null;

  const sideA: Point[] = [];
  const sideB: Point[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const ang = arc.startAngle + arc.sweepAngle * t;
    const cos = Math.cos(ang);
    const sin = Math.sin(ang);
    sideA.push([arc.center[0] + cos * rLo, arc.center[1] + sin * rLo]);
    sideB.push([arc.center[0] + cos * rHi, arc.center[1] + sin * rHi]);
  }

  const ring: Point[] = [...sideA, ...sideB.reverse()];
  ring.push([ring[0]![0], ring[0]![1]]);
  return [[ring]];
}

/** Projects a 2D plan point onto the closest point along a curved wall centerline. */
export function distancePointToWallCenterline(
  pt: Point,
  w: Pick<Wall, "a" | "b" | "bulgeMm">,
): { distance: number; offsetAlongMm: number; closest: Point } {
  const pts = wallCenterlinePoints(w, CURVED_WALL_SEGMENTS);
  let bestDist = Infinity;
  let bestClosest: Point = pts[0]!;
  let bestOffset = 0;
  let accum = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i]!;
    const p1 = pts[i + 1]!;
    const vx = p1[0] - p0[0];
    const vy = p1[1] - p0[1];
    const segLen = Math.hypot(vx, vy);
    const t = segLen > 1e-6 ? Math.max(0, Math.min(1, ((pt[0] - p0[0]) * vx + (pt[1] - p0[1]) * vy) / (segLen * segLen))) : 0;
    const cx = p0[0] + vx * t;
    const cy = p0[1] + vy * t;
    const d = Math.hypot(pt[0] - cx, pt[1] - cy);
    if (d < bestDist) {
      bestDist = d;
      bestClosest = [cx, cy];
      bestOffset = accum + segLen * t;
    }
    accum += segLen;
  }
  return { distance: bestDist, offsetAlongMm: bestOffset, closest: bestClosest };
}
