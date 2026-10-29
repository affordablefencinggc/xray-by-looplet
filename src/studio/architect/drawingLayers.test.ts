import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { demonstration, removeEntity, revise, validateProject, type ArchitectProject } from "./model.ts";
import {
  DEFAULT_LAYER_ID, addLayer, defaultLayer, describeLockedViolations, hiddenIds, isolateLayer, layerCounts, layerIdOf, layersOf, lockedIds, lockedViolations, moveToLayer, placeOnCurrentLayer, removeLayer,
  renameLayer, setLayerLocked, setLayerVisible, showAllLayers, withoutHidden, currentLayerOf, currentLayerWarning, layerRows, moveSelectionToLayer,
} from "./drawingLayers.ts";
import { primitives } from "./drawing.ts";
import { rooms } from "./geometry.ts";
import { designQuantitiesTable, openingScheduleTable } from "./designTables.ts";
import { idsOfKind, rectOf, selectInRect } from "./selection.ts";
import { snapPoint } from "./precision.ts";
import { copySelection } from "./transforms.ts";
import { describeArchitectChange } from "./editingFeedback.ts";
import { previewDraft } from "./batchEdit.ts";

/**
 * C-06: drawing layers. Hidden, locked and isolated layers keep every object where it is: what is on which layer is the same before and after, and what is computed from the design does not change.
 * (The wall's own `layers` are its material layers and are not touched by any of this.)
 */
const level = (p: ArchitectProject) => p.levels[0]!.id;
const wallNamed = (p: ArchitectProject, name: string) => p.walls.find((w) => w.name === name)!;
const openingTagged = (p: ArchitectProject, tag: string) => p.openings.find((o) => o.tag === tag)!;
/** Every stored object, as text: two designs hold the same objects when this is the same. */
const objects = (p: ArchitectProject) => JSON.stringify([p.walls, p.openings, p.slabs, p.roofs, p.lines, p.circles, p.arcs, p.grids, p.roomTags, p.dimensions, p.freeDimensions ?? []]);
/** The demonstration with one more layer, "Existing", holding Wall 1 and Wall 2 (the door D01 is on Wall 3 and the window W01 on Wall 1). */
function withExisting() {
  const demo = demonstration("c06");
  const { draft, layerId } = addLayer(demo, "Existing");
  let p = revise(demo, draft);
  p = revise(p, moveToLayer(p, [wallNamed(p, "Wall 1").id, wallNamed(p, "Wall 2").id], layerId));
  return { p, existing: layerId, demo };
}
const marksOf = (p: ArchitectProject, id: string) => primitives(p, level(p), "plan").filter((mark) => mark.id === id).length;

test("C-06: an earlier design has the one default layer implied, round-trips byte for byte, and a design that adds a layer and removes it again is stored as it was", () => {
  const demo = demonstration("c06-old"), text = JSON.stringify(demo);
  assert.equal(demo.drawingLayers, undefined);
  assert.equal(JSON.stringify(validateProject(JSON.parse(text))), text, "validating the saved text changes nothing");
  assert.deepEqual(layersOf(demo), [defaultLayer()]);
  assert.equal(hiddenIds(demo).size, 0);
  assert.equal(lockedIds(demo).size, 0);
  assert.ok(demo.walls.every((w) => layerIdOf(demo, w.id) === DEFAULT_LAYER_ID), "every object is on the default layer");
  const added = addLayer(demo, "Existing");
  assert.equal(added.draft.drawingLayers!.length, 2);
  assert.equal(JSON.stringify(removeLayer(added.draft, added.layerId)), text, "no table is stored when only the untouched default layer is left");
  assert.throws(() => renameLayer(demo, DEFAULT_LAYER_ID, "Base"), /default layer is always called General; it cannot be renamed/, "the default layer keeps its name, so a CAD file's General layer is always the default layer");
  const hidden = setLayerVisible(demo, DEFAULT_LAYER_ID, false);
  assert.equal(hidden.drawingLayers![0]!.visible, false, "hiding the default layer is a table worth storing");
});

