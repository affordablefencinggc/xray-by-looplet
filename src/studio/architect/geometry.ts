import clipping from "polygon-clipping";
import {
  add,
  sub,
  mul,
  unit,
  cross,
  distance,
  intersection,
  area,
  perimeter,
  pointInPolygon,
  projectPoint,
  wallThickness,
  type Point,
  type Wall,
  type ArchitectProject,
  type Roof,
  type Slab,
  type Stair,
  type Elevator,
} from "./model.ts";
import { Earcut } from "three/src/extras/Earcut.js";
export type Polygon = Point[][];
export type MultiPolygon = Polygon[];
// Boolean intersections can produce coordinates a few floating-point bits apart.
// Canonicalize their inputs at the model's 0.001 mm editing precision so
// coincident layer edges remain identical across successive union/difference calls.
// Sub-grid slivers from repeated mitres can otherwise create cyclic enclosing rings.
const canonical = (polygons: MultiPolygon): MultiPolygon => polygons.map(polygon =>
  polygon.map(ring => ring.map(([x, y]) =>
    [Math.round(x * 1e3) / 1e3, Math.round(y * 1e3) / 1e3] as Point)));
const close = (ring: Point[]): Point[] =>
  distance(ring[0], ring[ring.length - 1]) < 0.001 ? ring : [...ring, ring[0]];
export function union(...polygons: MultiPolygon[]): MultiPolygon {
  const nonempty = polygons.filter((p) => p.length).map(canonical);
  return nonempty.length ? (clipping.union(nonempty[0], ...nonempty.slice(1)) as MultiPolygon) : [];
}
export function difference(a: MultiPolygon, b: MultiPolygon): MultiPolygon {
  return !a.length ? [] : !b.length ? a : (clipping.difference(canonical(a), canonical(b)) as MultiPolygon);
}
export function polygonIntersection(a: MultiPolygon, b: MultiPolygon): MultiPolygon {
  return !a.length || !b.length ? [] : (clipping.intersection(canonical(a), canonical(b)) as MultiPolygon);
}
export const polygonArea = (p: MultiPolygon) =>
  p.reduce((s, r) => s + area(r[0]) - r.slice(1).reduce((a, h) => a + area(h), 0), 0);
export function rectangle(a: Point, b: Point, lo: number, hi: number): MultiPolygon {
  const d = unit(a, b),
    n: Point = [-d[1], d[0]];
  return [
    [close([add(a, mul(n, lo)), add(b, mul(n, lo)), add(b, mul(n, hi)), add(a, mul(n, hi))])],
  ];
}
import { curvedWallRibbonPolygon, isCurvedWall } from "./curvedWall.ts";
export function wallOutline(
  w: Wall,
  p: ArchitectProject,
  lo = -wallThickness(w) / 2,
  hi = wallThickness(w) / 2,
  levelWalls?: readonly Wall[],
): MultiPolygon {
  if (isCurvedWall(w)) {
    const curved = curvedWallRibbonPolygon(w.a, w.b, w.bulgeMm!, lo, hi);
    if (curved) return curved;
  }
  const candidates = levelWalls ?? p.walls;
  const d = unit(w.a, w.b),
    n: Point = [-d[1], d[0]],
    corner = (at: Point, offset: number, isEnd: boolean): Point => {
      let pt = add(at, mul(n, offset));
      const neighbours = candidates.filter(
        (o) =>
          o.id !== w.id &&
          o.levelId === w.levelId &&
          Math.abs(wallThickness(o) - wallThickness(w)) < 0.001 &&
          (distance(o.a, at) < 0.001 || distance(o.b, at) < 0.001),
      );
      if (neighbours.length !== 1) return pt;
      const o = neighbours[0],
        on = unit(o.a, o.b),
        normal: Point = [-on[1], on[0]],
        sameDirection = isEnd ? distance(o.a, at) < 0.001 : distance(o.b, at) < 0.001,
        off = offset * (sameDirection ? 1 : -1),
        hit = intersection(
          add(w.a, mul(n, offset)),
          add(w.b, mul(n, offset)),
          add(o.a, mul(normal, off)),
          add(o.b, mul(normal, off)),
          false,
        );
      if (hit && distance(hit, at) < wallThickness(w) * 8) pt = hit;
      return pt;
    };
  return [
    [
      close([
        corner(w.a, lo, false),
        corner(w.b, lo, true),
        corner(w.b, hi, true),
        corner(w.a, hi, false),
      ]),
    ],
  ];
}
export function wallAtHeight(
  w: Wall,
  p: ArchitectProject,
  h: number,
  lo = -wallThickness(w) / 2,
  hi = wallThickness(w) / 2,
  levelWalls?: readonly Wall[],
  wallOpenings?: readonly ArchitectProject["openings"][number][],
) {
  let polygon = wallOutline(w, p, lo, hi, levelWalls);
  const d = unit(w.a, w.b);
  const openings = wallOpenings ?? p.openings.filter((o) => o.wallId === w.id);
  for (const o of openings.filter(
    (o) => h > o.sill - 0.001 && h < o.sill + o.height - 0.001,
  ))
    polygon = difference(
      polygon,
      rectangle(
        add(w.a, mul(d, o.offset - o.width / 2)),
        add(w.a, mul(d, o.offset + o.width / 2)),
        lo - 1,
        hi + 1,
      ),
    );
  return polygon;
}
export type WallSolid = {
  wallId: string;
  layerId: string;
  name: string;
  kind: "solid" | "assembly" | "void";
  hatch: string;
  levelId: string;
  polygons: MultiPolygon;
  bottom: number;
  top: number;
  /** CR-06: Optional exact roof-plane height function (world mm) for raked/gabled top surfaces. */
  topAt?: (pt: Point) => number;
  volumeM3: number;
};

/** Evaluate a planar RoofFace height (mm above roof bearing) at any plan point (x, y). */
export function evalRoofFaceHeight(face: RoofFace, pt: Point): number {
  const pts = face.points;
  const hs = face.heights;
  if (pts.length < 3) return hs[0] ?? 0;
  const p0 = pts[0]!;
  const h0 = hs[0]!;
  let bestArea = 0;
  let i1 = 1;
  let i2 = 2;
  for (let a = 1; a < pts.length - 1; a++) {
    for (let b = a + 1; b < pts.length; b++) {
      const det = Math.abs(
        (pts[a]![0] - p0[0]) * (pts[b]![1] - p0[1]) - (pts[a]![1] - p0[1]) * (pts[b]![0] - p0[0]),
      );
      if (det > bestArea) {
        bestArea = det;
        i1 = a;
        i2 = b;
      }
    }
  }
  if (bestArea < 1e-6) return h0;
  const p1 = pts[i1]!;
  const p2 = pts[i2]!;
  const h1 = hs[i1]!;
  const h2 = hs[i2]!;
  const det = (p1[0] - p0[0]) * (p2[1] - p0[1]) - (p1[1] - p0[1]) * (p2[0] - p0[0]);
  const u = ((pt[0] - p0[0]) * (p2[1] - p0[1]) - (pt[1] - p0[1]) * (p2[0] - p0[0])) / det;
  const v = ((p1[0] - p0[0]) * (pt[1] - p0[1]) - (p1[1] - p0[1]) * (pt[0] - p0[0])) / det;
  return h0 + u * (h1 - h0) + v * (h2 - h0);
}

function pointNearPolygon(pt: Point, ring: Point[], margin = 60): boolean {
  if (pointInPolygon(pt, ring)) return true;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i]!;
    const b = ring[(i + 1) % ring.length]!;
    const foot = projectPoint(pt, a, b, true);
    if (distance(pt, foot) <= margin) return true;
  }
  return false;
}

/**
 * CR-06: Exact roof underside elevation (mm above `levelId` floor elevation) at plan point `pt`,
 * or null if no roof on `levelId` covers `pt`.
 */
export function roofElevationAt(p: ArchitectProject, levelId: string, pt: Point, margin = 60): number | null {
  let best: number | null = null;
  for (const r of p.roofs) {
    if (r.levelId !== levelId) continue;
    for (const face of roofFaces(r)) {
      if (!pointNearPolygon(pt, face.points, margin)) continue;
      const h = r.offset + evalRoofFaceHeight(face, pt);
      if (best === null || h < best) best = h;
    }
  }
  return best;
}

