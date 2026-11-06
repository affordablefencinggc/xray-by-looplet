import test from "node:test";
import assert from "node:assert/strict";
import { revise, type ArchitectProject } from "./model.ts";
import { addPolyline, addSpline } from "./draftingCurves.ts";
import { defineBlock, insertBlock } from "./blocks.ts";
import { addNote } from "./notes.ts";
import { BATCH, batchFieldsDesign } from "./batchFields.fixture.ts";
import { previewDelete, previewDraft, previewEdit } from "./batchEdit.ts";
import { copySelection } from "./transforms.ts";
import { entityLabel } from "./selection.ts";
import { namePreview, placedLabel } from "./affectedNames.ts";

// U-10: a preview that lists "Dimension offset -650 -> -700" four times, or "Reference circle added" four times, does not report the affected items clearly. namePreview gives every item the words that say where the
// object is (the same words the Layers and Blocks previews use), and changes nothing else about the preview.
const seq = (names: string[]) => { let i = 0; return () => names[i++] ?? `extra-${i}`; };

/** The batch design with a line, a polyline, a spline, a block Marker (made of two more lines, so the curves stay) inserted twice, and two notes with the same words at different places. */
function crowded(): ArchitectProject {
  let p = batchFieldsDesign("affected-names");
  const level = p.levels[0]!.id;
  p = revise(p, addPolyline(p, level, [[500, -1500], [2500, -2000], [4500, -1500]], false, () => "poly-1").draft);
  p = revise(p, addSpline(p, level, [[5000, 6500], [5800, 7200], [6800, 6600], [7600, 7300]], 1, () => "spline-1").draft);
  const q = structuredClone(p);
  q.lines.push({ id: "line-1", revision: 1, levelId: level, a: [6000, -1800], b: [6800, -1800] });
  q.lines.push({ id: "mark-a", revision: 1, levelId: level, a: [21000, 4000], b: [22000, 4000] }, { id: "mark-b", revision: 1, levelId: level, a: [21500, 3500], b: [21500, 4500] });
  p = revise(p, q);
  p = defineBlock(p, { name: "Marker", ids: ["mark-a", "mark-b"], base: [21500, 4000], attributes: [] }, seq(["def-1", "inst-1"])).project;
  p = insertBlock(p, { definitionId: "def-1", levelId: level, at: [26000, 0], values: {} }, seq(["inst-2"])).project;
  p = addNote(p, { levelId: level, point: [4000, 2000], text: "Check the sill" });
  p = addNote(p, { levelId: level, point: [8000, 2000], text: "Check the sill" });
  return p;
}
const noteIds = (p: ArchitectProject) => (p.placedNotes ?? []).map((n) => n.id);
const distinct = (labels: string[]) => new Set(labels).size === labels.length;
const withoutLabels = (items: { label: string }[]) => items.map(({ label: _label, ...rest }) => rest);

test("an object that carries only its kind as a label is named by where it is", () => {
  const p = crowded();
  assert.equal(placedLabel(p, BATCH.circleB), "Reference circle at 21500, 1000, radius 450");
  assert.equal(placedLabel(p, BATCH.arcB), "Curve at 23000, 4000, radius 1500");
  assert.equal(placedLabel(p, "line-1"), "Reference line from 6000, -1800 to 6800, -1800");
  assert.equal(placedLabel(p, "poly-1"), "Polyline of 3 points from 500, -1500");
  assert.equal(placedLabel(p, "spline-1"), "Spline of 4 control points from 5000, 6500");
  assert.equal(placedLabel(p, BATCH.dimensionA), `Dimension of ${p.walls[4]!.name}, offset -900`);
  assert.equal(placedLabel(p, BATCH.freeB), "Free dimension from 12000, -1500 to 16000, -1500");
  assert.equal(placedLabel(p, "inst-1"), "Block Marker at 21500, 4000", "two instances of one block are told apart by where each is inserted");
  assert.equal(placedLabel(p, "inst-2"), "Block Marker at 26000, 0");
  const [first, second] = noteIds(p);
  assert.equal(placedLabel(p, first!), "Note Check the sill at 4000, 2000", "two notes with the same words are told apart by where each is placed");
  assert.equal(placedLabel(p, second!), "Note Check the sill at 8000, 2000");
});