test("C-06: a layer needs a name that no other layer has (without regard to case), at most 60 characters and at most 100 layers; the default layer cannot be deleted and a layer that holds objects cannot either", () => {
  const { p, existing } = withExisting();
  assert.throws(() => addLayer(p, "  existing "), /already exists/);
  assert.throws(() => addLayer(p, "general"), /already exists/, "the default layer's name is taken too");
  assert.throws(() => addLayer(p, "   "), /Give the layer a name/);
  assert.throws(() => addLayer(p, "x".repeat(61)), /at most 60/);
  assert.throws(() => renameLayer(p, existing, "General"), /already exists/);
  assert.equal(renameLayer(p, existing, "EXISTING").drawingLayers![1]!.name, "EXISTING", "a layer may be renamed to its own name in another case");
  assert.throws(() => removeLayer(p, DEFAULT_LAYER_ID), /default layer cannot be deleted/);
  assert.throws(() => removeLayer(p, existing), /holds 5 objects\. Move them to another layer first/, "Wall 1 and Wall 2, the window W01 on Wall 1 and the two dimensions the walls host");
  assert.throws(() => setLayerVisible(p, "nope", false), /not in the design/);
  let many = demonstration("c06-many");
  for (let i = 1; i < 100; i++) many = addLayer(many, `Layer ${i}`).draft;
  assert.equal(many.drawingLayers!.length, 100);
  assert.throws(() => addLayer(many, "One too many"), /at most 100 layers/);
});

test("C-06: an object is on the layer its record says; a door and a hosted dimension follow their wall until they are given a layer of their own", () => {
  const { p, existing } = withExisting();
  assert.equal(layerIdOf(p, wallNamed(p, "Wall 1").id), existing);
  assert.equal(layerIdOf(p, wallNamed(p, "Wall 3").id), DEFAULT_LAYER_ID);
  const window = openingTagged(p, "W01"), door = openingTagged(p, "D01");
  assert.equal(window.wallId, wallNamed(p, "Wall 1").id);
  assert.equal(window.layerId, undefined, "it stores nothing");
  assert.equal(layerIdOf(p, window.id), existing, "and follows Wall 1 to Existing");
  assert.equal(layerIdOf(p, door.id), DEFAULT_LAYER_ID, "D01 is on Wall 3, which is on the default layer");
  assert.equal(layerIdOf(p, p.dimensions.find((d) => d.wallId === wallNamed(p, "Wall 1").id)!.id), existing, "a dimension hosted by Wall 1 follows it too");
  // Given a layer of its own, the window stays where it was put when its wall moves layers.
  const back = revise(p, moveToLayer(p, [window.id], DEFAULT_LAYER_ID));
  assert.equal(openingTagged(back, "W01").layerId, DEFAULT_LAYER_ID, "on the default layer although its wall is elsewhere: stored explicitly");
  assert.equal(layerIdOf(back, window.id), DEFAULT_LAYER_ID);
  const alongside = revise(back, moveToLayer(back, [window.id], existing));
  assert.equal(openingTagged(alongside, "W01").layerId, undefined, "put on its wall's layer, it stores nothing again");
  assert.equal(layerCounts(p).get(existing), 5, "Wall 1, Wall 2, W01 and the two dimensions hosted by the walls");
  assert.equal([...layerCounts(p).values()].reduce((a, b) => a + b, 0), p.walls.length + p.openings.length + p.slabs.length + p.roofs.length + p.grids.length + p.roomTags.length + p.dimensions.length, "every object is counted once");
  // Moving a wall to the default layer stores none and its windows follow it.
  const home = revise(p, moveToLayer(p, [wallNamed(p, "Wall 1").id], DEFAULT_LAYER_ID));
  assert.equal(wallNamed(home, "Wall 1").layerId, undefined);
  assert.equal(layerIdOf(home, window.id), DEFAULT_LAYER_ID);
});

