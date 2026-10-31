import test from "node:test";
import assert from "node:assert/strict";
import { demonstration, validateProject, type ArchitectProject, type Point } from "./model.ts";
import { primitives } from "./drawing.ts";
import { addNote } from "./notes.ts";
import { ENTITY_KINDS, KIND_NAMES, collectionKey, describeSelection, designObjects, entityLabel, idsOfKind, idsOnLevel, kindOf, rectOf, selectInRect } from "./selection.ts";
import { copySelection, selectionCentre, transformSelection } from "./transforms.ts";
import { deleteSelection, previewDelete } from "./batchEdit.ts";
import { annotationHeading } from "./inspectorHeading.ts";
import { describeArchitectChange } from "./editingFeedback.ts";
import { addLayer, hiddenIds, layerIdOf, lockedViolations, moveToLayer, setLayerLocked, setLayerVisible, withoutHidden } from "./drawingLayers.ts";

// C-12 (a): a note is an object of the design like any other: it can be found, selected, moved, turned, scaled, copied (also to another level), put on a layer, deleted and named.
const ID = "00000000-0000-4000-8000-0000000000a1", LEADER_ID = "00000000-0000-4000-8000-0000000000a2";
const design = (): ArchitectProject => {
  const p = demonstration("job-c12-notes-integration"), level = p.levels[0].id;
  return {
    ...p,
    placedNotes: [
      { id: ID, revision: 1, levelId: level, point: [4500, -800], text: "Fire-rated wall\n60 min", heightMm: 3.5 },
      { id: LEADER_ID, revision: 1, levelId: level, point: [1000, 7000], text: "Bin store", leaderTo: [1000, 6200] },
    ],
  } as ArchitectProject;
};
const near = (a: Point, x: number, y: number) => Math.abs(a[0] - x) < 1e-6 && Math.abs(a[1] - y) < 1e-6;
const twoLevels = (): { p: ArchitectProject; first: string } => {
  const p = design(), first = "00000000-0000-4000-8000-0000000000b2";
  p.levels.push({ ...p.levels[0]!, id: first, name: "First floor", elevation: 2700 });
  return { p: validateProject(p), first };
};

test("a note is an object the selection knows: its kind, its words, its place in the Design objects list and on its level", () => {
  const p = design();
  assert.ok(ENTITY_KINDS.includes("note") && collectionKey("note") === "placedNotes");
  assert.deepEqual(KIND_NAMES.note, ["note", "notes"]);
  assert.equal(kindOf(p, ID), "note");
  assert.equal(entityLabel(p, ID), "Note Fire-rated wall", "named by its first line");
  assert.equal(entityLabel(p, LEADER_ID), "Note Bin store");
  assert.equal(describeSelection(p, [ID, LEADER_ID]), "2 notes");
  assert.equal(describeSelection(p, [ID]), "1 note");
  assert.deepEqual(designObjects(p).filter((o) => o.kind === "note").map((o) => o.id), [ID, LEADER_ID]);
  assert.ok(idsOnLevel(p, p.levels[0].id).includes(ID));
  assert.deepEqual(idsOfKind(p, "note", p.levels[0].id), [ID, LEADER_ID]);
  const { p: two, first } = twoLevels();
  assert.ok(!idsOnLevel(two, first).includes(ID), "not on another level");
  assert.equal(annotationHeading(p, ID), "Note");
});

test("a window over a note with no leader takes it by its text, and a window or a crossing takes a note with a leader by its leader", () => {
  const p = design(), level = p.levels[0].id;
  assert.deepEqual(selectInRect(p, level, rectOf([4000, -1200], [5000, -400]), "window"), [ID]);
  assert.deepEqual(selectInRect(p, level, rectOf([4000, 3000], [5000, 4000]), "window").filter((id) => id === ID), [], "a window elsewhere takes nothing of it");
  assert.deepEqual(selectInRect(p, level, rectOf([800, 6000], [1200, 7200]), "window"), [LEADER_ID], "the whole leader and its arrowhead are inside");
  assert.deepEqual(selectInRect(p, level, rectOf([900, 6500], [1100, 6700]), "window"), [], "part of the leader is not inside");
  assert.ok(selectInRect(p, level, rectOf([900, 6500], [1100, 6700]), "crossing").includes(LEADER_ID), "a crossing that touches the leader takes it");
  assert.ok(!selectInRect(p, level, rectOf([2000, 6500], [2200, 6700]), "crossing").includes(LEADER_ID), "a crossing that misses it does not");
});

test("a move carries a note's point and its leader's end; a quarter turn turns them about the point and the text stays level; a scale moves the points and keeps the letter height on paper", () => {
  const p = design();
  const moved = validateProject(transformSelection(p, [ID, LEADER_ID], { kind: "move", dx: 500, dy: 250 }).draft);
  assert.ok(near(moved.placedNotes![0]!.point, 5000, -550) && near(moved.placedNotes![1]!.point, 1500, 7250) && near(moved.placedNotes![1]!.leaderTo!, 1500, 6450));
  const turned = validateProject(transformSelection(p, [LEADER_ID], { kind: "rotate", about: [0, 0], degrees: 90 }).draft).placedNotes![1]!;
  assert.ok(near(turned.point, -7000, 1000) && near(turned.leaderTo!, -6200, 1000), JSON.stringify(turned));
  assert.equal(turned.text, "Bin store");
  const scaled = validateProject(transformSelection(p, [ID], { kind: "scale", about: [0, 0], factor: 2 }).draft).placedNotes![0]!;
  assert.ok(near(scaled.point, 9000, -1600));
  assert.equal(scaled.heightMm, 3.5, "the letters keep their size on paper");
  assert.equal(p.placedNotes![0]!.point[0], 4500, "the design given is not changed");
  assert.deepEqual(selectionCentre(p, [LEADER_ID]), [1000, 6600]);
});