/** CR-06: Wall top height above its level elevation at plan point `pt` (raked when attached to roof). */
export function wallTopAt(w: Wall, p: ArchitectProject, pt: Point): number {
  if (!w.attachTopToRoof) return w.height;
  const roofH = roofElevationAt(p, w.levelId, pt, wallThickness(w) + 60);
  if (roofH === null) return w.height;
  return Math.max(100, roofH);
}

/** Exact volume (m³) of a MultiPolygon prism whose bottom is flat `bottomMm` and top varies linearly via `topAt`. */
function rakedPolygonVolumeM3(polys: MultiPolygon, bottomMm: number, topAt: (pt: Point) => number): number {
  let volMm3 = 0;
  for (const poly of polys) {
    const flat: number[] = [];
    const holes: number[] = [];
    const pts: Point[] = [];
    poly.forEach((rawRing, idx) => {
      const ring = rawRing.length > 1 && distance(rawRing[0]!, rawRing[rawRing.length - 1]!) < 0.001
        ? rawRing.slice(0, -1)
        : rawRing;
      if (ring.length < 3) return;
      if (idx > 0) holes.push(flat.length / 2);
      for (const pt of ring) {
        flat.push(pt[0], pt[1]);
        pts.push(pt);
      }
    });
    if (pts.length < 3) continue;
    const tris = Earcut.triangulate(flat, holes.length ? holes : undefined, 2);
    for (let i = 0; i < tris.length; i += 3) {
      const p0 = pts[tris[i]!]!;
      const p1 = pts[tris[i + 1]!]!;
      const p2 = pts[tris[i + 2]!]!;
      const triArea = Math.abs((p1[0] - p0[0]) * (p2[1] - p0[1]) - (p1[1] - p0[1]) * (p2[0] - p0[0])) / 2;
      const h0 = Math.max(0, topAt(p0) - bottomMm);
      const h1 = Math.max(0, topAt(p1) - bottomMm);
      const h2 = Math.max(0, topAt(p2) - bottomMm);
      volMm3 += triArea * ((h0 + h1 + h2) / 3);
    }
  }
  return volMm3 / 1e9;
}

/** CR-06 (Defect #19): Detects roof zones with no supporting walls or columns beneath their footprint. */
export function roofSupportWarnings(p: ArchitectProject): Array<{ roofId: string; roofName: string; message: string }> {
  const warnings: Array<{ roofId: string; roofName: string; message: string }> = [];
  for (const r of p.roofs) {
    const margin = Math.max(300, r.eaves + 300);
    const levelWalls = p.walls.filter((w) => w.levelId === r.levelId);
    const hasWall = levelWalls.some((w) => {
      const mid = mul(add(w.a, w.b), 0.5);
      return pointNearPolygon(w.a, r.points, margin) || pointNearPolygon(w.b, r.points, margin) || pointNearPolygon(mid, r.points, margin);
    });
    const hasCol = (p.columns ?? []).some((c) => c.levelId === r.levelId && pointNearPolygon(c.center, r.points, margin));
    if (!hasWall && !hasCol) {
      warnings.push({
        roofId: r.id,
        roofName: r.name,
        message: `Roof "${r.name}" has no supporting walls or columns beneath it — verify bearing structure.`,
      });
    }
  }
  return warnings;
}

/** CR-10: Stair riser/going geometry and 2D footprint for plan drawing and upper-slab void cutouts. */
export function stairMetrics(stair: Stair) {
  const riserCount = stair.riserCount ?? Math.max(2, Math.round(stair.riseMm / 180));
  const treadCount = Math.max(1, riserCount - 1);
  const riserHeightMm = Math.round((stair.riseMm / riserCount) * 10) / 10;
  const goingMm = Math.round((stair.goingMm ?? Math.max(240, stair.length / treadCount)) * 10) / 10;
  const slopeDeg = Math.round((Math.atan2(riserHeightMm, goingMm) * 180) / Math.PI * 10) / 10;
  return { riserCount, treadCount, riserHeightMm, goingMm, slopeDeg };
}

export function stairFootprint(stair: Pick<Stair, "origin" | "angleDeg" | "length" | "width" | "layout">): Point[] {
  const degrees = (stair.angleDeg ?? 0) % 360;
  const ang = (degrees * Math.PI) / 180;
  // Keep right-angle edges coincident with the floor, even for negative rotations.
  const dx = Math.abs(degrees % 180) === 90 ? 0 : Math.cos(ang);
  const dy = degrees % 180 === 0 ? 0 : Math.sin(ang);
  const nx = -dy, ny = dx;
  const o = stair.origin;
  const w = stair.layout === "U" ? stair.width * 2 + 120 : stair.width;
  const l = stair.layout === "U" ? stair.length / 2 + stair.width : stair.length;
  return [
    [o[0], o[1]],
    [o[0] + dx * l, o[1] + dy * l],
    [o[0] + dx * l + nx * w, o[1] + dy * l + ny * w],
    [o[0] + nx * w, o[1] + ny * w],
  ];
}

/** True when a stair represents a fire-isolated or scissor fire escape stair core (NCC D1/D2). */
export function isFireIsolatedStair(stair: Pick<Stair, "stairKind">): boolean {
  return stair.stairKind === "fire-isolated" || stair.stairKind === "scissor-fire";
}

/**
 * Clear interior shaft & landing layout for a U-stair (and fire-isolated stair cores).
 * Fire-isolated stairs inset all treads/landings inside the enclosure wall thickness so
 * stairs never poke through concrete shaft walls, and reserve a full-width clear entry
 * floor landing where the fire door opens with full storey headroom (>= 2.1 m).
 */
export function fireStairDoorConfig(
  stair: Pick<Stair, "origin" | "angleDeg" | "length" | "width" | "layout" | "stairKind" | "enclosureWallThicknessMm" | "doorSide">,
): {
  doorSide: "south" | "north" | "east" | "west";
  doorWidthMm: number;
  doorCenterOffsetMm: number | undefined;
  encT: number;
  entryLandingDepth: number;
  entryAtEast: boolean;
} {
  const [a, b, , d] = stairFootprint(stair);
  const totalLen = distance(a, b);
  const totalWid = distance(a, d);
  const fireIso = isFireIsolatedStair(stair);
  const doorSide = stair.doorSide ?? "south";
  const encT = fireIso
    ? Math.max(80, Math.min(stair.enclosureWallThicknessMm ?? 200, Math.min(totalLen, totalWid) * 0.3))
    : 0;
  const innerLen = Math.max(400, totalLen - 2 * encT);
  const entryLandingDepth = fireIso && stair.layout === "U"
    ? Math.max(900, Math.min(1150, innerLen * 0.3))
    : 0;
  const entryAtEast = fireIso && stair.layout === "U" && doorSide === "east";
  const doorWidthMm = fireIso && stair.layout === "U" && (doorSide === "north" || doorSide === "south")
    ? Math.min(1000, Math.max(850, Math.floor(entryLandingDepth - 60)))
    : 1000;
  const doorCenterOffsetMm =
    fireIso && stair.layout === "U" && (doorSide === "north" || doorSide === "south")
      ? encT + entryLandingDepth / 2
      : undefined;
  return { doorSide, doorWidthMm, doorCenterOffsetMm, encT, entryLandingDepth, entryAtEast };
}

