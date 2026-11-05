import test from "node:test";
import assert from "node:assert/strict";
import { revise, type ArchitectProject } from "./model.ts";
import { describeSelection, selectInRect, rectOf, entityLabel } from "./selection.ts";
import { previewDelete, previewEdit } from "./batchEdit.ts";
import { RICH, RICH_ROOF, richDesign, richDesignTwoBuildings } from "./richDesign.fixture.ts";

/**
 * C-07's sentence, "Window/crossing selection and batch edits affect intended objects only", on the richer design (the 2026-10-29 proof of it ran on the labelled demonstration only): three layers (one hidden, one
 * locked), curves, a block inserted twice, notes, an attached and a loose free dimension, an issued set and a saved alteration draft. A window or a crossing takes what is drawn there and not what is hidden;
 * a locked object can be selected but no batch touches it; a batch edit changes the selected objects and nothing else, byte for byte; a batch delete lists what depends on the selection and leaves the
 * hidden and locked objects, the issued set and the saved draft alone. Unit level, on the design as the app stores it.
 */
const WINDOW = rectOf([-1500, -3000], [10500, 8500]);
const level = (p: ArchitectProject) => p.levels[0].id;
const json = (v: unknown) => JSON.stringify(v);
/** The rich design with the hidden and the locked polyline moved INSIDE the window (they are far away in the fixture, which would prove nothing about hiding). */
function withThemInside(): ArchitectProject {
  const p = richDesign(), find = (id: string) => p.polylines!.find((e) => e.id === id)!;
  find(RICH.hiddenPolyline).points = [[1000, 1000], [2000, 1500], [3000, 1000]];
  find(RICH.lockedPolyline).points = [[1000, 2500], [2000, 3000], [3000, 2500]];
  return p;
}
const others = (p: ArchitectProject, skip: readonly string[]) => Object.fromEntries(Object.entries(p).filter(([key]) => !skip.includes(key)));

test("a window round the building takes the intended objects and neither the hidden nor the locked polyline far away; a crossing takes the same and what only touches", () => {
  const p = richDesign();
  const window = selectInRect(p, level(p), WINDOW, "window"), crossing = selectInRect(p, level(p), WINDOW, "crossing");
  assert.equal(describeSelection(p, window), "5 walls, 3 openings, 1 slab, 2 polylines, 1 spline, 2 blocks, 2 room tags, 4 dimensions, 2 free dimensions, 2 notes, 1 section line", "what a person would box: the roof is not drawn on the plan, so it is not here");
  for (const id of [RICH.hiddenPolyline, RICH.lockedPolyline]) assert.ok(!window.includes(id) && !crossing.includes(id), "far from the window");
  assert.ok(window.every((id) => crossing.includes(id)), "a crossing takes everything a window takes");
});

test("a hidden object inside the window or the crossing is not taken; a locked object inside it is (it can be selected)", () => {
  const p = withThemInside();
  for (const mode of ["window", "crossing"] as const) {
    const taken = selectInRect(p, level(p), WINDOW, mode);
    assert.ok(!taken.includes(RICH.hiddenPolyline), `${mode}: the hidden polyline is inside the rectangle and is not taken`);
    assert.ok(taken.includes(RICH.lockedPolyline), `${mode}: the locked polyline is taken: a locked object can be selected`);
  }
});

test("a batch edit of the walls' height changes the selected walls and nothing else: with a second building outside the window the preview lists the first building's five walls only, and the applied design is byte for byte the old one but for their height", () => {
  const p = richDesignTwoBuildings(), picked = selectInRect(p, level(p), WINDOW, "window");
  assert.ok(RICH_ROOF.secondWalls.every((id) => !picked.includes(id)), "the second building is outside the window");
  const preview = previewEdit(p, picked, "wall", "height", 3000);
  assert.equal(preview.refusal, null);
  assert.deepEqual(preview.items.map((i) => `${i.kind}:${i.effect}`), Array(5).fill("wall:changed"), "five walls, nothing else: the four walls of the second building are not listed");
  assert.ok(preview.items.every((i) => /height 2700 .* 3000/.test(i.detail)), preview.items.map((i) => i.detail).join(" | "));
  const next = revise(p, preview.draft);
  assert.deepEqual(next.walls.map((w) => w.height), [...Array(5).fill(3000), ...Array(4).fill(2700)], "the second building keeps its height");
  assert.equal(json(others(next, ["walls", "revision"])), json(others(p, ["walls", "revision"])), "every other collection, the issue, the saved draft and the layers are as they were");
  assert.equal(json(next.walls.map((w) => ({ ...w, height: 0, revision: 0 }))), json(p.walls.map((w) => ({ ...w, height: 0, revision: 0 }))), "and so is everything else of each wall");
});

