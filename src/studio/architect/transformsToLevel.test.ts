import { test } from "node:test";
import assert from "node:assert/strict";
import { demonstration, validateProject, type ArchitectProject } from "./model.ts";
import { checkCopyPlan, copySelection, describeCopy } from "./transforms.ts";

/**
 * C-08: copy the selection to another level (a copy plan of kind "level"): one copy of each selected object on the level chosen, optionally shifted, with new ids, the next free names and tags and new layer ids, the
 * doors and windows of a copied wall with it, and nothing merged into what the level already holds. The originals stay on their level.
 */
function twoLevelDesign(over: { height?: number } = {}): { p: ArchitectProject; ground: string; first: string } {
  const p = demonstration("job-c08-level"), ground = p.levels[0].id;
  p.lines.push({ id: "c08-line", revision: 1, levelId: ground, a: [1000, 1000], b: [3000, 1000] });
  p.circles.push({ id: "c08-circle", revision: 1, levelId: ground, center: [2000, 4000], radius: 500 });
  p.arcs.push({ id: "c08-arc", revision: 1, levelId: ground, center: [7000, 4000], radius: 800, startAngle: 0, endAngle: Math.PI / 2, clockwise: false });
  p.levels.push({ id: "c08-first", name: "First floor", elevation: 2700, height: over.height ?? p.levels[0].height });
  return { p: validateProject(p), ground, first: "c08-first" };
}
const everyId = (q: ArchitectProject) => [...q.walls, ...q.openings, ...q.slabs, ...q.roofs, ...q.lines, ...q.circles, ...q.arcs, ...q.roomTags, ...q.grids, ...q.dimensions, ...(q.freeDimensions ?? [])].map((e) => e.id);

test("a copy to another level puts a copy of each selected object on that level with new ids and the next free names and tags, the doors and windows come with their wall, and the originals stay on their level", () => {
  const { p, ground, first } = twoLevelDesign();
  const ids = [p.walls[0].id, p.walls[1].id, p.slabs[0].id, "c08-line", "c08-circle", "c08-arc", p.roomTags[0].id];
  const before = structuredClone(p);
  const result = copySelection(p, ids, { kind: "level", toLevelId: first, dx: 0, dy: 0 });
  assert.equal(result.refusal, null);
  assert.deepEqual(p, before, "the design given is not changed");
  const q = validateProject(result.draft);
  assert.deepEqual(q.walls.slice(0, p.walls.length), p.walls, "every original wall is untouched, on its own level");
  const wallCopies = q.walls.slice(p.walls.length);
  assert.equal(wallCopies.length, 2);
  assert.ok(wallCopies.every((w) => w.levelId === first), "the wall copies are on First floor");
  assert.deepEqual(wallCopies.map((w) => [w.a, w.b]), [p.walls[0], p.walls[1]].map((w) => [w.a, w.b]), "straight above: the same places");
  assert.equal(new Set(everyId(q)).size, everyId(q).length, "no id is repeated in the design");
  assert.ok(wallCopies.every((w) => !p.walls.some((o) => o.id === w.id)), "the copies have ids of their own");
  assert.equal(new Set(q.walls.map((w) => w.name)).size, q.walls.length, "every wall has its own name");
  assert.equal(new Set(q.openings.map((o) => o.tag.toLowerCase())).size, q.openings.length, "every door and window has its own tag");
  const hostedBefore = p.openings.filter((o) => [p.walls[0].id, p.walls[1].id].includes(o.wallId)).length;
  const openingCopies = q.openings.slice(p.openings.length);
  assert.equal(openingCopies.length, hostedBefore, "each opening of a copied wall is copied");
  assert.ok(openingCopies.every((o) => wallCopies.some((w) => w.id === o.wallId)), "and stands in the copy of its wall");
  const layerIds = q.walls.flatMap((w) => w.layers.map((l) => l.id));
  assert.equal(new Set(layerIds).size, layerIds.length, "no wall layer id is shared between a wall and its copy");
  const slab = q.slabs.at(-1)!, line = q.lines.at(-1)!, circle = q.circles.at(-1)!, arc = q.arcs.at(-1)!, tag = q.roomTags.at(-1)!;
  assert.deepEqual([slab.levelId, line.levelId, circle.levelId, arc.levelId, tag.levelId], Array(5).fill(first));
  assert.deepEqual(q.slabs[0], p.slabs[0]);
  assert.equal(q.slabs[0].levelId, ground);
  assert.deepEqual(slab.points, p.slabs[0].points, "same places");
  assert.equal(result.created.length, ids.length, "one new object for each selected object");
  assert.ok(result.created.every((id) => everyId(q).includes(id)));
});

test("copying a whole floor's walls makes the rooms on the new level, and the preview says how many", () => {
  const { p, first } = twoLevelDesign();
  const result = copySelection(p, [...p.walls.map((w) => w.id), ...p.slabs.map((s) => s.id)], { kind: "level", toLevelId: first, dx: 0, dy: 0 });
  assert.equal(result.refusal, null);
  assert.ok(result.notes.some((n) => /The closed rooms on First floor change: 0 before, [1-9]\d* after\./.test(n)), result.notes.join(" | "));
  const q = validateProject(result.draft);
  assert.equal(q.walls.filter((w) => w.levelId === first).length, p.walls.length, "every wall has a copy on First floor");
  assert.equal(q.openings.length, p.openings.length * 2, "and every door and window");
});