/** The same rotated flight in Design 3D and Model. Display rounding must not move the landing. */
export function stairSteps(stair: Stair, levelElevation: number) {
  const [a, b, c, d] = stairFootprint(stair);
  const { riserCount } = stairMetrics(stair);
  const stepRise = stair.riseMm / Math.max(1, riserCount);
  // Structural concrete/timber waist overlap below each tread so steps form a solid monolithic flight (never floating corner-to-corner blocks).
  const waistMm = Math.min(200, Math.max(140, Math.round(stepRise * 1.15)));
  if (stair.layout === "U" && riserCount >= 4) {
    // True dog-leg / return stair: optional clear entry landing -> Flight 1 up -> full-width mid-landing -> Flight 2 returning up to upper landing.
    const uDir = unit(a, b);
    const vDir = unit(a, d);
    const totalLen = distance(a, b);
    const totalWid = distance(a, d);
    const { encT, entryLandingDepth, entryAtEast } = fireStairDoorConfig(stair);
    // Keep fire-isolated steps & landings 4 mm clear of the inner enclosure wall face so zero faces are coplanar
    // (prevents WebGL wireframe z-fighting bleed-through and Geometry Integrity Check duplicate-face hits).
    const clearInset = encT > 0 ? encT + 4 : 0;
    const uMin = clearInset;
    const uMax = Math.max(uMin + 400, totalLen - clearInset);
    const vMin = clearInset;
    const vMax = Math.max(vMin + 400, totalWid - clearInset);
    const innerLen = uMax - uMin;
    const innerWid = vMax - vMin;
    const flightWid = Math.max(200, Math.min(stair.width, (innerWid - 80) / 2));
    const midLandingDepth = entryLandingDepth > 0
      ? Math.max(700, Math.min(1000, innerLen * 0.25))
      : Math.max(400, Math.min(stair.width, innerLen * 0.42));
    const runStartU = entryAtEast ? uMax - entryLandingDepth : uMin + entryLandingDepth;
    const runEndU = entryAtEast ? uMin + midLandingDepth : uMax - midLandingDepth;
    const uSpan = runEndU - runStartU; // signed: + when entry is west, - when entry is east
    const halfRisers = Math.floor(riserCount / 2);
    const secondRisers = riserCount - halfRisers;
    const pt = (u: number, v: number): Point => [a[0] + uDir[0] * u + vDir[0] * v, a[1] + uDir[1] * u + vDir[1] * v];
    const rectUV = (u0: number, u1: number, v0: number, v1: number): Point[] => {
      const loU = Math.min(u0, u1), hiU = Math.max(u0, u1);
      const loV = Math.min(v0, v1), hiV = Math.max(v0, v1);
      return [pt(loU, loV), pt(hiU, loV), pt(hiU, hiV), pt(loU, hiV)];
    };
    const height = (i: number) => levelElevation + stair.riseMm * (i / riserCount);
    const steps: Array<{ ring: Point[]; bottom: number; top: number }> = [];
    // Clear entry floor landing slab at levelElevation (fire-isolated stair cores) so opening the fire door always steps onto solid floor with full storey headroom.
    if (entryLandingDepth > 0) {
      const entryU0 = entryAtEast ? uMax - entryLandingDepth : uMin;
      const entryU1 = entryAtEast ? uMax : uMin + entryLandingDepth;
      steps.push({
        ring: rectUV(entryU0, entryU1, vMin, vMax),
        bottom: levelElevation - 160,
        top: levelElevation,
      });
    }
    // Flight 1 (u: runStartU -> runEndU, v: vMin -> vMin + flightWid)
    for (let i = 0; i < halfRisers; i++) {
      const u0 = runStartU + (uSpan * i) / halfRisers;
      const u1 = runStartU + (uSpan * (i + 1)) / halfRisers;
      steps.push({
        ring: rectUV(u0, u1, vMin, vMin + flightWid),
        bottom: Math.max(levelElevation, height(i) - waistMm),
        top: height(i + 1),
      });
    }
    // Mid-landing slab at far end (away from entry landing)
    const midTop = height(halfRisers);
    const midThick = Math.min(200, Math.max(150, Math.round(stepRise)));
    const midU0 = entryAtEast ? uMin : uMax - midLandingDepth;
    const midU1 = entryAtEast ? uMin + midLandingDepth : uMax;
    steps.push({
      ring: rectUV(midU0, midU1, vMin, vMax),
      bottom: Math.max(levelElevation, midTop - midThick),
      top: midTop,
    });
    // Flight 2 returning (u: runEndU -> runStartU, v: vMax - flightWid -> vMax)
    // Finishes at levelElevation + riseMm right at the edge of the overhead entry landing -> full headroom above the entry doorway.
    const v2Start = vMax - flightWid;
    for (let j = 0; j < secondRisers; j++) {
      const u0 = runEndU - (uSpan * j) / secondRisers;
      const u1 = runEndU - (uSpan * (j + 1)) / secondRisers;
      steps.push({
        ring: rectUV(u0, u1, v2Start, vMax),
        bottom: Math.max(midTop - midThick, height(halfRisers + j) - waistMm),
        top: height(halfRisers + j + 1),
      });
    }
    return steps;
  }
  const along = (from: Point, to: Point, i: number) =>
    i === riserCount ? to : add(from, mul(sub(to, from), i / riserCount));
  const height = (i: number) => levelElevation + stair.riseMm * (i / riserCount);
  return Array.from({ length: riserCount }, (_, i) => ({
    ring: [along(a, b, i), along(a, b, i + 1), along(d, c, i + 1), along(d, c, i)],
    bottom: Math.max(levelElevation, height(i) - waistMm),
    top: height(i + 1),
  }));
}

/** Rotated 4-corner outer (or inset clear) footprint of an elevator shaft in mm: [SW, SE, NE, NW]. */
export function elevatorFootprint(
  elevator: Pick<Elevator, "center" | "shaftWidthMm" | "shaftDepthMm" | "angleDeg">,
  insetMm = 0,
): Point[] {
  const degrees = (elevator.angleDeg ?? 0) % 360;
  const ang = (degrees * Math.PI) / 180;
  const dx = Math.abs(degrees % 180) === 90 ? 0 : Math.cos(ang);
  const dy = degrees % 180 === 0 ? 0 : Math.sin(ang);
  const nx = -dy, ny = dx;
  const hw = Math.max(100, elevator.shaftWidthMm / 2 - insetMm);
  const hd = Math.max(100, elevator.shaftDepthMm / 2 - insetMm);
  const [cx, cy] = elevator.center;
  const pt = (u: number, v: number): Point => [cx + dx * u + nx * v, cy + dy * u + ny * v];
  return [pt(-hw, -hd), pt(hw, -hd), pt(hw, hd), pt(-hw, hd)];
}

/** Ordered levels served by an elevator shaft (base level through toLevelId, or top storey if omitted). */
export function elevatorServedLevels(p: ArchitectProject, elevator: Elevator) {
  const sorted = [...p.levels].sort((a, b) => a.elevation - b.elevation);
  const start = sorted.find((l) => l.id === elevator.levelId);
  if (!start) return [];
  const end = elevator.toLevelId ? sorted.find((l) => l.id === elevator.toLevelId) : sorted[sorted.length - 1];
  const maxElev = end && end.elevation >= start.elevation ? end.elevation : start.elevation;
  return sorted.filter((l) => l.elevation >= start.elevation - 1 && l.elevation <= maxElev + 1);
}

/** Vertical pit-to-overrun elevations (mm) for an elevator shaft. */
export function elevatorVerticalExtent(p: ArchitectProject, elevator: Elevator) {
  const servedLevels = elevatorServedLevels(p, elevator);
  const first = servedLevels[0] ?? p.levels[0]!;
  const last = servedLevels[servedLevels.length - 1] ?? first;
  const pitDepthMm = elevator.pitDepthMm ?? 1500;
  const overrunMm = elevator.overrunMm ?? 3800;
  const baseElevMm = first.elevation;
  const topElevMm = last.elevation;
  return {
    servedLevels,
    baseElevMm,
    topElevMm,
    pitBottomMm: baseElevMm - pitDepthMm,
    shaftRoofMm: topElevMm + last.height,
    overrunTopMm: topElevMm + last.height + overrunMm,
  };
}

/**
 * Door centre segment & side index on a rectangular shaft footprint [SW, SE, NE, NW].
 * Optional `doorCenterOffsetMm` places the door centre along the shaft's +u axis (SW->SE) for south/north walls
 * or +v axis (SW->NW) for west/east walls; defaults to the wall midpoint when omitted.
 */