test("a batch edit that holds hidden objects does not reach them: the hidden polyline is not in the window selection, so no edit or delete of that selection touches it", () => {
  const p = withThemInside(), picked = selectInRect(p, level(p), WINDOW, "window");
  assert.ok(!picked.includes(RICH.hiddenPolyline));
  const preview = previewDelete(p, picked.filter((id) => id !== RICH.lockedPolyline));
  assert.equal(preview.refusal, null);
  const next = revise(p, preview.draft);
  assert.equal(json(next.polylines!.find((e) => e.id === RICH.hiddenPolyline)), json(p.polylines!.find((e) => e.id === RICH.hiddenPolyline)), "the hidden polyline is untouched by the delete");
  assert.equal(json(next.issues), json(p.issues));
  assert.equal(json(next.alterationDrafts), json(p.alterationDrafts));
  assert.equal(json(next.drawingLayers), json(p.drawingLayers));
});

test("a batch delete that holds an object on a locked layer is refused in words naming the layer, and nothing changes (no partial delete)", () => {
  const p = withThemInside(), before = json(p), picked = selectInRect(p, level(p), WINDOW, "window");
  assert.ok(picked.includes(RICH.lockedPolyline));
  const preview = previewDelete(p, picked);
  assert.match(preview.refusal ?? "", /Frozen/, "the refusal names the layer");
  assert.throws(() => revise(p, preview.draft), /Frozen/);
  assert.equal(json(p), before, "the design is as it was");
  const alone = previewDelete(p, [RICH.lockedPolyline]);
  assert.match(alone.refusal ?? "", /Frozen/, "and so is the locked polyline alone");
});

test("a batch delete of the five walls alone lists the openings and the dimensions they host, which were not selected, and the free dimension attached to them; nothing is left dangling", () => {
  const p = richDesign(), preview = previewDelete(p, p.walls.map((w) => w.id));
  assert.equal(preview.refusal, null);
  const removed = (kind: string) => preview.items.filter((i) => i.kind === kind && i.effect === "removed").length;
  assert.deepEqual([removed("wall"), removed("opening"), removed("dimension")], [5, 3, 4], "five walls, the three openings and four hosted dimensions that nobody selected");
  assert.ok(preview.items.some((i) => i.id === RICH.freeDimension && i.effect === "removed"), "the free dimension attached to wall ends goes with its walls");
  const next = revise(p, preview.draft);
  assert.deepEqual([next.walls.length, next.openings.length, next.dimensions.length], [0, 0, 0], "and the design accepts it: no opening is left without its wall");
});

test("a batch delete of the window selection lists every object that goes and leaves the issued set, the saved draft and the layers byte for byte", () => {
  const p = richDesign(), picked = selectInRect(p, level(p), WINDOW, "window");
  const preview = previewDelete(p, picked);
  assert.equal(preview.refusal, null);
  const gone = new Set(preview.items.filter((i) => i.effect === "removed").map((i) => i.id));
  assert.ok(picked.filter((id) => id !== "section").every((id) => gone.has(id)), "every selected object is listed as removed");
  assert.equal(preview.items.every((i) => i.effect === "removed"), true, "and nothing is listed that is not removed");
  const next = revise(p, preview.draft);
  const remaining = [...next.walls, ...next.openings, ...next.slabs, ...(next.polylines ?? []), ...(next.blockInstances ?? []), ...(next.placedNotes ?? []), ...(next.freeDimensions ?? [])].map((e) => e.id);
  assert.ok(remaining.every((id) => !gone.has(id)), "nothing listed as removed is left");
  assert.deepEqual((next.polylines ?? []).map((e) => e.id).sort(), [RICH.hiddenPolyline, RICH.lockedPolyline].sort(), "the hidden and the locked polyline, far away, are the polylines left");
  assert.equal(json(next.issues), json(p.issues));
  assert.equal(json(next.alterationDrafts), json(p.alterationDrafts));
  assert.equal(json(next.drawingLayers), json(p.drawingLayers));
  assert.equal(entityLabel(p, p.roofs[0].id), "Main roof", "the roof is not part of the window selection and is not listed (deleting walls to redraw them keeps the roof; see the README)");
});