test("the copy can be shifted on the new level, and a step of 0, 0 is straight above", () => {
  const { p, first } = twoLevelDesign();
  const shifted = validateProject(copySelection(p, ["c08-line", "c08-circle"], { kind: "level", toLevelId: first, dx: 500, dy: -250 }).draft);
  assert.deepEqual([shifted.lines.at(-1)!.a, shifted.lines.at(-1)!.b], [[1500, 750], [3500, 750]]);
  assert.deepEqual(shifted.circles.at(-1)!.center, [2500, 3750]);
  const above = validateProject(copySelection(p, ["c08-line"], { kind: "level", toLevelId: first, dx: 0, dy: 0 }).draft);
  assert.deepEqual([above.lines.at(-1)!.a, above.lines.at(-1)!.b], [[1000, 1000], [3000, 1000]]);
});

test("a copy to a level that is not the design's, or to the level the objects are on with no shift, is refused in words, and the plan's own numbers are checked", () => {
  const { p, ground, first } = twoLevelDesign();
  assert.match(copySelection(p, ["c08-line"], { kind: "level", toLevelId: "no-such-level", dx: 0, dy: 0 }).refusal ?? "", /Choose a level of the design/);
  assert.match(copySelection(p, ["c08-line"], { kind: "level", toLevelId: ground, dx: 0, dy: 0 }).refusal ?? "", /on top of the original/);
  assert.equal(copySelection(p, ["c08-line"], { kind: "level", toLevelId: ground, dx: 500, dy: 0 }).refusal, null, "a shift on the same level is a copy");
  assert.ok(checkCopyPlan({ kind: "level", toLevelId: first, dx: Number.NaN, dy: 0 }), "a step that is not a number");
  assert.ok(checkCopyPlan({ kind: "level", toLevelId: first, dx: 2_000_000, dy: 0 }), "a step beyond the limit");
  assert.equal(checkCopyPlan({ kind: "level", toLevelId: first, dx: 0, dy: 0 }), null, "a step of 0, 0 is fine here: the level makes it a different place");
});

test("grid lines belong to no level, so a copy to another level leaves them out and says so; a selection of nothing but grid lines is refused", () => {
  const { p, first } = twoLevelDesign();
  assert.ok(p.grids.length > 0, "the demonstration has grid lines");
  const result = copySelection(p, [p.grids[0].id, "c08-line"], { kind: "level", toLevelId: first, dx: 0, dy: 0 });
  assert.equal(result.refusal, null);
  assert.equal(validateProject(result.draft).grids.length, p.grids.length, "no grid line was copied");
  assert.ok(result.notes.some((n) => /Grid lines belong to the drawing, not to a level, so they were not copied/.test(n)), result.notes.join(" | "));
  const only = copySelection(p, [p.grids[0].id], { kind: "level", toLevelId: first, dx: 0, dy: 0 });
  assert.match(only.refusal ?? "", /Grid lines belong to the drawing/);
});

test("nothing is merged into what the level already holds: a copy that lands exactly on an object there is a separate object, and the preview says how many", () => {
  const { p, first } = twoLevelDesign();
  const ids = [p.walls[0].id, p.slabs[0].id, p.roofs[0].id, "c08-line"];
  const once = copySelection(p, ids, { kind: "level", toLevelId: first, dx: 0, dy: 0 });
  assert.ok(!once.notes.some((n) => /lie exactly on|lies exactly on/.test(n)), "the first copy lands on nothing");
  const q1 = validateProject(once.draft);
  const twice = copySelection(q1, ids, { kind: "level", toLevelId: first, dx: 0, dy: 0 });
  const q2 = validateProject(twice.draft);
  assert.equal(q2.walls.filter((w) => w.levelId === first).length, 2, "a second copy is a second wall, not the first one again");
  assert.equal(q2.slabs.filter((s) => s.levelId === first).length, 2);
  assert.equal(q2.lines.filter((l) => l.levelId === first).length, 2);
  assert.equal(q2.roofs.filter((r) => r.levelId === first).length, 2);
  assert.equal(new Set(everyId(q2)).size, everyId(q2).length);
  assert.equal(new Set(q2.walls.map((w) => w.name)).size, q2.walls.length, "and the names stay unique");
  const note = twice.notes.find((n) => /exactly on/.test(n));
  assert.ok(note, twice.notes.join(" | "));
  assert.match(note!, /1 copied wall, 1 copied slab, 1 copied roof and 1 copied line lie exactly on a wall, a slab, a roof and a line already on First floor\. They are separate objects, not merged/);
  const firstCopyWall = q1.walls.find((w) => w.levelId === first)!;
  assert.deepEqual(q2.walls.find((w) => w.id === firstCopyWall.id), firstCopyWall, "the first copy is untouched by the second");
});