test("C-06: hiding, showing, locking, unlocking, isolating and renaming a layer change no object: every record is byte for byte what it was, and so is every layer id", () => {
  let { p, existing } = withExisting();
  const before = objects(p), ids = JSON.stringify([...p.walls.map((w) => layerIdOf(p, w.id)), ...p.openings.map((o) => layerIdOf(p, o.id))]);
  const steps: ((q: ArchitectProject) => ArchitectProject)[] = [
    (q) => setLayerVisible(q, existing, false), (q) => setLayerVisible(q, existing, true), (q) => setLayerLocked(q, existing, true), (q) => setLayerLocked(q, existing, false),
    (q) => isolateLayer(q, existing), (q) => showAllLayers(q), (q) => renameLayer(q, existing, "Existing work"), (q) => setLayerVisible(q, DEFAULT_LAYER_ID, false), (q) => showAllLayers(q),
  ];
  for (const [i, step] of steps.entries()) {
    p = revise(p, step(p));
    assert.equal(objects(p), before, `after step ${i + 1} no object has changed`);
    assert.equal(JSON.stringify([...p.walls.map((w) => layerIdOf(p, w.id)), ...p.openings.map((o) => layerIdOf(p, o.id))]), ids, `and each is on the layer it was on (step ${i + 1})`);
  }
  assert.equal(p.walls.every((w) => w.revision === 1 || w.name === "Wall 1" || w.name === "Wall 2"), true, "no object's revision number moved either");
});

test("C-06: the plan does not draw what is on a hidden layer, and nothing that is computed from the design changes: rooms, quantities and the schedule are the same", () => {
  const { p, existing } = withExisting();
  const hiddenDesign = revise(p, setLayerVisible(p, existing, false));
  const wall1 = wallNamed(p, "Wall 1"), window = openingTagged(p, "W01"), wall3 = wallNamed(p, "Wall 3");
  assert.ok(marksOf(p, wall1.id) > 0 && marksOf(p, window.id) > 0, "drawn while the layer is shown");
  assert.equal(marksOf(hiddenDesign, wall1.id), 0, "Wall 1's marks are gone");
  assert.equal(marksOf(hiddenDesign, window.id), 0, "and so are the marks of the window on it");
  assert.equal(marksOf(hiddenDesign, wall3.id), marksOf(p, wall3.id), "Wall 3 is drawn exactly as before");
  const others = (q: ArchitectProject) => primitives(q, level(q), "plan").filter((m) => ![wall1.id, wallNamed(q, "Wall 2").id, window.id, ...q.dimensions.filter((d) => d.wallId === wall1.id || d.wallId === wallNamed(q, "Wall 2").id).map((d) => d.id)].includes(m.id ?? "")).length;
  assert.equal(others(hiddenDesign), others(p), "everything not on the layer is drawn the same");
  assert.equal(rooms(hiddenDesign, level(p)).length, rooms(p, level(p)).length, "the closed rooms are worked out from every wall, drawn or not");
  assert.deepEqual(designQuantitiesTable(hiddenDesign), designQuantitiesTable(p), "the quantities do not change");
  assert.deepEqual(openingScheduleTable(hiddenDesign), openingScheduleTable(p), "nor does the door and window schedule");
  // The schedule view lists what the design holds.
  assert.equal(primitives(hiddenDesign, level(p), "schedule").length, primitives(p, level(p), "schedule").length);
  // A window given its own layer stays drawn when its wall is hidden.
  const own = revise(p, moveToLayer(p, [window.id], DEFAULT_LAYER_ID));
  assert.ok(marksOf(revise(own, setLayerVisible(own, existing, false)), window.id) > 0, "the window on the default layer is still drawn");
  // Room tags are on layers too.
  const tag = p.roomTags[0]!, tagsLayer = addLayer(p, "Rooms");
  const hiddenTags = revise(p, setLayerVisible(moveToLayer(tagsLayer.draft, p.roomTags.map((t) => t.id), tagsLayer.layerId), tagsLayer.layerId, false));
  assert.equal(marksOf(hiddenTags, tag.id), 0, "a hidden room tag's label is not drawn");
  assert.equal(rooms(hiddenTags, level(p)).length, rooms(p, level(p)).length);
});

