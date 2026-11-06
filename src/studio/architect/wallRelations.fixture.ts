import { defaultLayers, demonstration, newWall, revise, validateProject, type ArchitectProject, type Point } from "./model.ts";

/**
 * C-11, wall relations: the demonstration building and, 20 metres east of it, four free walls to relate to each other. Ids and names are fixed.
 *   Wall A  (20000, 0) to (24000, 0)       4000 mm, runs east
 *   Wall B  (20500, 2000) to (22000, 2800) 1700 mm (a 15-8-17 triangle), runs east and a little south
 *   Wall C  (26000, 0) to (26000, 3000)    3000 mm, runs south
 *   Wall D  (28000, 500) to (28900, 1700)  1500 mm (a 3-4-5 triangle), runs south-east: (0.6, 0.8)
 * Plan coordinates run to the right (x) and down the page (y), so "south" is +y, and the left of a wall that runs east is north (-y), as offsetWall says.
 */
export const RELATION_WALLS = {
  A: { id: "relation-wall-a", name: "Wall A", a: [20000, 0], b: [24000, 0] },
  B: { id: "relation-wall-b", name: "Wall B", a: [20500, 2000], b: [22000, 2800] },
  C: { id: "relation-wall-c", name: "Wall C", a: [26000, 0], b: [26000, 3000] },
  D: { id: "relation-wall-d", name: "Wall D", a: [28000, 500], b: [28900, 1700] },
} satisfies Record<string, { id: string; name: string; a: Point; b: Point }>;

export function relationDesign(jobId = "wall-relations"): ArchitectProject {
  const p0 = validateProject(demonstration(jobId)), level = p0.levels[0]!.id;
  const q = structuredClone(p0);
  for (const spec of Object.values(RELATION_WALLS)) {
    const w = newWall(q, level, [spec.a[0], spec.a[1]], [spec.b[0], spec.b[1]], defaultLayers());
    w.id = spec.id;
    w.name = spec.name;
    q.walls.push(w);
  }
  return revise(p0, q);
}
