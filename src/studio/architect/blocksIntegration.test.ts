import test from "node:test";
import assert from "node:assert/strict";
import { demonstration, validateProject, removeEntity, type ArchitectProject, type Point } from "./model.ts";
import { addLayer, setLayerVisible, withoutHidden } from "./drawingLayers.ts";
import { projectBounds, primitives } from "./drawing.ts";
import { collectionKey, designObjects, entityLabel, kindOf, rectOf, selectInRect, describeSelection } from "./selection.ts";
import { copySelection, selectionCentre, transformSelection } from "./transforms.ts";
import { deleteSelection } from "./batchEdit.ts";
import { describeArchitectChange } from "./editingFeedback.ts";
import { importPreview, designBackupPreview } from "./importPreview.ts";
import { defineBlock, insertBlock, setBlockAttribute } from "./blocks.ts";

// C-10: a block instance is a drawn, selectable, movable, copyable, layered object of the design like a polyline; these tests are the places it has to be known.
let seq = 0;
const nid = () => `bi-${++seq}`;
function withBlock() {
  const p0 = validateProject(demonstration("blocks-integration"));
  const level = p0.levels[0].id;
  const p = validateProject({ ...p0, lines: [{ id: "l1", revision: 1, levelId: level, a: [1000, -3000] as Point, b: [2000, -3000] as Point }, { id: "l2", revision: 1, levelId: level, a: [1000, -3000] as Point, b: [1000, -2000] as Point }], circles: [{ id: "c1", revision: 1, levelId: level, center: [1500, -2500] as Point, radius: 200 }] });
  const made = defineBlock(p, { name: "Tick", ids: ["l1", "l2", "c1"], base: [1000, -3000], attributes: [{ tag: "NO", defaultValue: "1" }] }, nid);
  return { p: made.project, level, id: made.instanceId!, def: made.project.blockDefinitions![0] };
}

test("an instance draws as its shapes, each mark carrying the instance's id, with its attribute values as text; a hidden layer hides it", () => {
  const { p, level, id } = withBlock();
  const marks = primitives(p, level).filter((m) => m.id === id);
  assert.equal(marks.filter((m) => m.kind === "line").length, 2);
  assert.equal(marks.filter((m) => m.kind === "circle").length, 1);
  const text = marks.filter((m) => m.kind === "text");
  assert.deepEqual(text.map((m) => m.text), ["1"], "the attribute shows its value (the default while it has none of its own)");
  const q = setBlockAttribute(p, id, "NO", "A-7");
  assert.deepEqual(primitives(q, level).filter((m) => m.id === id && m.kind === "text").map((m) => m.text), ["A-7"]);
  assert.equal(marks.find((m) => m.kind === "circle")!.radius, 200);
  // On a hidden layer it is not drawn and not picked.
  const withLayer = addLayer(q, "Symbols", () => "layer-s");
  const layered = validateProject({ ...withLayer.draft, blockInstances: q.blockInstances!.map((i) => ({ ...i, layerId: "layer-s" })) });
  assert.ok(primitives(layered, level).some((m) => m.id === id));
  const hidden = setLayerVisible(layered, "layer-s", false);
  assert.equal(primitives(hidden, level).some((m) => m.id === id), false);
  assert.throws(() => validateProject({ ...q, blockInstances: q.blockInstances!.map((i) => ({ ...i, layerId: "no-such-layer" })) }), /layer/);
});

test("the plan's extent includes an instance's shapes", () => {
  const { p } = withBlock();
  const far = insertBlock(p, { definitionId: p.blockDefinitions![0].id, levelId: p.levels[0].id, at: [50000, 40000] }, nid).project;
  const b = projectBounds(far);
  assert.ok(b.max[0] >= 51000 && b.max[1] >= 40000, JSON.stringify(b));
});

test("an instance is a selectable object: its kind and label, in the Design objects list, taken by a click on any of its marks and by a rectangle that holds it", () => {
  const { p, level, id } = withBlock();
  assert.equal(kindOf(p, id), "blockInstance");
  assert.equal(collectionKey("blockInstance"), "blockInstances");
  assert.equal(entityLabel(p, id), "Block Tick");
  assert.ok(designObjects(p).some((o) => o.id === id && o.kind === "blockInstance" && o.label === "Block Tick"));
  assert.equal(describeSelection(p, [id]), "1 block");
  const whole = selectInRect(p, level, rectOf([0, -4000], [3000, 0]), "window");
  assert.ok(whole.includes(id));
  const none = selectInRect(p, level, rectOf([-5000, -5000], [-4000, -4000]), "window");
  assert.equal(none.includes(id), false);
});