test("a copy puts new notes at the steps with new ids, the same text and height and the leader carried along; the originals stay", () => {
  const p = design();
  const result = copySelection(p, [ID, LEADER_ID], { kind: "line", dx: 0, dy: 1500, copies: 2 });
  assert.equal(result.refusal, null);
  const q = validateProject(result.draft);
  assert.equal(q.placedNotes!.length, 6);
  assert.equal(result.created.length, 4);
  assert.equal(new Set(q.placedNotes!.map((e) => e.id)).size, 6);
  const copies = q.placedNotes!.slice(2);
  assert.ok(copies.every((c) => c.revision === 1 && !c.id.startsWith("00000000")));
  assert.ok(near(copies[0]!.point, 4500, 700) && near(copies[1]!.point, 1000, 8500) && near(copies[1]!.leaderTo!, 1000, 7700) && near(copies[2]!.point, 4500, 2200));
  assert.ok(copies[0]!.text === "Fire-rated wall\n60 min" && copies[0]!.heightMm === 3.5 && !("leaderTo" in copies[0]!));
  assert.deepEqual(q.placedNotes!.slice(0, 2), p.placedNotes);
});

test("a copy to another level puts the note on that level at the same place, and the preview counts it", () => {
  const { p, first } = twoLevels();
  const result = copySelection(p, [ID, LEADER_ID], { kind: "level", toLevelId: first, dx: 0, dy: 0 });
  assert.equal(result.refusal, null);
  const q = validateProject(result.draft);
  const onFirst = q.placedNotes!.filter((e) => e.levelId === first);
  assert.equal(onFirst.length, 2);
  assert.ok(near(onFirst[0]!.point, 4500, -800) && onFirst.every((e) => e.id !== ID && e.id !== LEADER_ID));
  const lonely = copySelection(p, [ID], { kind: "level", toLevelId: p.levels[0].id, dx: 0, dy: 0 });
  assert.match(lonely.refusal ?? "", /already on/, "the refusal for the level the note is already on");
  const primitivesOnFirst = primitives(q, first, "plan").filter((i) => i.kind === "text" && onFirst.some((e) => e.id === i.id));
  assert.equal(primitivesOnFirst.length, 3, "two lines and one line of text are drawn on the first floor");
});

test("a note can be put on a drawing layer; a hidden layer hides it from the plan and from selection; a locked layer refuses to change it", () => {
  const p = design();
  const { draft: withLayer, layerId } = addLayer(p, "Annotation");
  const moved = moveToLayer(withLayer, [ID], layerId);
  assert.equal(layerIdOf(moved, ID), layerId);
  assert.notEqual(layerIdOf(moved, LEADER_ID), layerId);
  const hidden = validateProject(setLayerVisible(moved, layerId, false));
  assert.ok(hiddenIds(hidden).has(ID) && !hiddenIds(hidden).has(LEADER_ID));
  assert.ok(!(withoutHidden(hidden).placedNotes ?? []).some((e) => e.id === ID), "the picks and snaps do not see it");
  assert.deepEqual(idsOfKind(hidden, "note", hidden.levels[0].id), [LEADER_ID], "Select all of a kind does not take it");
  const locked = validateProject(setLayerLocked(moved, layerId, true));
  const edited = structuredClone(locked);
  edited.placedNotes![0]!.text = "Changed";
  assert.deepEqual(lockedViolations(locked, edited).map((v) => [v.id, v.what, v.label]), [[ID, "changed", "Note"]]);
});

test("deleting a note removes it alone, the preview lists it as removed by its name, and the change is described in words", () => {
  const p = design();
  const q = deleteSelection(p, [ID]);
  assert.deepEqual((q.placedNotes ?? []).map((e) => e.id), [LEADER_ID]);
  assert.equal(q.walls.length, p.walls.length);
  const preview = previewDelete(p, [ID]);
  assert.deepEqual(preview.items.map((i) => [i.id, i.kind, i.effect, i.label]), [[ID, "note", "removed", "Note Fire-rated wall"]]);
  assert.match(describeArchitectChange(p, q), /note/i);
  assert.match(describeArchitectChange(q, p), /note/i);
});

test("adding a note through the module gives a design that every reader accepts and that the plan draws", () => {
  const p = demonstration("job-c12-notes-integration");
  const q = addNote(p, { levelId: p.levels[0].id, point: [2000, 2000], text: "Check on site", leaderTo: [3000, 3000], heightMm: 4 });
  assert.doesNotThrow(() => validateProject(JSON.parse(JSON.stringify(q))));
  const id = q.placedNotes![0]!.id;
  const marks = primitives(q, q.levels[0].id, "plan").filter((i) => i.id === id);
  assert.equal(marks.filter((m) => m.kind === "text").length, 1);
  assert.equal(marks.filter((m) => m.kind === "line").length, 3);
  assert.equal(kindOf(q, id), "note");
});
