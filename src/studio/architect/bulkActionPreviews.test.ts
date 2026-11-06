import test from "node:test";
import assert from "node:assert/strict";
import { revise, type ArchitectProject } from "./model.ts";
import { addLayer, moveSelectionToLayer, moveToLayer, setLayerLocked } from "./drawingLayers.ts";
import { defineBlock, insertBlock } from "./blocks.ts";
import { addPolyline, addSpline } from "./draftingCurves.ts";
import { BATCH, batchFieldsDesign } from "./batchFields.fixture.ts";
import { previewMakeBlock, previewMoveToLayer, previewRedefineBlock } from "./bulkActionPreviews.ts";

// U-10: a bulk action on a selection shows what it will change before it changes anything. Move selection (Layers) and Make block and Redefine from the selection (Blocks) used to apply at once and report afterwards;
// these previews list the objects each would change, by id and label with what happens to each, say why the design would refuse it, and hold the draft that Apply commits: the same change the action made before.
const ANNOTATION = "layer-annotation", FROZEN = "layer-frozen";
const seq = (names: string[]) => { let i = 0; return () => names[i++] ?? `extra-${i}`; };
const ids = (items: { id: string }[]) => items.map((i) => i.id).sort();
const shapes = [BATCH.circleA, BATCH.circleB, BATCH.arcA, BATCH.arcB];

/** The batch design with two more layers: Annotation, and Frozen (locked) holding the first circle. */
function layered(): ArchitectProject {
  let p = batchFieldsDesign("bulk-previews");
  p = revise(p, addLayer(p, "Annotation", () => ANNOTATION).draft);
  p = revise(p, addLayer(p, "Frozen", () => FROZEN).draft);
  p = revise(p, moveToLayer(p, [BATCH.circleA], FROZEN));
  return revise(p, setLayerLocked(p, FROZEN, true));
}
const unlocked = (): ArchitectProject => { const p = layered(); return revise(p, setLayerLocked(p, FROZEN, false)); };

test("Move selection to a layer: the preview lists exactly the objects that would move, each with its layer before and after, and the design is not changed", () => {
  const p = unlocked(), before = JSON.stringify(p);
  const preview = previewMoveToLayer(p, shapes, ANNOTATION);
  assert.deepEqual(ids(preview.items), [...shapes].sort(), "the four shapes, and nothing else");
  const circleA = preview.items.find((i) => i.id === BATCH.circleA)!, circleB = preview.items.find((i) => i.id === BATCH.circleB)!;
  assert.match(circleA.detail, /^layer "Frozen" .+ "Annotation"$/, "the circle on the Frozen layer says so");
  assert.match(circleB.detail, /^layer "General" .+ "Annotation"$/, "the others were on the default layer");
  assert.equal(circleB.label, "Reference circle at 21500, 1000, radius 450", "a circle says where it is: four circles could not be told apart by their kind");
  assert.equal(preview.title, 'Move 4 objects to layer "Annotation"');
  assert.equal(preview.done, '4 objects moved to layer "Annotation".', "the sentence the panel said after the move before, unchanged");
  assert.equal(preview.applyLabel, "Move");
  assert.equal(preview.refusal, null);
  assert.deepEqual(preview.notes, []);
  assert.equal(preview.selectAfter, null, "the selection is left as it is");
  assert.equal(JSON.stringify(p), before, "the design that was given is untouched");
});

test("Apply commits the same change the action made before: the preview's draft is what moveSelectionToLayer drafted", () => {
  const p = unlocked(), preview = previewMoveToLayer(p, shapes, ANNOTATION);
  assert.ok(preview.draft);
  assert.deepEqual(preview.draft, moveSelectionToLayer(p, shapes, ANNOTATION).draft, "the draft the panel handed to onChange before");
  for (const id of shapes) assert.equal([...preview.draft!.circles, ...preview.draft!.arcs].find((e) => e.id === id)!.layerId, ANNOTATION);
});

