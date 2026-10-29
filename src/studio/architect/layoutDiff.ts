/**
 * X-07: what an AI layout proposal changes on a level, as an overlay of kept, removed and added elements.
 *
 * A layout proposal replaces the level with new records (new ids), so elements are matched by where they are: a wall is kept when the
 * proposal has a wall on the same level with the same two end points (either way round) to within 1 mm; an opening is kept when its host
 * wall is kept and it has the same kind, width, height, sill and position along the wall to within 1 mm. Everything else is removed (drawn
 * from the current design, red and dashed) or added (drawn from the proposal, green). Kept elements are drawn as the proposal has them.
 */
import type { ArchitectProject, Point } from "./model.ts";
import { primitives, type Primitive } from "./drawing.ts";

const TOLERANCE_MM = 1;
const COLORS = { added: "#0f7a3d", addedFill: "#d6efdd", removed: "#b42318" } as const;
const MARK_WIDTH_MM = 70;
export type Tally = { kept: number; removed: number; added: number };
export type LayoutChanges = { walls: Tally; openings: Tally; items: Primitive[]; summary: string };

const near = (a: Point, b: Point) => Math.abs(a[0] - b[0]) <= TOLERANCE_MM && Math.abs(a[1] - b[1]) <= TOLERANCE_MM;
type Wall = ArchitectProject["walls"][number];
type Opening = ArchitectProject["openings"][number];
const sameWall = (x: Wall, y: Wall) => (near(x.a, y.a) && near(x.b, y.b)) || (near(x.a, y.b) && near(x.b, y.a));
/** Position of an opening's centre measured from the wall's first end point, so a reversed wall still matches. */
const centre = (o: Opening, w: Wall): Point => {
  const len = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]) || 1, t = o.offset / len;
  return [w.a[0] + (w.b[0] - w.a[0]) * t, w.a[1] + (w.b[1] - w.a[1]) * t];
};

export function layoutChanges(current: ArchitectProject, proposed: ArchitectProject, levelId: string): LayoutChanges {
  const before = current.walls.filter((w) => w.levelId === levelId), after = proposed.walls.filter((w) => w.levelId === levelId);
  const wallPair = new Map<string, string>(); // proposed wall id -> current wall id
  const used = new Set<string>();
  for (const w of after) {
    const match = before.find((c) => !used.has(c.id) && sameWall(c, w));
    if (match) { wallPair.set(w.id, match.id); used.add(match.id); }
  }
  const removedWalls = before.filter((c) => !used.has(c.id)).map((c) => c.id), addedWalls = after.filter((w) => !wallPair.has(w.id)).map((w) => w.id);

  const onLevel = (p: ArchitectProject, ids: Set<string>) => p.openings.filter((o) => ids.has(o.wallId));
  const beforeOpenings = onLevel(current, new Set(before.map((w) => w.id))), afterOpenings = onLevel(proposed, new Set(after.map((w) => w.id)));
  const usedOpenings = new Set<string>(), keptOpenings = new Set<string>();
  for (const o of afterOpenings) {
    const hostCurrent = wallPair.get(o.wallId);
    if (!hostCurrent) continue;
    const host = after.find((w) => w.id === o.wallId)!, hostBefore = before.find((w) => w.id === hostCurrent)!;
    const match = beforeOpenings.find((c) => !usedOpenings.has(c.id) && c.wallId === hostCurrent && c.kind === o.kind
      && Math.abs(c.width - o.width) <= TOLERANCE_MM && Math.abs(c.height - o.height) <= TOLERANCE_MM && Math.abs(c.sill - o.sill) <= TOLERANCE_MM
      && near(centre(c, hostBefore), centre(o, host)));
    if (match) { usedOpenings.add(match.id); keptOpenings.add(o.id); }
  }
  const removedOpenings = beforeOpenings.filter((c) => !usedOpenings.has(c.id)).map((c) => c.id), addedOpenings = afterOpenings.filter((o) => !keptOpenings.has(o.id)).map((o) => o.id);

  const added = new Set([...addedWalls, ...addedOpenings]), removed = new Set([...removedWalls, ...removedOpenings]);
  const items: Primitive[] = primitives(proposed, levelId).map((item) => !item.id || !added.has(item.id) ? item
    : { ...item, ...(item.kind === "text" ? { fill: COLORS.added } : { stroke: COLORS.added, width: Math.max(item.width ?? 10, MARK_WIDTH_MM), ...(item.fill && item.fill !== "none" ? { fill: COLORS.addedFill } : {}) }) });
  for (const item of primitives(current, levelId)) if (item.id && removed.has(item.id) && item.kind !== "text")
    items.push({ ...item, stroke: COLORS.removed, fill: "none", dash: true, width: Math.max(item.width ?? 10, MARK_WIDTH_MM) });

  const walls = { kept: wallPair.size, removed: removedWalls.length, added: addedWalls.length };
  const openings = { kept: keptOpenings.size, removed: removedOpenings.length, added: addedOpenings.length };
  const n = (count: number, one: string) => `${count} ${one}${count === 1 ? "" : "s"}`;
  const parts = [
    walls.kept && `${n(walls.kept, "wall")} kept`, walls.removed && `${n(walls.removed, "wall")} removed`,
    openings.kept && `${n(openings.kept, "opening")} kept`, openings.removed && `${n(openings.removed, "opening")} removed`,
    openings.added && `${n(openings.added, "opening")} added`,
  ].filter((x): x is string => !!x);
  const changed = walls.removed + walls.added + openings.removed + openings.added > 0;
  const summary = !changed ? "No change to walls or openings on this level."
    : `${[...parts, walls.added ? `${n(walls.added, "wall")} added` : "no walls added"].join(", ")}.`;
  return { walls, openings, items, summary };
}