test("C-06: isolate shows one layer and hides the rest, show all puts every layer back, and the locks are left as they were", () => {
  const { p, existing } = withExisting();
  const two = addLayer(p, "New work"), q = revise(p, two.draft);
  const locked = revise(q, setLayerLocked(q, two.layerId, true));
  const isolated = revise(locked, isolateLayer(locked, existing));
  assert.deepEqual(isolated.drawingLayers!.map((l) => [l.name, l.visible, l.locked]), [["General", false, false], ["Existing", true, false], ["New work", false, true]]);
  const visible = new Set(primitives(isolated, level(p), "plan").map((m) => m.id).filter(Boolean));
  assert.ok(visible.has(wallNamed(isolated, "Wall 1").id) && !visible.has(wallNamed(isolated, "Wall 3").id), "only the isolated layer's objects are drawn");
  assert.equal(hiddenIds(isolated).has(wallNamed(isolated, "Wall 3").id), true);
  const all = revise(isolated, showAllLayers(isolated));
  assert.deepEqual(all.drawingLayers!.map((l) => [l.name, l.visible, l.locked]), [["General", true, false], ["Existing", true, false], ["New work", true, true]]);
  assert.equal(hiddenIds(all).size, 0);
  assert.equal(objects(all), objects(p), "no object moved through any of it");
});

test("C-06: the marquee, a click and Select all of a kind do not take what is on a hidden layer, and a locked object is still taken; snaps do not land on a hidden wall", () => {
  const { p, existing } = withExisting();
  const wall1 = wallNamed(p, "Wall 1"), everything = rectOf([-2000, -2000], [11000, 8000]);
  const hidden = revise(p, setLayerVisible(p, existing, false));
  assert.ok(selectInRect(p, level(p), everything, "crossing").includes(wall1.id));
  assert.ok(!selectInRect(hidden, level(hidden), everything, "crossing").includes(wall1.id), "a crossing marquee over everything leaves out the hidden wall");
  assert.ok(!selectInRect(hidden, level(hidden), everything, "window").includes(openingTagged(hidden, "W01").id), "and the window on it");
  assert.ok(selectInRect(hidden, level(hidden), everything, "window").includes(wallNamed(hidden, "Wall 3").id), "but takes what is drawn");
  assert.ok(idsOfKind(p, "wall", level(p)).includes(wall1.id));
  assert.ok(!idsOfKind(hidden, "wall", level(hidden)).includes(wall1.id), "Select all of a kind skips it");
  const locked = revise(p, setLayerLocked(p, existing, true));
  assert.ok(selectInRect(locked, level(locked), everything, "crossing").includes(wall1.id), "a locked wall is drawn and can be selected");
  assert.ok(idsOfKind(locked, "wall", level(locked)).includes(wall1.id));
  // Snaps: the source the plan snaps to has nothing from the hidden layer.
  assert.equal(withoutHidden(hidden).walls.some((w) => w.id === wall1.id), false);
  assert.equal(withoutHidden(p), p, "with nothing hidden it is the design itself");
  // (9000, 0) is the end of Wall 1 and the start of Wall 2, which are both on Existing, and no other wall is near it.
  const corner = wall1.b, on = snapPoint([corner[0] + 10, corner[1] + 10], p, level(p), 50, ["endpoint"]), off = snapPoint([corner[0] + 10, corner[1] + 10], withoutHidden(hidden), level(p), 50, ["endpoint"]);
  assert.deepEqual([on.kind, on.point], ["endpoint", corner], "the corner snaps while its walls are drawn");
  assert.equal(off.kind, null, "and does not once they are hidden");
});