test("an object that has a name of its own keeps the name the selection module gives it", () => {
  const p = crowded();
  const named = [...p.walls.map((w) => w.id), ...p.openings.map((o) => o.id), ...p.slabs.map((s) => s.id), ...p.roofs.map((r) => r.id), ...p.roomTags.map((t) => t.id), ...p.grids.map((g) => g.id), "section"];
  assert.ok(named.length > 12);
  for (const id of named) assert.equal(placedLabel(p, id), entityLabel(p, id), id);
  assert.equal(placedLabel(p, "not-in-the-design"), entityLabel(p, "not-in-the-design"), "an id the design does not hold is named as it always was, not by a failure");
});

test("a batch edit lists the four dimensions that read the same under four different names", () => {
  const p = crowded(), dimensions = p.dimensions.map((d) => d.id);
  const plain = previewEdit(p, dimensions, "dimension", "offset", -700);
  assert.equal(plain.items.filter((i) => i.label === "Dimension").length, 6, "as it was: six rows that only the id told apart");
  const named = namePreview(p, plain);
  assert.equal(named.items.length, 6);
  assert.ok(distinct(named.items.map((i) => i.label)), named.items.map((i) => i.label).join(" | "));
  const at650 = named.items.filter((i) => i.detail === "offset -650 → -700");
  assert.equal(at650.length, 4, "four rows that said the same thing");
  assert.deepEqual(at650.map((i) => i.label), p.dimensions.filter((d) => d.offset === -650).map((d) => `Dimension of ${p.walls.find((w) => w.id === d.wallId)!.name}, offset -650`), "each names its wall");
});

test("a batch delete lists every object by where it is, however many of a kind there are", () => {
  const p = crowded();
  const everything = [...p.dimensions.map((d) => d.id), ...p.freeDimensions!.map((d) => d.id), BATCH.circleA, BATCH.circleB, "line-1", "poly-1", "spline-1", "inst-1", "inst-2", ...noteIds(p)];
  const named = namePreview(p, previewDelete(p, everything));
  assert.ok(named.items.length >= everything.length);
  const byKind = new Map<string, string[]>();
  for (const i of named.items) byKind.set(i.kind, [...(byKind.get(i.kind) ?? []), i.label]);
  for (const [kind, labels] of byKind) assert.ok(distinct(labels), `${kind}: ${labels.join(" | ")}`);
  const labels = named.items.map((i) => i.label);
  for (const expected of ["Reference circle at 20000, 1000, radius 300", "Block Marker at 26000, 0", "Note Check the sill at 8000, 2000", "Free dimension from 12000, -1500 to 16000, -1500"]) assert.ok(labels.includes(expected), expected);
});

test("a copy lists the objects it adds by where the copies are, not four rows of 'Reference circle added'", () => {
  const p = crowded();
  const copy = copySelection(p, [BATCH.circleA, BATCH.circleB], { kind: "line", dx: 0, dy: 3000, copies: 2 });
  assert.equal(copy.refusal, null);
  const plain = previewDraft(p, copy.draft, copy.notes);
  assert.equal(plain.items.length, 4);
  assert.ok(plain.items.every((i) => i.label === "Reference circle" && i.detail === "added"), "as it was");
  const named = namePreview(p, plain);
  assert.ok(distinct(named.items.map((i) => i.label)), named.items.map((i) => i.label).join(" | "));
  const where = copy.draft.circles.filter((c) => copy.created.includes(c.id)).map((c) => `Reference circle at ${c.center[0]}, ${c.center[1]}, radius ${c.radius}`).sort();
  assert.deepEqual(named.items.map((i) => i.label).sort(), where, "each copy is named by its own centre");
  assert.ok(named.items.every((i) => i.detail === "added"));
});

test("naming changes the labels and nothing else: ids, effects, details, the notes, the refusal and the draft are as they were", () => {
  const p = crowded();
  const plain = previewEdit(p, p.circles.map((c) => c.id), "circle", "radius", -5);
  assert.ok(plain.refusal, "the design refuses a negative radius");
  const named = namePreview(p, plain);
  assert.deepEqual(withoutLabels(named.items), withoutLabels(plain.items));
  assert.equal(named.refusal, plain.refusal);
  assert.deepEqual(named.notes, plain.notes);
  assert.strictEqual(named.draft, plain.draft);
  assert.ok(named.items.every((i) => i.label.startsWith("Reference circle at ")), "a refused change still lists what it would have changed, by where it is");
});

test("the preview that was given is not changed, and a preview of nothing stays nothing", () => {
  const p = crowded(), plain = previewDelete(p, ["line-1"]);
  const snapshot = JSON.stringify(plain);
  namePreview(p, plain);
  assert.equal(JSON.stringify(plain), snapshot);
  const none = namePreview(p, previewEdit(p, [BATCH.circleA], "circle", "radius", 300));
  assert.deepEqual(none.items, [], "the circle has that radius already");
});