export function shaftDoorOpening(
  outerFootprint: readonly Point[],
  doorSide: "south" | "north" | "east" | "west",
  doorWidthMm: number,
  doorCenterOffsetMm?: number,
  wallThicknessMm = 200,
): { edgeIndex: number; a: Point; b: Point; mid: Point; tangent: Point; outward: Point } {
  const edgeIndex = doorSide === "south" ? 0 : doorSide === "east" ? 1 : doorSide === "north" ? 2 : 3;
  const p0 = outerFootprint[edgeIndex]!;
  const p1 = outerFootprint[(edgeIndex + 1) % 4]!;
  const edgeLen = Math.max(1, distance(p0, p1));
  const otherLen = Math.max(1, distance(outerFootprint[(edgeIndex + 1) % 4]!, outerFootprint[(edgeIndex + 2) % 4]!));
  const t = Math.max(80, Math.min(wallThicknessMm, Math.min(edgeLen, otherLen) * 0.3));
  const tangent = unit(p0, p1);
  // Footprint is CCW [SW, SE, NE, NW], so outward normal is right-hand [tangent[1], -tangent[0]].
  const outward: Point = [tangent[1], -tangent[0]];
  const w = Math.min(doorWidthMm, Math.max(400, edgeLen - 2 * t - 100));
  const rawCenter = doorCenterOffsetMm ?? edgeLen / 2;
  const minCenter = t + w / 2 + 20;
  const maxCenter = Math.max(minCenter, edgeLen - t - w / 2 - 20);
  const axisCenter = Math.max(minCenter, Math.min(maxCenter, rawCenter));
  // Edge 0 (south: SW->SE) and Edge 1 (east: SE->NE) increase along +u/+v; Edge 2 (north: NE->NW) and Edge 3 (west: NW->SW) decrease.
  const alongP0 = edgeIndex === 0 || edgeIndex === 1 ? axisCenter : edgeLen - axisCenter;
  const mid = add(p0, mul(tangent, alongP0));
  return {
    edgeIndex,
    a: add(mid, mul(tangent, -w / 2)),
    b: add(mid, mul(tangent, w / 2)),
    mid,
    tangent,
    outward,
  };
}

/**
 * Builds solid concrete perimeter wall prism rings around a rectangular shaft [SW, SE, NE, NW],
 * leaving a clean doorway opening on `doorSide` (or closed ring when doorSide is omitted).
 */
export function shaftWallRings(
  outerFootprint: readonly Point[],
  wallThicknessMm: number,
  doorSide?: "south" | "north" | "east" | "west",
  doorWidthMm = 1100,
  doorCenterOffsetMm?: number,
): Point[][] {
  const [sw, se, ne, nw] = outerFootprint as [Point, Point, Point, Point];
  const uDir = unit(sw, se);
  const vDir = unit(sw, nw);
  const wTotal = distance(sw, se);
  const dTotal = distance(sw, nw);
  const t = Math.max(80, Math.min(wallThicknessMm, Math.min(wTotal, dTotal) * 0.3));
  const pt = (u: number, v: number): Point => [sw[0] + uDir[0] * u + vDir[0] * v, sw[1] + uDir[1] * u + vDir[1] * v];
  const rect = (u0: number, v0: number, u1: number, v1: number): Point[] => [pt(u0, v0), pt(u1, v0), pt(u1, v1), pt(u0, v1)];
  const out: Point[][] = [];
  const addSplitX = (v0: number, v1: number, hasDoor: boolean) => {
    if (!hasDoor) { out.push(rect(0, v0, wTotal, v1)); return; }
    const dw = Math.min(doorWidthMm, Math.max(400, wTotal - 2 * t - 100));
    const minC = t + dw / 2 + 20;
    const maxC = Math.max(minC, wTotal - t - dw / 2 - 20);
    const center = Math.max(minC, Math.min(maxC, doorCenterOffsetMm ?? wTotal / 2));
    const d0 = center - dw / 2;
    const d1 = center + dw / 2;
    if (d0 > 10) out.push(rect(0, v0, d0, v1));
    if (wTotal - d1 > 10) out.push(rect(d1, v0, wTotal, v1));
  };
  const addSplitY = (u0: number, u1: number, hasDoor: boolean) => {
    if (!hasDoor) { out.push(rect(u0, t, u1, dTotal - t)); return; }
    const dw = Math.min(doorWidthMm, Math.max(400, dTotal - 2 * t - 100));
    const minC = t + dw / 2 + 20;
    const maxC = Math.max(minC, dTotal - t - dw / 2 - 20);
    const center = Math.max(minC, Math.min(maxC, doorCenterOffsetMm ?? dTotal / 2));
    const d0 = center - dw / 2;
    const d1 = center + dw / 2;
    if (d0 > t + 10) out.push(rect(u0, t, u1, d0));
    if (dTotal - t - d1 > 10) out.push(rect(u0, d1, u1, dTotal - t));
  };
  addSplitX(0, t, doorSide === "south");
  addSplitX(dTotal - t, dTotal, doorSide === "north");
  addSplitY(wTotal - t, wTotal, doorSide === "east");
  addSplitY(0, t, doorSide === "west");
  return out;
}

/** #170: True when a slab carries genuine per-vertex sloped elevations (> 1 mm rise across its footprint). */
export function slabHasSlope(slab: Slab): boolean {
  const elevs = slab.vertexElevationsMm;
  if (!elevs || elevs.length !== slab.points.length || elevs.length < 3) return false;
  let lo = Infinity;
  let hi = -Infinity;
  for (const z of elevs) {
    if (z < lo) lo = z;
    if (z > hi) hi = z;
  }
  return hi - lo > 1;
}

/**
 * #170: Returns a world-elevation (mm) evaluator for a slab's top surface.
 * Matches boundary vertices exactly (0 mm seam gap between adjacent sloped ramps) and falls back
 * to a least-squares fitted plane z = a·x + b·y + c for interior or void-cut points.
 */
export function slabTopElevationAt(slab: Slab, levelElevationMm: number): (pt: Point) => number {
  const elevs = slab.vertexElevationsMm;
  if (!elevs || elevs.length !== slab.points.length || elevs.length < 3) {
    const flat = levelElevationMm + slab.offset;
    return () => flat;
  }
  const n = slab.points.length;
  let mx = 0, my = 0, mz = 0;
  for (let i = 0; i < n; i++) {
    mx += slab.points[i]![0];
    my += slab.points[i]![1];
    mz += elevs[i]!;
  }
  mx /= n;
  my /= n;
  mz /= n;
  // Normal equations for centred least-squares plane dz = a*dx + b*dy
  let sxx = 0, sxy = 0, syy = 0, sxz = 0, syz = 0;
  for (let i = 0; i < n; i++) {
    const dx = slab.points[i]![0] - mx;
    const dy = slab.points[i]![1] - my;
    const dz = elevs[i]! - mz;
    sxx += dx * dx;
    sxy += dx * dy;
    syy += dy * dy;
    sxz += dx * dz;
    syz += dy * dz;
  }
  const det = sxx * syy - sxy * sxy;
  const a = Math.abs(det) > 1e-6 ? (syy * sxz - sxy * syz) / det : 0;
  const b = Math.abs(det) > 1e-6 ? (sxx * syz - sxy * sxz) / det : 0;

  return (pt: Point) => {
    for (let i = 0; i < n; i++) {
      const p = slab.points[i]!;
      if (Math.hypot(pt[0] - p[0], pt[1] - p[1]) <= 1.5) {
        return levelElevationMm + elevs[i]!;
      }
    }
    return levelElevationMm + mz + a * (pt[0] - mx) + b * (pt[1] - my);
  };
}

/** #170: Computes true 3D sloped surface area (m²), projected plan area (m²), and prism volume (m³) for a slab. */
export function slabSurfaceMetrics(
  slab: Slab,
  p: ArchitectProject,
): { areaM2: number; projectedAreaM2: number; volumeM3: number } {
  const netPolys = slabPolygonsWithVoids(slab, p);
  const projectedAreaM2 = polygonArea(netPolys) / 1e6;
  const volumeM3 = (projectedAreaM2 * slab.thickness) / 1000;
  if (!slabHasSlope(slab)) {
    return { areaM2: projectedAreaM2, projectedAreaM2, volumeM3 };
  }
  const topAt = slabTopElevationAt(slab, 0);
  let slopedAreaMm2 = 0;
  for (const poly of netPolys) {
    const flat: number[] = [];
    const holes: number[] = [];
    const pts: Array<[number, number, number]> = [];
    poly.forEach((rawRing, idx) => {
      const ring =
        rawRing.length > 1 && distance(rawRing[0]!, rawRing[rawRing.length - 1]!) < 0.001
          ? rawRing.slice(0, -1)
          : rawRing;
      if (ring.length < 3) return;
      if (idx > 0) holes.push(flat.length / 2);
      for (const pt of ring) {
        flat.push(pt[0], pt[1]);
        pts.push([pt[0], pt[1], topAt(pt)]);
      }
    });
    if (pts.length < 3) continue;
    const tris = Earcut.triangulate(flat, holes.length ? holes : undefined, 2);
    for (let i = 0; i + 2 < tris.length; i += 3) {
      const p0 = pts[tris[i]!]!;
      const p1 = pts[tris[i + 1]!]!;
      const p2 = pts[tris[i + 2]!]!;
      const ux = p1[0] - p0[0], uy = p1[1] - p0[1], uz = p1[2] - p0[2];
      const vx = p2[0] - p0[0], vy = p2[1] - p0[1], vz = p2[2] - p0[2];
      slopedAreaMm2 += Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
    }
  }
  const areaM2 = slopedAreaMm2 > 0 ? slopedAreaMm2 / 1e6 : projectedAreaM2;
  return { areaM2, projectedAreaM2, volumeM3 };
}