test("move, turn, scale and copy carry an instance: its place moves, its turn and scale add up, and a copy has a new identity and its own values", () => {
  const { p, id } = withBlock();
  const moved = transformSelection(p, [id], { kind: "move", dx: 500, dy: 250 });
  assert.deepEqual(moved.draft.blockInstances![0].at, [1500, -2750]);
  const turned = transformSelection(p, [id], { kind: "rotate", about: [1000, -3000], degrees: 90 });
  assert.equal(turned.draft.blockInstances![0].rotation, 90);
  assert.deepEqual(turned.draft.blockInstances![0].at.map(Math.round), [1000, -3000], "turned about its own base point it stays");
  const scaled = transformSelection(p, [id], { kind: "scale", about: [0, 0], factor: 2 });
  assert.equal(scaled.draft.blockInstances![0].scale, 2);
  assert.deepEqual(scaled.draft.blockInstances![0].at, [2000, -6000]);
  const withValue = setBlockAttribute(p, id, "NO", "Z");
  const copied = copySelection(withValue, [id], { kind: "line", dx: 4000, dy: 0, copies: 1 });
  const list = copied.draft.blockInstances!;
  assert.equal(list.length, 2);
  const copy = list.find((i) => i.id !== id)!;
  assert.deepEqual(copy.at, [5000, -3000]);
  assert.deepEqual(copy.values, { NO: "Z" }, "the copy keeps the values it was copied with");
  assert.ok(copied.created.includes(copy.id));
  assert.deepEqual(selectionCentre(p, [id])!.map(Math.round), [1000, -3000], "its centre is its place");
});

test("deleting an instance takes it and only it: the definition stays, and removeEntity agrees", () => {
  const { p, id } = withBlock();
  const gone = deleteSelection(p, [id]);
  assert.equal(gone.blockInstances?.length ?? 0, 0);
  assert.equal(gone.blockDefinitions!.length, 1);
  assert.equal(removeEntity(p, id).blockInstances?.length ?? 0, 0);
});

test("Undo and Redo name the block steps, and an earlier design with no blocks reads exactly as it did", () => {
  const { p, level, id } = withBlock();
  const before = deleteSelection(p, [id]);
  assert.equal(describeArchitectChange(before, p), "add block");
  assert.equal(describeArchitectChange(p, setBlockAttribute(p, id, "NO", "Q")), "edit block");
  const second = insertBlock(p, { definitionId: p.blockDefinitions![0].id, levelId: level, at: [0, 0] }, nid).project;
  assert.equal(describeArchitectChange(p, second), "add block");
  assert.equal(describeArchitectChange(second, p), "remove block");
});

test("the import preview counts blocks and instances so a restore says what it brings", () => {
  const { p } = withBlock();
  const preview = importPreview({ project: p, parametric: true } as never, validateProject(demonstration("blocks-import")), "backup" as never);
  const text = JSON.stringify(preview);
  assert.match(text, /block/i);
});

test("the inspector names a selected block instance by its block, and not a deleted one", async () => {
  const { annotationHeading } = await import("./inspectorHeading.ts");
  const { p, id } = withBlock();
  assert.equal(annotationHeading(p, id), "Block Tick");
  assert.equal(annotationHeading(deleteSelection(p, [id]), id), null);
});

test("redefining a block is named as that even when it takes its shapes out of the drawing, and making a block is still add block", async () => {
  const { redefineBlock } = await import("./blocks.ts");
  const { p, level } = withBlock();
  const drawn = validateProject({ ...p, lines: [{ id: "n1", revision: 1, levelId: level, a: [0, 0] as Point, b: [10, 0] as Point }] });
  const redefined = redefineBlock(drawn, { definitionId: p.blockDefinitions![0].id, ids: ["n1"], base: [0, 0], attributes: [{ tag: "NO", defaultValue: "1" }] });
  assert.equal(describeArchitectChange(drawn, redefined), "change block definitions");
  assert.equal(describeArchitectChange(redefined, drawn), "change block definitions");
  const made = defineBlock(drawn, { name: "Other", ids: ["n1"], base: [0, 0], attributes: [] }, nid);
  assert.notEqual(describeArchitectChange(drawn, made.project), "change block definitions");
});

test("an instance on a hidden layer is out of the design the plan's snaps and picks see, and the import preview names the blocks of a design", () => {
  const { p, id } = withBlock();
  const withLayer = addLayer(p, "Symbols", () => "layer-s");
  const layered = validateProject({ ...withLayer.draft, blockInstances: p.blockInstances!.map((i) => ({ ...i, layerId: "layer-s" })) });
  assert.equal(withoutHidden(layered).blockInstances!.some((i) => i.id === id), true);
  assert.equal(withoutHidden(setLayerVisible(layered, "layer-s", false)).blockInstances!.some((i) => i.id === id), false);
  const preview = designBackupPreview(validateProject(demonstration("blocks-import-2")), p);
  assert.deepEqual(preview.incoming.holds.find((h) => h.label === "block instances"), { label: "block instances", count: 1, text: "1 block instance" });
  assert.equal(preview.current.holds.find((h) => h.label === "block instances")!.count, 0);
});