test("C-06: an object on a locked layer cannot be changed, moved to another layer or deleted, the refusal names the object and the layer, and nothing else is refused", () => {
  const { p, existing } = withExisting();
  const locked = revise(p, setLayerLocked(p, existing, true)), wall1 = wallNamed(locked, "Wall 1"), wall3 = wallNamed(locked, "Wall 3");
  const edited = (q: ArchitectProject, name: string, height: number) => { const d = structuredClone(q); wallNamed(d, name).height = height; return d; };
  assert.throws(() => revise(locked, edited(locked, "Wall 1", 2900)), /Wall 1 is on the locked layer "Existing", so it cannot be changed\. Unlock the layer first\./);
  assert.throws(() => removeEntity(locked, wall1.id), /3 objects are on the locked layer "Existing" and cannot be changed or deleted: Wall 1, W01, Dimension\. Unlock it first\./, "deleting Wall 1 would delete the window and the dimension it hosts, which are on the locked layer with it");
  assert.throws(() => removeEntity(locked, wallNamed(locked, "Wall 2").id), /Wall 2, Dimension\./);
  assert.throws(() => revise(locked, moveToLayer(locked, [wall1.id], DEFAULT_LAYER_ID)), /cannot be changed/, "taking an object off a locked layer is a change to it");
  assert.doesNotThrow(() => revise(locked, edited(locked, "Wall 3", 2900)), "an object on an unlocked layer is edited as before");
  assert.doesNotThrow(() => removeEntity(locked, openingTagged(locked, "D01").id), "and deleted");
  // A delete that would take a locked object with it is refused: the window W01 follows Wall 1, which is locked; and a window on its own locked layer goes with its host.
  const windowAway = revise(p, moveToLayer(p, [openingTagged(p, "W01").id], DEFAULT_LAYER_ID));
  const lockedDefault = revise(windowAway, setLayerLocked(windowAway, DEFAULT_LAYER_ID, true));
  assert.throws(() => removeEntity(lockedDefault, wallNamed(lockedDefault, "Wall 1").id), /W01 is on the locked layer "General", so it cannot be deleted/, "Wall 1 is on an unlocked layer, but deleting it would delete the window on the locked one");
  // Adding to a locked layer is refused; so is a copy on one.
  const draft = structuredClone(locked);
  draft.lines.push({ id: randomUUID(), revision: 1, levelId: level(locked), a: [0, 0], b: [1000, 0], layerId: existing });
  assert.throws(() => revise(locked, draft), /The layer "Existing" is locked, so nothing can be added to it/);
  // Several objects: counted and named.
  const two = structuredClone(locked);
  wallNamed(two, "Wall 1").height = 2900; wallNamed(two, "Wall 2").height = 2900;
  assert.throws(() => revise(locked, two), /2 objects are on the locked layer "Existing" and cannot be changed or deleted: Wall 1, Wall 2\. Unlock it first\./);
  // The table itself is not an object: locking, unlocking and renaming are allowed whatever is locked.
  assert.doesNotThrow(() => revise(locked, setLayerLocked(locked, existing, false)));
  assert.doesNotThrow(() => revise(locked, renameLayer(locked, existing, "Retained")));
  // Undo and redo put an earlier state back whatever the layers say now: the same change that is refused above goes through with ignoreLocks.
  assert.doesNotThrow(() => revise(locked, edited(locked, "Wall 1", 2900), { ignoreLocks: true }), "undo and redo are not refused by a lock");
  assert.equal(revise(locked, edited(locked, "Wall 1", 2900), { ignoreLocks: true }).walls.find((w) => w.id === wall1.id)!.height, 2900);
  // Undo and redo put an earlier state back whatever the layers say now.
  const restored = revise(locked, p, { ignoreLocks: true });
  assert.equal(objects(restored), objects(p));
  const refused = lockedViolations(locked, edited(locked, "Wall 1", 2900));
  assert.deepEqual(refused.map((r) => [r.label, r.layerName, r.what]), [["Wall 1", "Existing", "changed"]]);
  assert.equal(describeLockedViolations([]), "");
  assert.equal(wall3.layerId, undefined);
});

test("C-06: validation refuses a layer id that is not in the table, a table without the default layer, a repeated id or name; objects keep their layer id through save and reload", () => {
  const { p, existing } = withExisting();
  const stale = structuredClone(p);
  stale.lines.push({ id: randomUUID(), revision: 1, levelId: level(p), a: [0, 0], b: [500, 0], layerId: "no-such-layer" });
  assert.throws(() => validateProject(stale), /refers to a layer that is not in the design/);
  const noTable = structuredClone(demonstration("c06-no-table"));
  noTable.walls[0]!.layerId = existing;
  assert.throws(() => validateProject(noTable), /refers to a layer that is not in the design/, "a layer id with no table is refused");
  noTable.walls[0]!.layerId = DEFAULT_LAYER_ID;
  assert.doesNotThrow(() => validateProject(noTable), "the default layer is always there");
  const noDefault = structuredClone(p);
  noDefault.drawingLayers = noDefault.drawingLayers!.filter((l) => l.id !== DEFAULT_LAYER_ID);
  noDefault.walls.forEach((w) => delete w.layerId);
  noDefault.openings.forEach((o) => delete o.layerId);
  assert.throws(() => validateProject(noDefault), /must include the default layer/);
  const sameId = structuredClone(p);
  sameId.drawingLayers!.push({ ...sameId.drawingLayers![1]!, name: "Other" });
  assert.throws(() => validateProject(sameId), /identities must be unique/);
  const sameName = structuredClone(p);
  sameName.drawingLayers!.push({ id: "another", name: " EXISTING ", visible: true, locked: false });
  assert.throws(() => validateProject(sameName), /names must be unique/);
  const extra = structuredClone(p) as unknown as { drawingLayers: Record<string, unknown>[] };
  extra.drawingLayers[1]!.colour = "red";
  assert.throws(() => validateProject(extra), Error, "no unknown field");
  const reloaded = validateProject(JSON.parse(JSON.stringify(p)));
  assert.equal(JSON.stringify(reloaded), JSON.stringify(p), "a design with layers round-trips byte for byte");
  assert.equal(layerIdOf(reloaded, wallNamed(reloaded, "Wall 1").id), existing);
});