/** The actual opening rings are also the per-level 3D cache dependency for stairs and elevator shafts on another level. */
export function stairOpeningsByLevel(p: ArchitectProject) {
  const openings = new Map<string, Point[][]>();
  const levels = [...p.levels].sort((a, b) => a.elevation - b.elevation);
  const byId = new Map(levels.map(level => [level.id, level]));
  for (const st of p.stairs ?? []) {
    if (st.cutUpperSlab === false) continue;
    const source = byId.get(st.levelId);
    if (!source) continue;
    const target = st.toLevelId ? byId.get(st.toLevelId) : levels.find(level => level.elevation > source.elevation);
    if (!target || target.elevation <= source.elevation) continue;
    const rings = openings.get(target.id) ?? [];
    rings.push(stairFootprint(st));
    openings.set(target.id, rings);
  }
  for (const el of p.elevators ?? []) {
    if (el.cutSlabs === false) continue;
    const served = elevatorServedLevels(p, el);
    const t = el.wallThicknessMm ?? 200;
    const inner = elevatorFootprint(el, t);
    const outer = elevatorFootprint(el, 0);
    for (let i = 0; i < served.length; i++) {
      const lv = served[i]!;
      const rings = openings.get(lv.id) ?? [];
      // Cut full shaft footprint on upper levels, and clear pit opening on the base level.
      rings.push(i === 0 ? inner : outer);
      openings.set(lv.id, rings);
    }
  }
  return openings;
}

/** CR-10: Returns slab polygon(s) with upper-floor stairwell voids cut out automatically. */
export function slabPolygonsWithVoids(slab: Slab, p: ArchitectProject, openings = stairOpeningsByLevel(p)): MultiPolygon {
  const base: MultiPolygon = [[close(slab.points)]];
  const rings = openings.get(slab.levelId);
  if (!rings?.length) return base;
  return difference(base, union(...rings.map(ring => [[close(ring)]])));
}

/** CR-11: Computes timber deck m² and lineal metres (lm) from authored board width and gap. */
export function timberDeckTakeoff(slab: Slab, areaM2: number): {
  isDeck: boolean;
  boardWidthMm: number;
  boardThicknessMm: number;
  gapMm: number;
  linealMetres: number;
} {
  const isDeck = slab.slabType === "timber-deck" || /deck/i.test(slab.material) || /deck/i.test(slab.name);
  const boardWidthMm = slab.deckBoardWidthMm ?? 140;
  const boardThicknessMm = slab.deckBoardThicknessMm ?? 19;
  const gapMm = slab.deckBoardGapMm ?? 5;
  const pitchM = (boardWidthMm + gapMm) / 1000;
  const linealMetres = isDeck && pitchM > 0 ? Math.round((areaM2 / pitchM) * 100) / 100 : 0;
  return { isDeck, boardWidthMm, boardThicknessMm, gapMm, linealMetres };
}
/**
 * Junction overlap belongs to the wall that sorts first, so the order must come from the plan itself.
 * Generated ids are fresh on every load and must never decide which wall owns a corner. Walls order
 * by their end points (each wall's lower end first), then thickness and height; walls that are
 * identical on all of these keep their authored order (the sort is stable).
 */
function wallPlanKey(w: ArchitectProject["walls"][number]): number[] {
  const [a, b] = w.a[0] < w.b[0] || (w.a[0] === w.b[0] && w.a[1] <= w.b[1]) ? [w.a, w.b] : [w.b, w.a];
  return [a[0], a[1], b[0], b[1], wallThickness(w), w.height];
}
function compareWallsByPlan(x: ArchitectProject["walls"][number], y: ArchitectProject["walls"][number]): number {
  const kx = wallPlanKey(x),
    ky = wallPlanKey(y);
  for (let i = 0; i < kx.length; i++) if (kx[i] !== ky[i]) return kx[i] - ky[i];
  return 0;
}
const WALL_SOLIDS_LEVEL_CACHE_MAX = 400;
const wallSolidsLevelCache = new Map<string, WallSolid[]>();

function levelWallSolidsCacheKey(
  level: ArchitectProject["levels"][number],
  walls: readonly Wall[],
  openingsByWall: ReadonlyMap<string, readonly ArchitectProject["openings"][number][]>,
  levelRoofs: readonly Roof[],
): string {
  const parts: string[] = [level.id, String(level.elevation)];
  for (const w of walls) {
    parts.push(
      `W:${w.id}:${w.a[0]},${w.a[1]},${w.b[0]},${w.b[1]}:${w.height}:${w.bulgeMm ?? 0}:${w.attachTopToRoof ? 1 : 0}:${w.layers
        .map((l) => `${l.id},${l.name},${l.kind},${l.hatch},${l.thickness}`)
        .join("|")}`,
    );
    const ops = openingsByWall.get(w.id);
    if (ops?.length) {
      for (const o of ops) {
        parts.push(`O:${o.id}:${o.sill},${o.height},${o.offset},${o.width},${o.kind}`);
      }
    }
  }
  if (levelRoofs.length && walls.some((w) => w.attachTopToRoof)) {
    for (const r of levelRoofs) {
      parts.push(
        `R:${r.id}:${r.offset}:${r.eaves}:${r.points.map((pt) => `${pt[0]},${pt[1]}`).join(";")}:${r.edges
          .map((e) => `${e.pitch},${e.gable ? 1 : 0}`)
          .join(";")}`,
      );
    }
  }
  return parts.join("~");
}

