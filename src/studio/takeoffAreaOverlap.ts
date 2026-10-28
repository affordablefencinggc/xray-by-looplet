import clipping from "polygon-clipping";

/**
 * T-08: the exact overlap of two takeoff areas.
 *
 * An area is its outline with every deduction (hole) cut out. The overlap is the area of what the two regions share, as a fraction of the
 * smaller region, measured by clipping the regions rather than by sampling them. The result is exact up to floating point, it does not depend
 * on which area is passed first, and a deduction counts: an area measured inside another area's opening shares nothing with it.
 *
 * Input that cannot be measured (fewer than three corners, a corner that is not a finite number) throws. It is never reported as zero overlap,
 * because "nothing shared" would let a possible duplicate through to the total. The clip itself can throw too, for outlines polygon-clipping cannot resolve
 * (two thin triangles with near-coincident corners do it), and the caller holds both areas when it does.
 */
type Point = { x: number; y: number };
type Pair = [number, number];
/** polygon-clipping's multi-polygon: polygons of rings, the first ring of each is the outline and any others are holes. */
type Region = Pair[][][];

/** An area as the takeoff stores it: its outline and the deductions cut out of it. */
export type OverlapShape = { ring: readonly Point[]; holes?: readonly (readonly Point[])[] };

/** A shape that has been checked and turned into its net region once, so a group of areas is not re-clipped for every pair. */
export type PreparedArea = {
  region: Region;
  area: number;
  box: readonly [number, number, number, number];
  /** Corners in the outline and every deduction: the most edge pairs a clip against another area has to examine. */
  edges: number;
};

function corners(ring: readonly Point[], what: string): Pair[] {
  if (ring.length < 3) throw new Error(`${what} needs at least three corners.`);
  return ring.map((point) => {
    if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) throw new Error(`${what} has a corner that is not a finite number.`);
    return [point.x, point.y];
  });
}

function ringArea(ring: readonly Pair[]): number {
  let twice = 0;
  for (let i = 0; i < ring.length; i += 1) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    twice += a[0] * b[1] - b[0] * a[1];
  }
  return Math.abs(twice) / 2;
}

/** The filled area of a region: each polygon's outline minus its holes. */
export function regionArea(region: Region): number {
  return region.reduce((total, polygon) => total + polygon.reduce((sum, ring, index) => sum + (index === 0 ? ringArea(ring) : -ringArea(ring)), 0), 0);
}

export function prepareArea(shape: OverlapShape): PreparedArea {
  const outline = corners(shape.ring, "An area outline");
  const holes = (shape.holes ?? []).map((hole, index) => [corners(hole, `Deduction ${index + 1}`)]);
  const filled: Region = [[outline]];
  const region = holes.length ? (clipping.difference(filled, ...holes.map((hole) => [hole] as Region)) as Region) : filled;
  const xs = outline.map((p) => p[0]), ys = outline.map((p) => p[1]);
  return { region, area: regionArea(region), box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], edges: outline.length + holes.reduce((count, hole) => count + hole[0].length, 0) };
}

/**
 * Whether two prepared areas have to be clipped against each other to know how much they share: both have a net area and their bounding boxes overlap (a shared edge or corner alone
 * does not). The clip is the expensive step, so a caller that has to bound its work asks this first.
 */
export function needsClip(a: PreparedArea, b: PreparedArea): boolean {
  if (!(Math.min(a.area, b.area) > 0)) return false;
  return !(a.box[2] <= b.box[0] || b.box[2] <= a.box[0] || a.box[3] <= b.box[1] || b.box[3] <= a.box[1]);
}

/** The share of the smaller of two prepared areas that the other covers, from 0 to 1. It throws when the clip does; a caller must not read that as no overlap. */
export function coverShare(a: PreparedArea, b: PreparedArea): number {
  if (!needsClip(a, b)) return 0;
  const shared = regionArea(clipping.intersection(a.region, b.region) as Region);
  return Math.min(1, shared / Math.min(a.area, b.area));
}