test("C-06: objects drawn with the tools go on the current layer, doors and hosted dimensions follow their wall, and a copy keeps the layer of what it was copied from", () => {
  const { p, existing } = withExisting();
  const draft = structuredClone(p), line = { id: randomUUID(), revision: 1, levelId: level(p), a: [0, 0] as [number, number], b: [2000, 0] as [number, number] };
  draft.lines.push(line);
  const newWall = { ...structuredClone(wallNamed(p, "Wall 3")), id: randomUUID(), name: "Wall 6" };
  draft.walls.push(newWall);
  const door = { ...structuredClone(openingTagged(p, "D01")), id: randomUUID(), tag: "D09", wallId: newWall.id, offset: 1500 };
  draft.openings.push(door);
  const placed = placeOnCurrentLayer(p, draft, existing);
  assert.equal(placed.lines.at(-1)!.layerId, existing, "a new reference line");
  assert.equal(placed.walls.find((w) => w.name === "Wall 6")!.layerId, existing, "a new wall");
  assert.equal(placed.openings.find((o) => o.tag === "D09")!.layerId, undefined, "a door follows its wall");
  assert.equal(draft.lines.at(-1)!.layerId, undefined, "the draft that was given is not changed");
  const explicit = structuredClone(draft);
  explicit.lines.at(-1)!.layerId = DEFAULT_LAYER_ID;
  assert.equal(placeOnCurrentLayer(p, explicit, existing).lines.at(-1)!.layerId, DEFAULT_LAYER_ID, "an object that carries a layer keeps it");
  assert.equal(placeOnCurrentLayer(p, draft, DEFAULT_LAYER_ID), draft, "with the default layer current nothing is stamped");
  assert.equal(placeOnCurrentLayer(p, draft, "gone"), draft, "nor with a layer that is not in the design");
  // Objects that were already there are not moved by it.
  assert.equal(wallNamed(placeOnCurrentLayer(p, draft, existing), "Wall 3").layerId, undefined);
  // A copy (C-08) carries its original's layer.
  const copied = copySelection(p, [wallNamed(p, "Wall 1").id, wallNamed(p, "Wall 3").id], { kind: "line", dx: 0, dy: 8000, copies: 1 });
  assert.equal(copied.refusal, null);
  const names = new Map(copied.draft.walls.filter((w) => !p.walls.some((o) => o.id === w.id)).map((w) => [w.name, w]));
  assert.equal([...names.values()].find((w) => w.a[1] === 8000 && w.b[1] === 8000 && w.layerId === existing) !== undefined, true, "the copy of Wall 1 is on Existing");
  assert.equal([...names.values()].filter((w) => w.layerId === undefined).length, 1, "and the copy of Wall 3 on the default layer");
  const windowCopy = copied.draft.openings.find((o) => !p.openings.some((q) => q.id === o.id) && o.tag.startsWith("W"))!;
  assert.equal(layerIdOf(copied.draft, windowCopy.id), existing, "the window copy follows the wall copy to Existing");
});

