import type { ArchitectProject, Point, Wall } from "./model.ts";

/**
 * Q-04: a check of the authored model for problems that the loader accepts but that make a model wrong or misleading:
 * two walls drawn on top of each other (a hidden duplicate surface), walls that overlap along the same line, and rooms whose
 * walls do not close around the room tag. Every finding names the elements in words and says why it matters. This is a
 * check of authored walls and room tags, not of solid geometry: the app holds no B-rep, so manifold and missing-face
 * checks on imported solids are not made here and nothing here claims them.
 */
export type ModelIssue = { code: "duplicate-wall" | "overlapping-walls" | "open-room"; elements: string[]; message: string };

const TOL = 1; // mm
const lengthOf = (w: Wall) => Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
const near = (p: Point, q: Point) => Math.hypot(p[0] - q[0], p[1] - q[1]) <= TOL;

/** Distance from p to the infinite line through a and b, and the parameter of p along a to b. */
function along(a: Point, b: Point, p: Point) {
  const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
  const t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len;
  const off = Math.abs((p[0] - a[0]) * dy - (p[1] - a[1]) * dx) / len;
  return { t, off, len };
}

const name = (w: Wall) => `"${w.name}"`;

export function checkModel(project: ArchitectProject): ModelIssue[] {
  const issues: ModelIssue[] = [];
  const levelName = new Map(project.levels.map(l => [l.id, l.name]));
  const walls = project.walls;
  for (let i = 0; i < walls.length; i++) {
    for (let j = i + 1; j < walls.length; j++) {
      const a = walls[i], b = walls[j];
      if (a.levelId !== b.levelId) continue;
      // Demolished and new walls may share a line: that is a replacement, not a duplicate.
      const sa = a.lifecycle?.status, sb = b.lifecycle?.status;
      if ((sa === "demolished" && sb === "new") || (sa === "new" && sb === "demolished")) continue;
      const where = `on level ${levelName.get(a.levelId) ?? a.levelId}`;
      if ((near(a.a, b.a) && near(a.b, b.b)) || (near(a.a, b.b) && near(a.b, b.a))) {
        issues.push({ code: "duplicate-wall", elements: [a.id, b.id], message: `Walls ${name(a)} and ${name(b)} ${where} are drawn between the same two points. One sits exactly on the other, so the model has a hidden duplicate surface and its wall area and cost count twice. Delete one.` });
        continue;
      }
      const p = along(a.a, a.b, b.a), q = along(a.a, a.b, b.b);
      if (p.off > TOL || q.off > TOL) continue; // not on the same line
      const lo = Math.max(0, Math.min(p.t, q.t)), hi = Math.min(p.len, Math.max(p.t, q.t));
      if (hi - lo > TOL) issues.push({ code: "overlapping-walls", elements: [a.id, b.id], message: `Walls ${name(a)} and ${name(b)} ${where} run along the same line and overlap for ${Math.round(hi - lo)} mm. Where they overlap there are two surfaces in the same place and the length is counted twice. Shorten one so they only meet at their ends.` });
    }
  }
  // A room is closed only if a wall can be reached from its tag in every direction. This is a necessary test, not a proof of a closed loop.
  const dirs: Array<[string, number, number]> = [["east", 1, 0], ["west", -1, 0], ["north", 0, 1], ["south", 0, -1]];
  for (const tag of project.roomTags) {
    const levelWalls = walls.filter(w => w.levelId === tag.levelId && w.lifecycle?.status !== "demolished" && lengthOf(w) >= 1);
    const level = levelName.get(tag.levelId) ?? tag.levelId;
    if (!levelWalls.length) {
      issues.push({ code: "open-room", elements: [tag.id], message: `Room "${tag.name}" on level ${level} has no walls on its level, so it is not enclosed. Draw the walls around it or remove the room tag.` });
      continue;
    }
    const open: string[] = [];
    for (const [label, dx, dy] of dirs) {
      const hit = levelWalls.some(w => {
        // Ray from the tag point along (dx, dy) against the segment a-b.
        const ex = w.b[0] - w.a[0], ey = w.b[1] - w.a[1];
        const denom = dx * ey - dy * ex;
        if (Math.abs(denom) < 1e-9) return false;
        const qx = w.a[0] - tag.point[0], qy = w.a[1] - tag.point[1];
        const t = (qx * ey - qy * ex) / denom, u = (qx * dy - qy * dx) / denom;
        return t > 0 && u >= -1e-6 && u <= 1 + 1e-6;
      });
      if (!hit) open.push(label);
    }
    if (open.length) issues.push({ code: "open-room", elements: [tag.id], message: `Room "${tag.name}" on level ${level} has no wall to its ${open.join(" or ")}, so it is not enclosed and its area cannot be trusted. Close the walls around the room tag.` });
  }
  return issues;
}