test("what is on the layer already is not listed and the preview says how many stay; a wall brings what it hosts", () => {
  let p = unlocked();
  p = revise(p, moveToLayer(p, [BATCH.circleB], ANNOTATION));
  const part = previewMoveToLayer(p, [BATCH.circleA, BATCH.circleB], ANNOTATION);
  assert.deepEqual(ids(part.items), [BATCH.circleA], "circle B is on Annotation already");
  assert.equal(part.title, 'Move 1 object to layer "Annotation"');
  assert.deepEqual(part.notes, ["1 of the 2 selected objects stays as it is: it is on the layer already."]);
  const wall = p.walls[0]!, hosted = [...p.openings.filter((o) => o.wallId === wall.id).map((o) => o.id), ...p.dimensions.filter((d) => d.wallId === wall.id).map((d) => d.id)];
  assert.ok(hosted.length >= 2, "the first wall hosts an opening and a dimension");
  const brought = previewMoveToLayer(p, [wall.id], ANNOTATION);
  assert.deepEqual(ids(brought.items), [wall.id, ...hosted].sort(), "the wall, and the opening and the dimension that follow it");
  assert.equal(brought.title, `Move ${1 + hosted.length} objects to layer "Annotation"`);
  assert.equal(brought.items.length, 1 + hosted.length, "the count in the title is the count of the list");
  assert.match(brought.items.find((i) => i.id === hosted[0])!.detail, /^follows its wall: layer "General" .+ "Annotation"$/);
});

test("moving what is on a locked layer is refused in the design's own words naming the layer, the draft is withheld and the objects are still listed", () => {
  const p = layered();
  const preview = previewMoveToLayer(p, [BATCH.circleA, BATCH.circleB], ANNOTATION);
  assert.match(preview.refusal ?? "", /Frozen/);
  assert.equal(preview.draft, null);
  assert.ok(ids(preview.items).includes(BATCH.circleA));
});

test("a selection with nothing to move lists nothing, and an unknown layer is refused in a sentence", () => {
  let p = unlocked();
  p = revise(p, moveToLayer(p, shapes, ANNOTATION));
  const none = previewMoveToLayer(p, shapes, ANNOTATION);
  assert.deepEqual(none.items, []);
  assert.equal(none.refusal, null);
  const ghost = previewMoveToLayer(p, shapes, "no-such-layer");
  assert.equal(ghost.items.length, 0);
  assert.ok(ghost.refusal && ghost.refusal.length > 0 && ghost.draft === null);
});

test("Make block: the preview lists the shapes that would be replaced, the block that would be added and its instance, and says what the plan will look like", () => {
  const p = unlocked(), before = JSON.stringify(p), input = { name: "Marker", ids: shapes, base: [20000, 1000] as [number, number], attributes: [{ tag: "TAG", defaultValue: "M1" }] };
  const preview = previewMakeBlock(p, () => input, seq(["def-1", "inst-1"]));
  assert.equal(preview.refusal, null);
  assert.equal(preview.definitionId, "def-1");
  assert.equal(preview.instanceId, "inst-1");
  assert.deepEqual(preview.selectAfter, ["inst-1"], "the instance is the selection once the block is made");
  assert.deepEqual(ids(preview.items), [...shapes, "def-1", "inst-1"].sort());
  assert.equal(preview.items.find((i) => i.id === BATCH.arcA)!.detail, "removed");
  assert.equal(preview.items.find((i) => i.id === "def-1")!.label, "Block Marker");
  assert.equal(preview.items.find((i) => i.id === "def-1")!.detail, "added to this design's blocks: 4 shapes, base point 20000, 1000, attribute TAG");
  assert.equal(preview.items.find((i) => i.id === "inst-1")!.detail, "added at the base point");
  assert.equal(preview.title, 'Make a block "Marker" of 4 shapes');
  assert.equal(preview.applyLabel, "Make block");
  assert.deepEqual(preview.notes, ["The 4 selected shapes are replaced by one instance of the block at the base point (turned 0, scale 1), so the plan looks as it did."]);
  assert.equal(JSON.stringify(p), before, "the design that was given is untouched");
  assert.deepEqual(preview.draft, defineBlock(p, input, seq(["def-1", "inst-1"])).project, "Apply commits what defineBlock made before");
});

