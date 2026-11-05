import test from "node:test";
import assert from "node:assert/strict";
import { revise, type ArchitectProject, type Point } from "./model.ts";
import { copySelection, transformSelection, type Transform } from "./transforms.ts";
import { selectInRect, rectOf } from "./selection.ts";
import { RICH, richDesign } from "./richDesign.fixture.ts";

/**
 * C-08 on a richer design: the demonstration building with three layers (one hidden, one locked, each with an object far from the building), curves, a block inserted twice, notes, a free dimension attached to two wall ends, an
 * issued drawing set and a saved alteration draft (richDesign.fixture.ts). A window round the building selects what a person would; a move, a turn and a scale of it must keep every id, move each stored corner exactly where the
 * arithmetic says (written out here from the corners the design stores, not read from the transform's own helpers), leave what is hosted by a wall (doors, windows, hosted dimensions) with their records, and not touch the issue, the
 * saved alteration draft, the layer table or the objects on the hidden and the locked layer. A copy keeps the originals as they were and adds new objects.
 */
const r6 = (n: number) => Math.round(n * 1e6) / 1e6;
const ABOUT: Point = [4500, 3000];
const near = (a: readonly number[], b: readonly number[], tol = 1e-6) => a.length === b.length && a.every((x, i) => Math.abs(x - b[i]!) <= tol);
/** Where a point goes: the stated arithmetic of each transform, with y pointing down the plan (a positive angle turns from the +x axis toward +y). */
const goes = (t: Transform) => (pt: Point): Point => {
  if (t.kind === "move") return [pt[0] + t.dx, pt[1] + t.dy];
  if (t.kind === "scale") return [t.about[0] + (pt[0] - t.about[0]) * t.factor, t.about[1] + (pt[1] - t.about[1]) * t.factor];
  const c = Math.cos((t.degrees * Math.PI) / 180), s = Math.sin((t.degrees * Math.PI) / 180), dx = pt[0] - t.about[0], dy = pt[1] - t.about[1];
  return [t.about[0] + dx * c - dy * s, t.about[1] + dx * s + dy * c];
};
/** What a window round the building takes on the plan (a roof is not window-selectable, so the roof is added by its id, as the Design objects list would). */
const win = (p: ArchitectProject) => [...selectInRect(p, p.levels[0].id, rectOf([-1500, -3000], [10500, 8500]), "window"), ...p.roofs.map((r) => r.id)];
const everyId = (p: ArchitectProject) => [p.walls, p.openings, p.slabs, p.roofs, p.lines, p.circles, p.arcs, p.polylines ?? [], p.splines ?? [], p.blockInstances ?? [], p.blockDefinitions ?? [], p.grids, p.roomTags, p.dimensions, p.freeDimensions ?? [], p.placedNotes ?? []].flat().map((e) => e.id);
const byId = <T extends { id: string }>(list: readonly T[] | undefined, id: string) => (list ?? []).find((e) => e.id === id)!;
const json = (v: unknown) => JSON.stringify(v);

test("the richer design is what the proof says it is: a window takes the building and the curves, notes, blocks and free dimension; the hidden and the locked polylines are far away and left out", () => {
  const p = richDesign();
  const picked = new Set(win(p));
  for (const id of [...p.walls.map((w) => w.id), RICH.open, RICH.closed, RICH.spline, RICH.instanceA, RICH.instanceB, RICH.noteA, RICH.noteB, RICH.freeDimension]) assert.ok(picked.has(id), `the window takes ${id}`);
  assert.equal(picked.has(RICH.hiddenPolyline), false, "a hidden object is not boxed");
  assert.equal(picked.has(RICH.lockedPolyline), false, "the locked polyline is outside the window");
  assert.equal(p.issues?.length, 1);
  assert.equal(p.alterationDrafts?.length, 1);
  assert.deepEqual(p.drawingLayers!.map((l) => [l.name, l.visible, l.locked]), [["General", true, false], ["Annotation", true, false], ["Existing", false, false], ["Frozen", true, true]]);
});