export function wallSolids(p: ArchitectProject): WallSolid[] {
  const solids: WallSolid[] = [];
  const wallsByLevel = new Map<string, Wall[]>();
  for (const w of p.walls) {
    const list = wallsByLevel.get(w.levelId);
    if (list) list.push(w);
    else wallsByLevel.set(w.levelId, [w]);
  }
  const openingsByWall = new Map<string, ArchitectProject["openings"][number][]>();
  for (const o of p.openings) {
    const list = openingsByWall.get(o.wallId);
    if (list) list.push(o);
    else openingsByWall.set(o.wallId, [o]);
  }
  const roofsByLevel = new Map<string, Roof[]>();
  for (const r of p.roofs) {
    const list = roofsByLevel.get(r.levelId);
    if (list) list.push(r);
    else roofsByLevel.set(r.levelId, [r]);
  }
  for (const level of p.levels) {
    const walls = (wallsByLevel.get(level.id) ?? []).slice().sort(compareWallsByPlan);
    if (!walls.length) continue;
    const levelRoofs = roofsByLevel.get(level.id) ?? [];
    const cacheKey = levelWallSolidsCacheKey(level, walls, openingsByWall, levelRoofs);
    const cached = wallSolidsLevelCache.get(cacheKey);
    if (cached) {
      // Touch entry to keep LRU fresh
      wallSolidsLevelCache.delete(cacheKey);
      wallSolidsLevelCache.set(cacheKey, cached);
      for (const item of cached) solids.push(item);
      continue;
    }
    const levelSolids: WallSolid[] = [];
    // CR-06: Collect raked walls (attachTopToRoof) separately for their top-most segment above openings
    const rakedWalls = new Map<string, { minRoof: number; maxRoof: number; topAtWorld: (pt: Point) => number }>();
    for (const w of walls) {
      if (!w.attachTopToRoof) continue;
      const samples = [0, 0.25, 0.5, 0.75, 1].map((t) => {
        const pt: Point = [w.a[0] + (w.b[0] - w.a[0]) * t, w.a[1] + (w.b[1] - w.a[1]) * t];
        return roofElevationAt(p, level.id, pt, wallThickness(w) + 60);
      }).filter((v): v is number => v !== null);
      if (samples.length) {
        const minRoof = Math.max(100, Math.min(...samples));
        const maxRoof = Math.max(100, Math.max(...samples));
        rakedWalls.set(w.id, {
          minRoof,
          maxRoof,
          topAtWorld: (pt) => level.elevation + wallTopAt(w, p, pt),
        });
      }
    }
    const cuts = [
      0,
      ...walls.map((w) => rakedWalls.get(w.id)?.minRoof ?? w.height),
      ...walls.flatMap((w) => (openingsByWall.get(w.id) ?? []).flatMap((o) => [o.sill, o.sill + o.height])),
    ]
      .filter((v, i, a) => a.indexOf(v) === i)
      .sort((a, b) => a - b);
    for (let i = 0; i < cuts.length - 1; i++) {
      const bottom = cuts[i]!,
        top = cuts[i + 1]!,
        mid = (bottom + top) / 2;
      let occupied: MultiPolygon = [];
      for (const w of walls.filter((w) => (rakedWalls.get(w.id)?.minRoof ?? w.height) >= top - 0.001)) {
        const wOpenings = openingsByWall.get(w.id) ?? [];
        let offset = -wallThickness(w) / 2;
        for (const layer of w.layers) {
          const raw = wallAtHeight(w, p, mid, offset, offset + layer.thickness, walls, wOpenings),
            polygons = difference(raw, occupied);
          occupied = union(occupied, raw);
          offset += layer.thickness;
          if (polygons.length)
            levelSolids.push({
              wallId: w.id,
              layerId: layer.id,
              name: layer.name,
              kind: layer.kind,
              hatch: layer.hatch,
              levelId: level.id,
              polygons,
              bottom: bottom + level.elevation,
              top: top + level.elevation,
              volumeM3: (polygonArea(polygons) * (top - bottom)) / 1e9,
            });
        }
      }
    }
    // Emit exact raked triangular/trapezoidal top prisms from minRoof up to the roof plane(s)
    if (rakedWalls.size > 0) {
      let rakedOccupied: MultiPolygon = [];
      for (const w of walls) {
        const rake = rakedWalls.get(w.id);
        if (!rake || rake.maxRoof <= rake.minRoof + 0.5) continue;
        const bottomWorld = rake.minRoof + level.elevation;
        let offset = -wallThickness(w) / 2;
        for (const layer of w.layers) {
          const raw = wallOutline(w, p, offset, offset + layer.thickness, walls);
          const polygons = difference(raw, rakedOccupied);
          rakedOccupied = union(rakedOccupied, raw);
          offset += layer.thickness;
          if (polygons.length) {
            const vol = rakedPolygonVolumeM3(polygons, bottomWorld, rake.topAtWorld);
            if (vol > 1e-9) {
              levelSolids.push({
                wallId: w.id,
                layerId: layer.id,
                name: layer.name,
                kind: layer.kind,
                hatch: layer.hatch,
                levelId: level.id,
                polygons,
                bottom: bottomWorld,
                top: rake.maxRoof + level.elevation,
                topAt: rake.topAtWorld,
                volumeM3: vol,
              });
            }
          }
        }
      }
    }
    if (wallSolidsLevelCache.size >= WALL_SOLIDS_LEVEL_CACHE_MAX) {
      const oldestKey = wallSolidsLevelCache.keys().next().value;
      if (oldestKey !== undefined) wallSolidsLevelCache.delete(oldestKey);
    }
    wallSolidsLevelCache.set(cacheKey, levelSolids);
    for (const item of levelSolids) solids.push(item);
  }
  return solids;
}
function pointInRoomWithHoles(pt: Point, ring: Point[], holes: Point[][]): boolean {
  return pointInPolygon(pt, ring) && !holes.some((h) => pointInPolygon(pt, h));
}

function safeInteriorPoint(ring: Point[], holes: Point[][]): Point {
  if (!ring.length) return [0, 0];
  const centroid: Point = [
    ring.reduce((s, p) => s + p[0], 0) / ring.length,
    ring.reduce((s, p) => s + p[1], 0) / ring.length,
  ];
  if (pointInRoomWithHoles(centroid, ring, holes)) return centroid;
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const [x, y] of ring) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  const allLoops = [ring, ...holes];
  const edgeDistSq = (pt: Point) => {
    let best = Infinity;
    for (const loop of allLoops) {
      for (let i = 0; i < loop.length; i++) {
        const a = loop[i]!;
        const b = loop[(i + 1) % loop.length]!;
        const vx = b[0] - a[0], vy = b[1] - a[1];
        const l2 = vx * vx + vy * vy;
        const t = l2 > 1e-9 ? Math.max(0, Math.min(1, ((pt[0] - a[0]) * vx + (pt[1] - a[1]) * vy) / l2)) : 0;
        const dx = pt[0] - (a[0] + t * vx);
        const dy = pt[1] - (a[1] + t * vy);
        const d2 = dx * dx + dy * dy;
        if (d2 < best) best = d2;
      }
    }
    return best;
  };
  let bestPt = centroid;
  let bestClearance = -1;
  const steps = 10;
  for (let gx = 1; gx < steps; gx++) {
    for (let gy = 1; gy < steps; gy++) {
      const cand: Point = [
        minX + ((maxX - minX) * gx) / steps,
        minY + ((maxY - minY) * gy) / steps,
      ];
      if (!pointInRoomWithHoles(cand, ring, holes)) continue;
      const d2 = edgeDistSq(cand);
      if (d2 > bestClearance) {
        bestClearance = d2;
        bestPt = cand;
      }
    }
  }
  return bestPt;
}