test("Make block keeping the original shapes: only the block is added, and the preview says the shapes stay", () => {
  const p = unlocked(), preview = previewMakeBlock(p, () => ({ name: "Marker", ids: shapes, base: [20000, 1000], attributes: [], keepOriginals: true }), seq(["def-1"]));
  assert.equal(preview.refusal, null);
  assert.equal(preview.instanceId, null);
  assert.equal(preview.selectAfter, null, "no instance, so the selection is left as it is");
  assert.deepEqual(ids(preview.items), ["def-1"]);
  assert.equal(preview.items[0]!.detail, "added to this design's blocks: 4 shapes, base point 20000, 1000, no attributes");
  assert.deepEqual(preview.notes, ["The original shapes stay in the drawing; the block has no instance until you insert one."]);
  assert.equal(preview.draft!.circles.length, p.circles.length, "nothing was taken out of the drawing");
});

test("Make block refusals are the design's own sentences, the preview lists nothing and withholds the draft", () => {
  const p = unlocked();
  const refused = (make: () => Parameters<typeof previewMakeBlock>[1] extends () => infer R ? R : never) => previewMakeBlock(p, make as never, seq(["d", "i"]));
  const named = refused(() => ({ name: "  ", ids: shapes, base: [0, 0], attributes: [] }));
  assert.equal(named.refusal, "A block needs a name.");
  const withWall = refused(() => ({ name: "Bad", ids: [...shapes, p.walls[0]!.id], base: [0, 0], attributes: [] }));
  assert.match(withWall.refusal ?? "", /^1 wall cannot be part of a block\./);
  const empty = refused(() => ({ name: "Bad", ids: [], base: [0, 0], attributes: [] }));
  assert.match(empty.refusal ?? "", /^Select the reference lines, circles, curves, polylines or splines/);
  const parse = previewMakeBlock(p, () => { throw Error("Write attributes as TAG or TAG=default."); });
  assert.equal(parse.refusal, "Write attributes as TAG or TAG=default.");
  const locked = previewMakeBlock(layered(), () => ({ name: "Frozen block", ids: [BATCH.circleA, BATCH.arcA], base: [0, 0], attributes: [] }));
  assert.match(locked.refusal ?? "", /Frozen/, "a shape on a locked layer cannot be taken: the layer is named");
  for (const r of [named, withWall, empty, parse, locked]) { assert.deepEqual(r.items, []); assert.equal(r.draft, null); assert.equal(r.instanceId, null); }
  const once = defineBlock(p, { name: "Marker", ids: [BATCH.circleA], base: [0, 0], attributes: [] }, seq(["d1", "i1"])).project;
  assert.equal(previewMakeBlock(once, () => ({ name: "marker", ids: [BATCH.circleB], base: [0, 0], attributes: [] })).refusal, "There is already a block called marker.");
});

test("Redefine from the selection: the preview lists the block, every instance that will draw the new shapes and the shapes taken, and says how many instances change", () => {
  let p = unlocked();
  p = defineBlock(p, { name: "Marker", ids: [BATCH.arcA, BATCH.arcB], base: [20000, 4000], attributes: [{ tag: "TAG", defaultValue: "M1" }] }, seq(["def-1", "inst-1"])).project;
  p = insertBlock(p, { definitionId: "def-1", levelId: p.levels[0]!.id, at: [26000, 0], values: { TAG: "M2" } }, seq(["inst-2"])).project;
  const before = JSON.stringify(p), input = { definitionId: "def-1", ids: [BATCH.circleB], base: [21500, 1000] as [number, number], attributes: [] };
  const preview = previewRedefineBlock(p, () => input);
  assert.equal(preview.refusal, null);
  assert.deepEqual(preview.instanceIds, ["inst-1", "inst-2"]);
  assert.deepEqual(preview.selectAfter, ["inst-1", "inst-2"], "the instances are the selection once the block is redefined");
  assert.deepEqual(ids(preview.items), [BATCH.circleB, "def-1", "inst-1", "inst-2"].sort());
  assert.equal(preview.items.find((i) => i.id === "def-1")!.detail, "redefined: 2 shapes to 1 shape, no attributes (was TAG)");
  assert.match(preview.items.find((i) => i.id === "inst-2")!.detail, /^draws the new shapes at its own place; values /, "an instance that loses a tag says so");
  assert.equal(preview.title, 'Redefine block "Marker" from 1 shape');
  assert.equal(preview.applyLabel, "Redefine");
  assert.deepEqual(preview.notes, ["The 2 instances of the block draw the new shapes at their own places and keep the values they were given for the tags that remain.", "The 1 selected shape is taken out of the drawing."]);
  assert.equal(JSON.stringify(p), before, "the design that was given is untouched");
  assert.ok(preview.draft);
  assert.deepEqual(ids(preview.draft!.blockDefinitions!.map((d) => ({ id: d.id }))), ["def-1"]);
  assert.equal(preview.draft!.blockDefinitions![0]!.members.length, 1);
});