for (const [name, t] of [["move", { kind: "move", dx: 1000, dy: 500 }], ["rotate", { kind: "rotate", about: ABOUT, degrees: 90 }], ["scale", { kind: "scale", about: ABOUT, factor: 2 }]] as [string, Transform][]) {
  test(`${name}: every id is kept, every stored corner is where the arithmetic puts it, what a wall hosts keeps its record, and the issue, the saved draft, the layers and the hidden and locked objects are untouched`, () => {
    const p = richDesign(), before = json(p), at = goes(t), picked = win(p);
    const result = transformSelection(p, picked, t);
    assert.equal(result.refusal, null);
    const next = revise(p, result.draft);
    assert.equal(json(p), before, "the design that was transformed is not changed (Undo has it as it was)");
    assert.deepEqual(everyId(next), everyId(p), "every id, in the same order");
    for (const w of p.walls) {
      const moved = byId(next.walls, w.id);
      assert.ok(near(moved.a, at(w.a)) && near(moved.b, at(w.b)), `${w.name}: ${json(moved.a)} ${json(moved.b)}`);
      assert.equal(json(moved.layers), json(w.layers), `${w.name}: its build-up is kept`);
      assert.equal(moved.height, w.height);
      assert.equal(moved.layerId, w.layerId);
    }
    for (const e of [RICH.open, RICH.closed]) assert.ok(byId(next.polylines, e).points.every((pt, i) => near(pt, at(byId(p.polylines, e).points[i]!))), e);
    assert.ok(byId(next.splines, RICH.spline).controlPoints.every((pt, i) => near(pt, at(byId(p.splines, RICH.spline).controlPoints[i]!))));
    for (const id of [RICH.instanceA, RICH.instanceB]) {
      const was = byId(p.blockInstances, id), now = byId(next.blockInstances, id);
      assert.ok(near(now.at, at(was.at)));
      assert.equal(now.rotation, t.kind === "rotate" ? r6(was.rotation + t.degrees) : was.rotation);
      assert.equal(now.scale, t.kind === "scale" ? r6(was.scale * t.factor) : was.scale);
      assert.equal(json(now.values), json(was.values), "an instance keeps its attribute values");
      assert.ok(Object.keys(was.values).length > 0, "the fixture's instances do carry an attribute value (otherwise this check proves nothing)");
    }
    assert.equal(json(next.blockDefinitions), json(p.blockDefinitions), "the block definitions are not touched");
    for (const id of [RICH.noteA, RICH.noteB]) {
      const was = byId(p.placedNotes, id), now = byId(next.placedNotes, id);
      assert.ok(near(now.point, at(was.point)));
      if (was.leaderTo) assert.ok(near(now.leaderTo!, at(was.leaderTo)));
      assert.equal(now.text, was.text); assert.equal(now.heightMm, was.heightMm); assert.equal(now.layerId, was.layerId);
    }
    for (const room of p.roomTags) assert.ok(near(byId(next.roomTags, room.id).point, at(room.point)), room.id);
    for (const s of [...p.slabs, ...p.roofs]) assert.ok((byId(next.slabs, s.id) ?? byId(next.roofs, s.id)).points.every((pt, i) => near(pt, at(s.points[i]!))), `${s.name}: every outline corner`);
    const loose = byId(next.freeDimensions, RICH.looseDimension), looseWas = byId(p.freeDimensions, RICH.looseDimension);
    assert.ok(near(loose.a, at(looseWas.a)) && near(loose.b, at(looseWas.b)) && loose.offset === looseWas.offset, "a loose free dimension moves with the rest by the arithmetic");
    // The free dimension is attached to the first wall's two ends: it ends where that wall ends now.
    const fd = byId(next.freeDimensions, RICH.freeDimension), first = byId(next.walls, p.walls[0].id);
    assert.ok(near(fd.a, first.a) && near(fd.b, first.b), "the attached free dimension follows its wall ends");
    assert.ok(near(fd.a, at(byId(p.freeDimensions, RICH.freeDimension).a)) && near(fd.b, at(byId(p.freeDimensions, RICH.freeDimension).b)));
    // What a wall hosts keeps its record: sizes, tags, sides; the place along the wall follows a scale only.
    for (const o of p.openings) {
      const now = byId(next.openings, o.id);
      assert.deepEqual({ ...now, offset: 0, revision: 0 }, { ...o, offset: 0, revision: 0 }, `${o.tag} keeps its record apart from its place along the wall (and the revision that a changed place gives it)`);
      assert.equal(now.offset, t.kind === "scale" ? r6(o.offset * t.factor) : o.offset);
    }
    for (const d of p.dimensions) assert.equal(json(byId(next.dimensions, d.id)), json(d), "a hosted dimension keeps its record: its reading is its wall's length");
    // What must not move.
    assert.equal(json(next.issues), json(p.issues), "the issued set is byte for byte what it was");
    assert.equal(json(next.alterationDrafts), json(p.alterationDrafts), "the saved alteration draft is byte for byte what it was");
    assert.equal(json(next.drawingLayers), json(p.drawingLayers), "the layer table is what it was");
    assert.equal(json(byId(next.polylines, RICH.hiddenPolyline)), json(byId(p.polylines, RICH.hiddenPolyline)), "the object on the hidden layer did not move");
    assert.equal(json(byId(next.polylines, RICH.lockedPolyline)), json(byId(p.polylines, RICH.lockedPolyline)), "the object on the locked layer did not move");
    assert.equal(next.designRevision, p.designRevision);
  });
}