export function rooms(p: ArchitectProject, levelId: string) {
  const joined = union(
      ...p.walls.filter((w) => w.levelId === levelId).map((w) => wallOutline(w, p)),
    ),
    levelHeight = (p.levels.find((l) => l.id === levelId) ?? p.levels[0]!).height,
    outerComponents = joined.map((poly, polyIdx) => {
      const outer = poly[0]!.slice(0, -1);
      return { polyIdx, outer, areaMm2: area(outer) };
    }),
    result: Array<{
      id: string;
      name: string;
      point: Point;
      ring: Point[];
      holes: Point[][];
      areaM2: number;
      perimeterM: number;
      height: number;
    }> = [];

  for (let polyIdx = 0; polyIdx < joined.length; polyIdx++) {
    const poly = joined[polyIdx]!;
    for (const closed of poly.slice(1)) {
      const ring = closed.slice(0, -1);
      const ringArea = area(ring);
      if (ringArea <= 1) continue;

      // #211: Find every wall-component island strictly enclosed inside this room ring
      // (excluding nested islands that sit inside another island already inside this room).
      const contained = outerComponents.filter(
        (c) =>
          c.polyIdx !== polyIdx &&
          c.outer.length >= 3 &&
          c.areaMm2 < ringArea &&
          pointInPolygon(c.outer[0]!, ring),
      );
      const holes = contained
        .filter(
          (cand) =>
            !contained.some(
              (other) =>
                other.polyIdx !== cand.polyIdx &&
                other.areaMm2 > cand.areaMm2 &&
                pointInPolygon(cand.outer[0]!, other.outer),
            ),
        )
        .map((c) => c.outer);

      const tagsInside = p.roomTags.filter(
        (t) => t.levelId === levelId && pointInRoomWithHoles(t.point, ring, holes),
      );

      // Deduplicate tags sharing virtually the same point so Voronoi bisectors remain well-defined.
      const distinctTags: typeof tagsInside = [];
      for (const t of tagsInside) {
        if (!distinctTags.some((prev) => distance(prev.point, t.point) < 10)) {
          distinctTags.push(t);
        }
      }

      const hasAlterationLifecycle = p.walls.some(
        (w) => w.levelId === levelId && w.lifecycle !== undefined,
      );
      const isPlanTraceModel = /\[design-source:\s*plan-trace\]/i.test(p.notes ?? "");
      const shouldPartitionOpenPlan =
        !hasAlterationLifecycle &&
        (distinctTags.length >= 3 || (isPlanTraceModel && distinctTags.length >= 2));

      if (!shouldPartitionOpenPlan) {
        const tag = distinctTags[0];
        const netAreaMm2 = Math.max(0, ringArea - holes.reduce((s, h) => s + area(h), 0));
        const totalPerimMm = perimeter(ring) + holes.reduce((s, h) => s + perimeter(h), 0);
        result.push({
          id:
            tag?.id ??
            "room-" +
              ring
                .map((pt) => pt.map((v) => Math.round(v)).join(","))
                .sort()
                .join(";"),
          name: tag?.name ?? "ROOM " + (result.length + 1),
          point: tag?.point ?? safeInteriorPoint(ring, holes),
          ring,
          holes,
          areaM2: netAreaMm2 / 1e6,
          perimeterM: totalPerimMm / 1000,
          height: levelHeight,
        });
        continue;
      }

      // #214: Open-plan multi-zone enclosure (e.g. Kitchen / Dining / Living / Entry / Corridor):
      // partition the exact room polygon (minus any islands) into disjoint Voronoi zones, one per tag,
      // conserving total enclosed net floor area identically with zero double-counting.
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (const [x, y] of ring) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
      const pad = 100;
      const roomMp: MultiPolygon =
        holes.length > 0
          ? difference([[close(ring)]], holes.map((h) => [close(h)]))
          : [[close(ring)]];

      for (const tag of distinctTags) {
        let cell: Point[] = [
          [minX - pad, minY - pad],
          [maxX + pad, minY - pad],
          [maxX + pad, maxY + pad],
          [minX - pad, maxY + pad],
        ];
        for (const other of distinctTags) {
          if (other === tag) continue;
          const mid: Point = [
            (tag.point[0] + other.point[0]) / 2,
            (tag.point[1] + other.point[1]) / 2,
          ];
          const dx = other.point[0] - tag.point[0];
          const dy = other.point[1] - tag.point[1];
          cell = clipHalfPlane(cell, (pt) => (pt[0] - mid[0]) * dx + (pt[1] - mid[1]) * dy);
          if (cell.length < 3) break;
        }
        const zoneMp = cell.length >= 3 ? polygonIntersection(roomMp, [[close(cell)]]) : [];
        const zoneAreaMm2 = polygonArea(zoneMp);
        if (zoneAreaMm2 <= 1) continue;

        let primaryPoly = zoneMp[0]!;
        let bestPolyArea = -1;
        for (const zp of zoneMp) {
          const zRing = zp[0]!.slice(0, -1);
          const zHoles = zp.slice(1).map((h) => h.slice(0, -1));
          if (pointInRoomWithHoles(tag.point, zRing, zHoles)) {
            primaryPoly = zp;
            break;
          }
          const a = area(zRing);
          if (a > bestPolyArea) {
            bestPolyArea = a;
            primaryPoly = zp;
          }
        }
        const zoneRing = primaryPoly[0]!.slice(0, -1);
        const zoneHoles = primaryPoly.slice(1).map((h) => h.slice(0, -1));
        const zonePerimMm = zoneMp.reduce(
          (s, zp) =>
            s +
            perimeter(zp[0]!.slice(0, -1)) +
            zp.slice(1).reduce((hs, h) => hs + perimeter(h.slice(0, -1)), 0),
          0,
        );
        result.push({
          id: tag.id,
          name: tag.name,
          point: tag.point,
          ring: zoneRing,
          holes: zoneHoles,
          areaM2: zoneAreaMm2 / 1e6,
          perimeterM: zonePerimMm / 1000,
          height: levelHeight,
        });
      }
    }
  }
  return result;
}
export type RoofFace = { points: Point[]; heights: number[]; edge: number };
function clipHalfPlane(poly: Point[], fn: (p: Point) => number) {
  const out: Point[] = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i],
      b = poly[(i + 1) % poly.length],
      va = fn(a),
      vb = fn(b);
    if (va <= 0.001) out.push(a);
    if (va < 0 !== vb < 0) {
      const t = va / (va - vb);
      out.push(add(a, mul(sub(b, a), t)));
    }
  }
  return out.filter((pt, i) => distance(pt, out[(i + out.length - 1) % out.length]) > 0.001);
}
export function roofFaces(r: Roof): RoofFace[] {
  const orientation = Math.sign(
      r.points.reduce((s, a, i) => s + cross(a, r.points[(i + 1) % r.points.length]), 0),
    ),
    normals = r.points.map((a, i) => {
      const d = unit(a, r.points[(i + 1) % r.points.length]);
      return mul([-d[1], d[0]], orientation);
    }),
    foot = r.points.map((a, i) => {
      const prev = (i + r.points.length - 1) % r.points.length;
      return (
        intersection(
          add(r.points[prev], mul(normals[prev], -r.eaves)),
          add(a, mul(normals[prev], -r.eaves)),
          add(a, mul(normals[i], -r.eaves)),
          add(r.points[(i + 1) % r.points.length], mul(normals[i], -r.eaves)),
          false,
        ) ?? a
      );
    }),
    planes = r.edges
      .map((e, i) => {
        const k = Math.tan((e.pitch * Math.PI) / 180);
        return {
          edge: i,
          gable: e.gable,
          fn: (p: Point) =>
            ((p[0] - r.points[i][0]) * normals[i][0] + (p[1] - r.points[i][1]) * normals[i][1]) * k,
        };
      })
      .filter((p) => !p.gable),
    result: RoofFace[] = [];
  for (const pl of planes) {
    let poly = foot;
    for (const other of planes)
      if (other !== pl) {
        const same = [
          [0, 0],
          [1000, 0],
          [0, 1000],
        ].every((pt) => Math.abs(pl.fn(pt as Point) - other.fn(pt as Point)) < 1e-8);
        if (same) {
          if (pl.edge > other.edge) {
            poly = [];
            break;
          }
        } else poly = clipHalfPlane(poly, (p) => pl.fn(p) - other.fn(p));
      }
    if (poly.length >= 3 && area(poly) > 1)
      result.push({ points: poly, heights: poly.map(pl.fn), edge: pl.edge });
  }
  return result;
}
/**
 * T-05: a roof's area has two bases and the quantity must say which one it is. The sloped surface follows the
 * authored pitch of every face and is what covering is ordered by; the projected (plan) area is the same faces
 * flattened to the horizontal and is what a plan or a footprint measures. They differ by 1/cos(pitch) on a single plane.
 */