test("Redefine refusals: an unknown block, a shape a block cannot hold and a block with no instance", () => {
  const p = defineBlock(unlocked(), { name: "Marker", ids: [BATCH.arcA], base: [0, 0], attributes: [] }, seq(["def-1", "inst-1"])).project;
  const unknown = previewRedefineBlock(p, () => ({ definitionId: "nothing", ids: [BATCH.circleB], base: [0, 0], attributes: [] }));
  assert.equal(unknown.refusal, "That block is not in the design.");
  assert.deepEqual(unknown.items, []);
  assert.equal(unknown.draft, null);
  const wall = previewRedefineBlock(p, () => ({ definitionId: "def-1", ids: [p.walls[0]!.id], base: [0, 0], attributes: [] }));
  assert.match(wall.refusal ?? "", /^1 wall cannot be part of a block\./);
  const without = defineBlock(unlocked(), { name: "Lonely", ids: [BATCH.arcA], base: [0, 0], attributes: [], keepOriginals: true }, seq(["def-9"])).project;
  const none = previewRedefineBlock(without, () => ({ definitionId: "def-9", ids: [BATCH.circleB], base: [0, 0], attributes: [] }));
  assert.equal(none.refusal, null);
  assert.deepEqual(none.instanceIds, []);
  assert.deepEqual(none.selectAfter, [], "with no instance the selection becomes empty, as it did when the shapes were taken out");
  assert.deepEqual(none.notes, ["No instance of the block is in the design yet.", "The 1 selected shape is taken out of the drawing."]);
});

test("objects that only carry their kind as a label are told apart by where they are", () => {
  let p = unlocked();
  const level = p.levels[0]!.id;
  p = revise(p, addPolyline(p, level, [[500, -1500], [2500, -2000], [4500, -1500]], false, () => "poly-1").draft);
  p = revise(p, addSpline(p, level, [[5000, 6500], [5800, 7200], [6800, 6600], [7600, 7300]], 1, () => "spline-1").draft);
  const q = structuredClone(p);
  q.lines.push({ id: "line-1", revision: 1, levelId: level, a: [6000, -1800], b: [6800, -1800] });
  p = revise(p, q);
  const preview = previewMoveToLayer(p, [BATCH.circleB, BATCH.arcB, "line-1", "poly-1", "spline-1", BATCH.dimensionA, BATCH.freeB], ANNOTATION);
  const label = (id: string) => preview.items.find((i) => i.id === id)!.label;
  assert.equal(label(BATCH.circleB), "Reference circle at 21500, 1000, radius 450");
  assert.equal(label(BATCH.arcB), "Curve at 23000, 4000, radius 1500");
  assert.equal(label("line-1"), "Reference line from 6000, -1800 to 6800, -1800");
  assert.equal(label("poly-1"), "Polyline of 3 points from 500, -1500");
  assert.equal(label("spline-1"), "Spline of 4 control points from 5000, 6500");
  assert.equal(label(BATCH.dimensionA), `Dimension of ${p.walls[4]!.name}, offset -900`);
  assert.equal(label(BATCH.freeB), "Free dimension from 12000, -1500 to 16000, -1500");
  // The shapes a block takes are listed the same way, and a block instance keeps the name the selection module gives it.
  const made = previewMakeBlock(p, () => ({ name: "Marker", ids: [BATCH.circleB, "line-1"], base: [0, 0], attributes: [] }), seq(["def-1", "inst-1"]));
  assert.equal(made.items.find((i) => i.id === BATCH.circleB)!.label, "Reference circle at 21500, 1000, radius 450");
  assert.equal(made.items.find((i) => i.id === "inst-1")!.label, "Block Marker");
});