test("a hosted dimension's reading follows its wall: unchanged by a move and a turn, doubled by a scale of 2 (from the stored corners)", () => {
  const p = richDesign(), length = (w: { a: Point; b: Point }) => Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
  for (const [t, factor] of [[{ kind: "move", dx: 1000, dy: 500 }, 1], [{ kind: "rotate", about: ABOUT, degrees: 90 }, 1], [{ kind: "scale", about: ABOUT, factor: 2 }, 2]] as [Transform, number][]) {
    const next = revise(p, transformSelection(p, win(p), t).draft);
    for (const d of p.dimensions) {
      const wallId = (d as unknown as { wallId: string }).wallId;
      assert.ok(Math.abs(length(byId(next.walls, wallId)) - factor * length(byId(p.walls, wallId))) < 1e-6, `${t.kind}: the wall of ${d.id}`);
    }
  }
});

test("an object on the locked layer can be selected, but moving it is refused with a sentence naming it and the layer, and nothing changes", () => {
  const p = richDesign(), before = json(p);
  const result = transformSelection(p, [RICH.lockedPolyline], { kind: "move", dx: 100, dy: 0 });
  assert.throws(() => revise(p, result.draft), /Frozen/);
  assert.equal(json(p), before);
});

test("a row of copies keeps the originals exactly as they were, adds new objects with new ids, and leaves the issue, the saved draft and the layers alone; a copy starts as new work", () => {
  const p = richDesign(), before = json(p), picked = win(p);
  const result = copySelection(p, picked, { kind: "line", dx: 0, dy: 12000, copies: 1 });
  assert.equal(result.refusal, null);
  const next = revise(p, result.draft);
  assert.equal(json(p), before);
  const old = new Set(everyId(p)), added = everyId(next).filter((id) => !old.has(id));
  assert.ok(added.length >= p.walls.length + 7, `copies were added: ${added.length}`);
  const nowIds = new Set(everyId(next));
  for (const id of old) assert.ok(nowIds.has(id), `the original ${id} is still there`);
  for (const w of p.walls) assert.equal(json(byId(next.walls, w.id)), json(w), "an original wall is as it was");
  for (const o of p.openings) assert.equal(json(byId(next.openings, o.id)), json(o));
  const newWalls = next.walls.filter((w) => !old.has(w.id));
  assert.equal(newWalls.length, p.walls.length);
  assert.ok(newWalls.every((w) => !w.lifecycle), "a copy starts as new work: no existing status is copied");
  for (const w of p.walls) assert.ok(newWalls.some((c) => near(c.a, [w.a[0], w.a[1] + 12000]) && near(c.b, [w.b[0], w.b[1] + 12000])), `${w.name} has a copy 12000 mm further on`);
  assert.equal(json(next.issues), json(p.issues));
  assert.equal(json(next.alterationDrafts), json(p.alterationDrafts));
  assert.equal(json(next.drawingLayers), json(p.drawingLayers));
});