export type RoofSurface = {
  slopedAreaM2: number;
  projectedAreaM2: number;
  minPitchDeg: number | null;
  maxPitchDeg: number | null;
  faceCount: number;
};
export function roofSurface(roof: Roof): RoofSurface {
  let slopedAreaM2 = 0,
    projectedAreaM2 = 0,
    minPitchDeg: number | null = null,
    maxPitchDeg: number | null = null,
    faceCount = 0;
  for (const face of roofFaces(roof)) {
    faceCount += 1;
    projectedAreaM2 += area(face.points) / 1e6;
    const pitch = roof.edges[face.edge]?.pitch ?? null;
    if (pitch !== null) {
      minPitchDeg = minPitchDeg === null ? pitch : Math.min(minPitchDeg, pitch);
      maxPitchDeg = maxPitchDeg === null ? pitch : Math.max(maxPitchDeg, pitch);
    }
    for (let i = 1; i < face.points.length - 1; i++) {
      const a = [
          face.points[i][0] - face.points[0][0],
          face.points[i][1] - face.points[0][1],
          face.heights[i] - face.heights[0],
        ],
        b = [
          face.points[i + 1][0] - face.points[0][0],
          face.points[i + 1][1] - face.points[0][1],
          face.heights[i + 1] - face.heights[0],
        ];
      slopedAreaM2 +=
        Math.hypot(
          a[1] * b[2] - a[2] * b[1],
          a[2] * b[0] - a[0] * b[2],
          a[0] * b[1] - a[1] * b[0],
        ) / 2e6;
    }
  }
  return { slopedAreaM2, projectedAreaM2, minPitchDeg, maxPitchDeg, faceCount };
}
export function designQuantities(p: ArchitectProject) {
  const solids = wallSolids(p),
    rows = p.walls.flatMap((w) =>
      w.layers
        .filter((l) => l.kind !== "void")
        .map((l) => {
          const pieces = solids.filter((s) => s.wallId === w.id && s.layerId === l.id),
            envelope = pieces.reduce((s, v) => s + v.volumeM3, 0),
            areaM2 = envelope / (l.thickness / 1000),
            materialVolumeM3 = l.kind === "solid" ? envelope : null,
            weightKg =
              materialVolumeM3 !== null && l.densityKgM3 !== null
                ? materialVolumeM3 * l.densityKgM3
                : null;
          return {
            id: `${w.id}/${l.id}`,
            wallId: w.id,
            layerId: l.id,
            name: `${w.name} / ${l.name}`,
            areaM2,
            materialVolumeM3,
            weightKg,
            allowancePercent: l.wastePercent,
            orderAreaM2: areaM2 * (1 + l.wastePercent / 100),
            cost: l.rateM2 === null ? null : areaM2 * (1 + l.wastePercent / 100) * l.rateM2,
            supplierReference: l.supplierReference,
            rateRevision: l.rateRevision,
          };
        }),
    );
  for (const slab of p.slabs) {
    const { areaM2, volumeM3 } = slabSurfaceMetrics(slab, p);
    const deck = timberDeckTakeoff(slab, areaM2);
    rows.push({
      id: slab.id,
      wallId: slab.id,
      layerId: "slab",
      name: deck.isDeck
        ? `${slab.name} / ${slab.material || "Timber deck"} (${deck.boardWidthMm}×${deck.boardThicknessMm} mm · ${deck.linealMetres.toFixed(1)} lm)`
        : slab.name + " / " + slab.material,
      areaM2,
      materialVolumeM3: volumeM3,
      weightKg: null,
      allowancePercent: 0,
      orderAreaM2: areaM2,
      cost: null,
      supplierReference: deck.isDeck ? `${deck.linealMetres.toFixed(1)} lm @ ${deck.boardWidthMm}×${deck.boardThicknessMm}` : "",
      rateRevision: "",
    });
  }
  for (const roof of p.roofs) {
    const areaM2 = roofSurface(roof).slopedAreaM2;
    rows.push({
      id: roof.id,
      wallId: roof.id,
      layerId: "roof",
      name: roof.name + " / covering build-up unspecified",
      areaM2,
      materialVolumeM3: null,
      weightKg: null,
      allowancePercent: 0,
      orderAreaM2: areaM2,
      cost: null,
      supplierReference: "",
      rateRevision: "",
    });
  }
  for (const roof of p.roofs)
    for (const kind of ["fascia", "gutter"] as const) {
      const parts = roofTrims(roof).filter((t) => t.kind === kind);
      if (!parts.length) continue;
      const areaM2 = parts.reduce((s, t) => s + t.areaM2, 0),
        volume = parts.reduce((s, t) => s + t.volumeM3, 0);
      rows.push({
        id: roof.id + "/" + kind,
        wallId: roof.id,
        layerId: kind,
        name: roof.name + " / " + kind + " authored profile",
        areaM2,
        materialVolumeM3: volume,
        weightKg: null,
        allowancePercent: 0,
        orderAreaM2: areaM2,
        cost: null,
        supplierReference: "",
        rateRevision: "",
      });
    }
  return {
    rows,
    knownVolumeM3: rows.reduce((s, r) => s + (r.materialVolumeM3 ?? 0), 0),
    unknownVolume: rows.filter((r) => r.materialVolumeM3 === null).length,
    knownWeightKg: rows.reduce((s, r) => s + (r.weightKg ?? 0), 0),
    unknownWeight: rows.filter((r) => r.weightKg === null).length,
    knownCost: rows.reduce((s, r) => s + (r.cost ?? 0), 0),
    unpriced: rows.filter((r) => r.cost === null).length,
  };
}
export type RoofTrim = {
  kind: "fascia" | "gutter";
  faces: [number, number, number][][];
  areaM2: number;
  volumeM3: number;
};
// Profiles are authored nominal dimensions, not inferred supplier specifications.
export function roofTrims(r: Roof): RoofTrim[] {
  const out: RoofTrim[] = [],
    seen = new Set<string>(),
    orientation = Math.sign(
      r.points.reduce((s, a, i) => s + cross(a, r.points[(i + 1) % r.points.length]), 0),
    );
  for (const f of roofFaces(r))
    for (let i = 0; i < f.points.length; i++) {
      const j = (i + 1) % f.points.length,
        a = f.points[i],
        b = f.points[j];
      if (distance(a, b) < 0.01) continue;
      let edge = -1,
        normal: Point = [0, 0];
      for (let k = 0; k < r.points.length; k++) {
        const u = unit(r.points[k], r.points[(k + 1) % r.points.length]),
          n = mul([-u[1], u[0]], orientation),
          d = (p: Point) => (p[0] - r.points[k][0]) * n[0] + (p[1] - r.points[k][1]) * n[1];
        if (Math.abs(d(a) + r.eaves) < 0.01 && Math.abs(d(b) + r.eaves) < 0.01) {
          edge = k;
          normal = mul(n, -1);
          break;
        }
      }
      if (edge < 0) continue;
      const key = [a, b]
        .map((p) => p.map((n) => n.toFixed(3)).join(","))
        .sort()
        .join("/");
      if (seen.has(key)) continue;
      seen.add(key);
      const ha = f.heights[i],
        hb = f.heights[j],
        length = distance(a, b),
        prism = (
          lo: number,
          hi: number,
          bottom: number,
          top: number,
          kind: "fascia" | "gutter",
        ) => {
          const corner = (
              p: Point,
              h: number,
              off: number,
              y: number,
            ): [number, number, number] => {
              let shifted = add(p, mul(normal, off));
              for (let k = 0; k < r.points.length; k++) {
                if (k === edge) continue;
                const c = r.points[k],
                  d = r.points[(k + 1) % r.points.length],
                  u = unit(c, d),
                  n = mul([u[1], -u[0]], orientation),
                  signed = (p[0] - c[0]) * n[0] + (p[1] - c[1]) * n[1];
                if (Math.abs(signed - r.eaves) < 0.01) {
                  const hit = intersection(
                    add(a, mul(normal, off)),
                    add(b, mul(normal, off)),
                    add(c, mul(n, r.eaves + off)),
                    add(d, mul(n, r.eaves + off)),
                    false,
                  );
                  if (hit && distance(hit, p) < Math.max(r.gutterWidth, r.fasciaThickness) * 8)
                    shifted = hit;
                }
              }
              return [shifted[0], h + y, shifted[1]];
            },
            v = [
              corner(a, ha, lo, bottom),
              corner(a, ha, hi, bottom),
              corner(a, ha, hi, top),
              corner(a, ha, lo, top),
              corner(b, hb, lo, bottom),
              corner(b, hb, hi, bottom),
              corner(b, hb, hi, top),
              corner(b, hb, lo, top),
            ],
            faces = [
              [0, 3, 2, 1],
              [4, 5, 6, 7],
              [0, 1, 5, 4],
              [3, 7, 6, 2],
              [0, 4, 7, 3],
              [1, 2, 6, 5],
            ].map((indices) => indices.map((i) => v[i]));
          let volume = 0;
          for (const face of faces)
            for (let i = 1; i < face.length - 1; i++) {
              const a = face[0],
                b = face[i],
                c = face[i + 1];
              volume +=
                (a[0] * (b[1] * c[2] - b[2] * c[1]) +
                  a[1] * (b[2] * c[0] - b[0] * c[2]) +
                  a[2] * (b[0] * c[1] - b[1] * c[0])) /
                6;
            }
          const volumeM3 = Math.abs(volume) / 1e9;
          out.push({
            kind,
            faces,
            areaM2: volumeM3 / ((kind === "fascia" ? r.fasciaThickness : r.gutterThickness) / 1000),
            volumeM3,
          });
        };
      if (r.fasciaHeight > 0)
        prism(-r.fasciaThickness / 2, r.fasciaThickness / 2, -r.fasciaHeight, 0, "fascia");
      if (r.gutterEnabled && !r.edges[edge].gable) {
        const off = r.fasciaThickness / 2,
          t = r.gutterThickness,
          w = r.gutterWidth,
          d = r.gutterDepth;
        prism(off, off + w, -d, -d + t, "gutter");
        prism(off, off + t, -d + t, 0, "gutter");
        prism(off + w - t, off + w, -d + t, 0, "gutter");
      }
    }
  return out;
}