test("C-06: a layer change is worded for undo and for the preview: 'change layers' when only the table changed, and a move to a layer names both layers", () => {
  const { p, existing } = withExisting();
  assert.equal(describeArchitectChange(p, revise(p, setLayerVisible(p, existing, false))), "change layers");
  assert.equal(describeArchitectChange(p, revise(p, setLayerLocked(p, existing, true))), "change layers");
  const preview = previewDraft(p, moveToLayer(p, [wallNamed(p, "Wall 3").id], existing));
  assert.equal(preview.refusal, null);
  assert.deepEqual(preview.items.map((i) => [i.label, i.effect, i.detail]), [["Wall 3", "changed", 'layer "General" → "Existing"']]);
  const locked = revise(p, setLayerLocked(p, existing, true));
  const refused = previewDraft(locked, moveToLayer(locked, [wallNamed(p, "Wall 1").id], DEFAULT_LAYER_ID));
  assert.match(refused.refusal ?? "", /Wall 1 is on the locked layer "Existing"/, "the preview says why a batch edit is refused");
});

test("C-06: the layers panel's rows count what each layer holds and what is selected on it, a hidden or locked current layer is warned about, and a move says how many objects changed layer", () => {
  const { p, existing } = withExisting(), wall1 = wallNamed(p, "Wall 1"), wall3 = wallNamed(p, "Wall 3"), door = openingTagged(p, "D01");
  const total = [...layerCounts(p).values()].reduce((a, b) => a + b, 0);
  const rows = layerRows(p, [wall1.id, wall3.id, "section", "not-an-object"], existing);
  assert.deepEqual(rows.map((r) => [r.layer.name, r.objects, r.selected, r.current, r.isolated]), [["General", total - 5, 1, false, false], ["Existing", 5, 1, true, false]], "Wall 1 is on Existing, Wall 3 on General, and the section line and an id that is no object are not counted");
  assert.equal(currentLayerOf(p, "deleted-layer"), DEFAULT_LAYER_ID, "a layer that is gone falls back to the default layer");
  assert.equal(layerRows(p, [], "deleted-layer").find((r) => r.current)!.layer.id, DEFAULT_LAYER_ID);
  assert.deepEqual(layerRows(demonstration("none"), [], undefined).map((r) => [r.layer.name, r.current, r.isolated]), [["General", true, false]], "a design with no table shows its one default layer, and one layer is not isolated");

  const alone = isolateLayer(p, existing);
  assert.deepEqual(layerRows(alone, [], existing).map((r) => r.isolated), [false, true], "the only layer shown is the isolated one");
  assert.deepEqual(layerRows(showAllLayers(alone), [], existing).map((r) => r.isolated), [false, false], "show all ends the isolation");
  assert.deepEqual(layerRows(setLayerVisible(setLayerVisible(p, existing, false), DEFAULT_LAYER_ID, false), [], existing).map((r) => r.isolated), [false, false], "nothing shown is not isolation either");

  assert.equal(currentLayerWarning(p, existing), null);
  assert.match(currentLayerWarning(setLayerVisible(p, existing, false), existing)!, /going onto the hidden layer "Existing", so they will not show/);
  assert.match(currentLayerWarning(setLayerLocked(p, existing, true), existing)!, /current layer "Existing" is locked, so nothing can be added to it/);
  assert.match(currentLayerWarning(setLayerLocked(setLayerVisible(p, existing, false), existing, true), existing)!, /hidden layer/, "hidden is said first");

  const moved = moveSelectionToLayer(p, [wall3.id], existing);
  assert.ok(moved.moved >= 2, "Wall 3 and the door D01 that follows it");
  assert.equal(layerIdOf(moved.draft, wall3.id), existing);
  assert.equal(layerIdOf(moved.draft, door.id), existing, "the door follows its wall");
  assert.equal(moved.moved, layerCounts(moved.draft).get(existing)! - layerCounts(p).get(existing)!, "every object that changed layer is counted once");
  const again = moveSelectionToLayer(moved.draft, [wall3.id], existing);
  assert.equal(again.moved, 0, "they are there already");
  assert.equal(objects(again.draft), objects(moved.draft));
  const back = moveSelectionToLayer(p, [wall1.id], DEFAULT_LAYER_ID);
  assert.equal(back.draft.walls.find((w) => w.id === wall1.id)!.layerId, undefined, "the default layer is stored as no layer id");
  assert.equal(moveSelectionToLayer(p, ["section"], existing).moved, 0, "the section line has no layer of its own");
});