test("a selection with objects on the target level and objects on another is a copy: those that are already there land on top of themselves, and the preview says so", () => {
  const { p, first } = twoLevelDesign();
  const q1 = validateProject(copySelection(p, [p.walls[0].id], { kind: "level", toLevelId: first, dx: 0, dy: 0 }).draft);
  const onFirst = q1.walls.find((w) => w.levelId === first)!;
  const mixed = copySelection(q1, [p.walls[0].id, onFirst.id], { kind: "level", toLevelId: first, dx: 0, dy: 0 });
  assert.equal(mixed.refusal, null, "not every object is on the level, so it is a copy");
  const q2 = validateProject(mixed.draft);
  assert.equal(q2.walls.filter((w) => w.levelId === first).length, 3, "both were copied");
  assert.ok(mixed.notes.some((n) => /lie exactly on/.test(n)), mixed.notes.join(" | "));
});

test("a wall that lies on one already on the level is noticed whichever way round its ends are written", () => {
  const { p, first } = twoLevelDesign();
  const q1 = validateProject(copySelection(p, [p.walls[0].id], { kind: "level", toLevelId: first, dx: 0, dy: 0 }).draft);
  const turned = structuredClone(q1), there = turned.walls.find((w) => w.levelId === first)!;
  [there.a, there.b] = [there.b, there.a];
  const result = copySelection(validateProject(turned), [p.walls[0].id], { kind: "level", toLevelId: first, dx: 0, dy: 0 });
  assert.match(result.notes.find((n) => /exactly on/.test(n)) ?? "", /1 copied wall lies exactly on a wall already on First floor/);
});

test("a free dimension that follows a copied wall follows the copy; one that follows a wall that was not copied becomes fixed points and says so", () => {
  const { p, first } = twoLevelDesign();
  const followed = p.walls[0], other = p.walls[1];
  p.freeDimensions = [
    { id: "fd-copied", revision: 1, levelId: p.levels[0].id, a: followed.a, b: followed.b, offset: 400, aRef: { id: followed.id, end: "a" }, bRef: { id: followed.id, end: "b" } },
    { id: "fd-left", revision: 1, levelId: p.levels[0].id, a: other.a, b: other.b, offset: 400, aRef: { id: other.id, end: "a" } },
  ] as never;
  const result = copySelection(validateProject(p), [followed.id, "fd-copied", "fd-left"], { kind: "level", toLevelId: first, dx: 0, dy: 0 });
  const q = validateProject(result.draft);
  const copyWall = q.walls.at(-1)!, [copiedDim, leftDim] = q.freeDimensions!.slice(-2);
  assert.equal(copiedDim!.levelId, first);
  assert.equal((copiedDim as never as { aRef: { id: string } }).aRef.id, copyWall.id, "the dimension of the copied wall follows the copy, not the original");
  assert.equal((leftDim as never as { aRef?: unknown }).aRef, undefined, "the dimension of a wall that was not copied is fixed points");
  assert.ok(result.notes.some((n) => /copied as fixed points, because the element it follows was not copied/.test(n)), result.notes.join(" | "));
});

test("walls keep their height, and when the new level is a different height the preview says so", () => {
  const same = twoLevelDesign();
  assert.ok(!copySelection(same.p, [same.p.walls[0].id], { kind: "level", toLevelId: same.first, dx: 0, dy: 0 }).notes.some((n) => /keep their height|keeps its height/.test(n)));
  const taller = twoLevelDesign({ height: 3300 });
  const result = copySelection(taller.p, [taller.p.walls[0].id, taller.p.walls[1].id], { kind: "level", toLevelId: taller.first, dx: 0, dy: 0 });
  assert.deepEqual(validateProject(result.draft).walls.slice(-2).map((w) => w.height), [taller.p.walls[0].height, taller.p.walls[1].height], "the copies keep the height of the walls they come from");
  assert.ok(result.notes.some((n) => /2 copied walls keep their height of 2700 mm; First floor is 3300 mm high/.test(n)), result.notes.join(" | "));
});

test("the preview text names the level and the shift, and the copy kinds that were there still copy on the same level", () => {
  const { p, ground, first } = twoLevelDesign();
  const levels = p.levels;
  assert.equal(describeCopy("3 walls", { kind: "level", toLevelId: first, dx: 0, dy: 0 }, levels), "Copy 3 walls to First floor");
  assert.equal(describeCopy("3 walls", { kind: "level", toLevelId: first, dx: 500, dy: -250 }, levels), "Copy 3 walls to First floor, shifted 500, -250 mm");
  assert.equal(describeCopy("3 walls", { kind: "level", toLevelId: "gone", dx: 0, dy: 0 }, levels), "Copy 3 walls to another level");
  const row = copySelection(p, ["c08-line"], { kind: "line", dx: 0, dy: 500, copies: 2 });
  assert.ok(validateProject(row.draft).lines.slice(-2).every((l) => l.levelId === ground), "a row of copies stays on the level");
});
