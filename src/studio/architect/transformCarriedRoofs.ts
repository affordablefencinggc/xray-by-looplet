import { distance, pointInPolygon, projectPoint, wallThickness, type ArchitectProject, type Point } from "./model.ts";
import { hiddenIds, layerIdOf, layersOf, lockedIds } from "./drawingLayers.ts";

/**
 * A roof goes with the walls it stands over. The plan does not draw a roof, so a rectangle on the plan cannot take one, and a window round a building took the walls and left the roof where it was (found by
 * C-08 on a richer design). The selection is not changed; the transform stage (transforms.ts, move, rotate, scale and copy) asks this module which roofs the selected walls carry:
 *  - a wall stands under a roof when its midpoint is inside the roof's outline or within the wall's own thickness of it, and it is on the roof's level (a roof drawn on the wall centrelines, a little inside them
 *    or a little outside all count);
 *  - a roof is carried when the selection holds EVERY wall that stands under it and at least one: so a roof over two buildings goes only when both are selected, and moving one leaves the roof for the other;
 *  - a roof with no wall under it is carried by nothing: it is chosen from the list;
 *  - a roof the person selected by id goes anyway and is not carried twice;
 *  - a roof on a hidden layer or on a locked layer is not carried, and is returned in `stays` so that a note can say why it stays where it is.
 * It reads the design and changes nothing.
 */
type Wall = ArchitectProject["walls"][number];

const distanceToOutline = (pt: Point, ring: readonly Point[]): number => {
  let best = Infinity;
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length]!;
    if (distance(a, b) < 1e-9) return;
    best = Math.min(best, distance(pt, projectPoint(pt, a, b)));
  });
  return best;
};

/** Does this wall stand under a roof with this outline? Its midpoint is inside the outline, or within the wall's own thickness (and a millimetre) of it. */
const standsUnder = (wall: Wall, ring: readonly Point[]): boolean => {
  const mid: Point = [(wall.a[0] + wall.b[0]) / 2, (wall.a[1] + wall.b[1]) / 2];
  return pointInPolygon(mid, ring as Point[]) || distanceToOutline(mid, ring) <= wallThickness(wall) + 1;
};

/** The ids of the walls that stand under a roof, in the design's order; none when the roof is not in the design or has fewer than three corners. */
export function wallsUnderRoof(p: ArchitectProject, roofId: string): string[] {
  const roof = p.roofs.find((r) => r.id === roofId);
  if (!roof || roof.points.length < 3) return [];
  return p.walls.filter((w) => w.levelId === roof.levelId && standsUnder(w, roof.points)).map((w) => w.id);
}

export type CarriedRoofs = {
  /** The roofs that go with the selected walls, in the design's order. */
  carried: string[];
  /** The roofs that would go but are on a hidden or a locked layer, so they stay: each with why and the name of the layer. */
  stays: { id: string; why: "hidden" | "locked"; layer: string }[];
};

/** The roofs the going objects carry. `moving` is the set of ids that go (the walls among them decide; a roof already in it is left out). */
export function carriedRoofs(p: ArchitectProject, moving: ReadonlySet<string>): CarriedRoofs {
  const hidden = hiddenIds(p), locked = lockedIds(p), carried: string[] = [], stays: CarriedRoofs["stays"] = [];
  const layerName = (id: string) => layersOf(p).find((l) => l.id === layerIdOf(p, id))?.name ?? "";
  for (const roof of p.roofs) {
    if (moving.has(roof.id)) continue;
    const under = wallsUnderRoof(p, roof.id);
    if (!under.length || !under.every((id) => moving.has(id))) continue;
    if (hidden.has(roof.id)) stays.push({ id: roof.id, why: "hidden", layer: layerName(roof.id) });
    else if (locked.has(roof.id)) stays.push({ id: roof.id, why: "locked", layer: layerName(roof.id) });
    else carried.push(roof.id);
  }
  return { carried, stays };
}
