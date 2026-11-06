import test from "node:test";
import assert from "node:assert/strict";
import { demonstration, removeEntity, revise, validateProject, type ArchitectProject, type Point } from "./model.ts";
import { drivenOutlines } from "./parameterSchema.ts";
import { addOffsetWall, addRectangleRoom, addRoomOutline, describeConstraint, releaseRoomOutline, removeConstraint, roomOf, setParameter } from "./parameters.ts";
import { deleteSelection } from "./batchEdit.ts";
import { transformSelection } from "./transforms.ts";
import { addLayer, moveToLayer, setLayerLocked } from "./drawingLayers.ts";

// C-11: a rectangle room can carry its floor slab and its roof. Their outline is the room's four corners (the rectangle the walls' centre lines make, as the demonstration's own slab and roof lie on its walls) and follows the room
// when a parameter changes, in the same step as the walls; eaves, pitches, thickness and material stay the slab's and the roof's own. A driven outline cannot be edited by its points.
let seq = 0;
const nid = () => `outline-${++seq}`;
const corners = (x: number, y: number, w: number, d: number): Point[] => [[x, y], [x + w, y], [x + w, y + d], [x, y + d]];
const slabOf = (p: ArchitectProject, id: string) => p.slabs.find((s) => s.id === id)!;
const roofOf = (p: ArchitectProject, id: string) => p.roofs.find((r) => r.id === id)!;
const without = <T extends object>(o: T, keys: string[]) => Object.fromEntries(Object.entries(o).filter(([k]) => !keys.includes(k)));

/** The demonstration (its own slab and roof on its own walls) with a 4000 x 3000 room at (20000, 0), its floor slab and its roof. */
function room() {
  const base = validateProject(demonstration("room-outlines")), level = base.levels[0]!.id;
  const made = addRectangleRoom(base, { levelId: level, origin: [20000, 0], widthName: "Width", width: 4000, depthName: "Depth", depth: 3000 }, nid);
  const withSlab = addRoomOutline(made.project, made.constraintId, "slab", nid);
  const withRoof = addRoomOutline(withSlab.project, made.constraintId, "roof", nid);
  return { base, p: withRoof.project, constraintId: made.constraintId, wallIds: made.wallIds, slabId: withSlab.id, roofId: withRoof.id, level, bare: made.project };
}

test("a room's floor slab and roof are new objects lying on its four corners, with the drawing tools' own defaults, bound to the room", () => {
  const { p, base, slabId, roofId, constraintId, bare } = room();
  assert.deepEqual(slabOf(p, slabId).points, corners(20000, 0, 4000, 3000));
  assert.deepEqual(roofOf(p, roofId).points, corners(20000, 0, 4000, 3000));
  assert.deepEqual(without(slabOf(p, slabId), ["id", "revision", "points", "name", "levelId"]), { thickness: 150, offset: 0, material: "Concrete" }, "a slab as the Slab tool makes it");
  const roof = roofOf(p, roofId);
  assert.equal(roof.eaves, 450);
  assert.equal(roof.offset, p.levels[0]!.height, "up at the level's height, as the Roof tool puts it");
  assert.deepEqual(roof.edges, [0, 1, 2, 3].map(() => ({ pitch: 22.5, gable: false })));
  assert.equal(slabOf(p, slabId).name, "Slab 2", "named as the drawing tools name the next slab");
  assert.equal(roof.name, "Roof 2");
  const c = p.constraints![0]!;
  assert.ok(c.kind === "rectangle" && c.slabId === slabId && c.roofId === roofId);
  assert.equal(roomOf(p, slabId)?.id, constraintId);
  assert.equal(roomOf(p, roofId)?.id, constraintId);
  assert.equal(roomOf(p, "nothing"), undefined);
  assert.equal(describeConstraint(c), "a rectangle room: Width by Depth, with its floor slab and roof");
  assert.equal(describeConstraint(bare.constraints![0]!), "a rectangle room: Width by Depth", "a room with neither is described as before");
  assert.equal(p.slabs.length, base.slabs.length + 1);
  assert.equal(p.roofs.length, base.roofs.length + 1);
  assert.equal(base.constraints, undefined, "the design that was given is untouched");
});

test("a parameter change moves the walls, the slab and the roof together in one step, and leaves the rest of the slab and the roof as they were", () => {
  const { p, slabId, roofId, wallIds } = room();
  const wider = setParameter(p, "Width", 6000);
  assert.deepEqual(slabOf(wider, slabId).points, corners(20000, 0, 6000, 3000));
  assert.deepEqual(roofOf(wider, roofId).points, corners(20000, 0, 6000, 3000));
  assert.deepEqual(wider.walls.find((w) => w.id === wallIds[1])!.b, [26000, 3000], "the walls went with them");
  assert.deepEqual(without(slabOf(wider, slabId), ["points", "revision"]), without(slabOf(p, slabId), ["points", "revision"]), "thickness, material, name and level stay");
  assert.deepEqual(without(roofOf(wider, roofId), ["points", "revision"]), without(roofOf(p, roofId), ["points", "revision"]), "eaves, pitches, fascia and gutter stay");
  assert.equal(wider.revision, p.revision + 1, "one step");
  assert.equal(slabOf(wider, slabId).revision, slabOf(p, slabId).revision + 1);
  const deeper = setParameter(wider, "Depth", 2500);
  assert.deepEqual(slabOf(deeper, slabId).points, corners(20000, 0, 6000, 2500));
  assert.deepEqual(roofOf(deeper, roofId).points, corners(20000, 0, 6000, 2500));
  // The demonstration's own slab and roof, on its own walls, are none of this room's business.
  assert.deepEqual(deeper.slabs.find((s) => s.name === "Ground slab"), p.slabs.find((s) => s.name === "Ground slab"));
  assert.deepEqual(deeper.roofs.find((r) => r.name === "Main roof"), p.roofs.find((r) => r.name === "Main roof"));
  // And what drives the outline is the same arithmetic the solver gives (a second reading of the same corners).
  const solved = drivenOutlines(deeper);
  assert.deepEqual(solved.get(slabId)!.points, corners(20000, 0, 6000, 2500));
  assert.equal(solved.get(roofId)!.what, "roof");
});

test("a slab or roof outline edited by its points is refused in a sentence naming the parameters, and so is a move, a turn or a scale of it", () => {
  const { p, slabId, roofId } = room();
  const slabEdit = structuredClone(p);
  slabOf(slabEdit, slabId).points[2] = [24500, 3000];
  assert.throws(() => revise(p, slabEdit), /Slab 2 is driven by the parameters Width and Depth: its outline cannot be changed directly\. Change the parameter, or release the slab from the room to edit it freely\./);
  const roofEdit = structuredClone(p);
  roofOf(roofEdit, roofId).points[0] = [19000, 0];
  assert.throws(() => revise(p, roofEdit), /Roof 2 is driven by the parameters Width and Depth: its outline cannot be changed directly\. Change the parameter, or release the roof from the room to edit it freely\./);
  assert.throws(() => revise(p, transformSelection(p, [slabId], { kind: "move", dx: 500, dy: 0 }).draft), /Slab 2 is driven by the parameters Width and Depth/);
  assert.throws(() => revise(p, transformSelection(p, [roofId], { kind: "rotate", about: [20000, 0], degrees: 90 }).draft), /Roof 2 is driven by the parameters Width and Depth/);
  assert.throws(() => revise(p, transformSelection(p, [slabId], { kind: "scale", about: [20000, 0], factor: 2 }).draft), /Slab 2 is driven by/);
  assert.throws(() => revise(p, transformSelection(p, [...p.walls.map((w) => w.id), slabId, roofId], { kind: "move", dx: 100, dy: 0 }).draft), /is driven by the parameters Width and Depth/, "a whole selection that holds the room is refused as the walls alone are");
  assert.equal(slabOf(p, slabId).points[2]![0], 24000, "nothing was changed");
});

test("releasing the slab or roof gives an ordinary one that stays where it is, is free to edit and no longer follows; the other still does", () => {
  const { p, slabId, roofId, constraintId } = room();
  const released = releaseRoomOutline(p, constraintId, "slab");
  const c = released.constraints![0]!;
  assert.ok(c.kind === "rectangle" && c.slabId === undefined && c.roofId === roofId);
  assert.deepEqual(slabOf(released, slabId).points, corners(20000, 0, 4000, 3000), "where it was");
  const edited = structuredClone(released);
  slabOf(edited, slabId).points[2] = [24500, 3000];
  assert.deepEqual(slabOf(revise(released, edited), slabId).points[2], [24500, 3000], "free to edit");
  const wider = setParameter(released, "Width", 6000);
  assert.deepEqual(slabOf(wider, slabId).points, corners(20000, 0, 4000, 3000), "no longer follows");
  assert.deepEqual(roofOf(wider, roofId).points, corners(20000, 0, 6000, 3000), "the roof still does");
  assert.equal(describeConstraint(c), "a rectangle room: Width by Depth, with its roof");
  assert.throws(() => releaseRoomOutline(released, constraintId, "slab"), /This room has no floor slab to release\./);
  assert.throws(() => releaseRoomOutline(p, "nothing", "roof"), /That rectangle room is not in the design\./);
  const both = releaseRoomOutline(released, constraintId, "roof");
  assert.ok(both.constraints![0]!.kind === "rectangle" && both.constraints![0]!.roofId === undefined);
  assert.equal(describeConstraint(both.constraints![0]!), "a rectangle room: Width by Depth");
  // A released slab can be given back to the room: a new one on the corners, the old one left alone.
  const again = addRoomOutline(released, constraintId, "slab", nid);
  assert.notEqual(again.id, slabId);
  assert.equal(again.project.slabs.length, released.slabs.length + 1);
});

test("deleting the slab or the roof lets go of it and the room stays; deleting a wall removes the room's constraint and its slab and roof stay as ordinary ones", () => {
  const { p, slabId, roofId, wallIds } = room();
  for (const gone of [removeEntity(p, slabId), deleteSelection(p, [slabId])]) {
    const c = gone.constraints![0]!;
    assert.ok(c.kind === "rectangle" && c.slabId === undefined && c.roofId === roofId, "the room keeps its roof and has no slab");
    assert.equal(gone.slabs.some((s) => s.id === slabId), false);
    assert.deepEqual(roofOf(setParameter(gone, "Width", 5000), roofId).points, corners(20000, 0, 5000, 3000), "and the roof still follows");
  }
  for (const gone of [removeEntity(p, roofId), deleteSelection(p, [roofId])]) {
    const c = gone.constraints![0]!;
    assert.ok(c.kind === "rectangle" && c.roofId === undefined && c.slabId === slabId);
  }
  // Any other route that takes a slab or a roof out of a design (a draft edited by hand, an import) lets go of it the same way, when the draft is settled.
  const slabTaken = structuredClone(p);
  slabTaken.slabs = slabTaken.slabs.filter((s) => s.id !== slabId);
  const afterSlab = revise(p, slabTaken).constraints![0]!;
  assert.ok(afterSlab.kind === "rectangle" && afterSlab.slabId === undefined && afterSlab.roofId === roofId, "a slab taken out of a draft by hand is no longer named by its room");
  const roofTaken = structuredClone(p);
  roofTaken.roofs = roofTaken.roofs.filter((r) => r.id !== roofId);
  const afterRoof = revise(p, roofTaken).constraints![0]!;
  assert.ok(afterRoof.kind === "rectangle" && afterRoof.roofId === undefined && afterRoof.slabId === slabId, "and so is a roof");
  for (const gone of [removeEntity(p, wallIds[0]!), deleteSelection(p, [wallIds[2]!])]) {
    assert.equal(gone.constraints, undefined, "the room is gone");
    assert.deepEqual(slabOf(gone, slabId).points, corners(20000, 0, 4000, 3000), "its slab stays where it was");
    assert.deepEqual(roofOf(gone, roofId).points, corners(20000, 0, 4000, 3000));
    const edited = structuredClone(gone);
    slabOf(edited, slabId).points[2] = [24500, 3000];
    assert.doesNotThrow(() => revise(gone, edited), "an ordinary slab again");
  }
  const freed = removeConstraint(p, p.constraints![0]!.id);
  assert.equal(freed.constraints, undefined, "removing the constraint frees the slab and roof too");
  assert.deepEqual(roofOf(freed, roofId).points, corners(20000, 0, 4000, 3000));
});

test("a room has one floor slab and one roof, and the rules between records hold: its level, one room per outline, an outline that exists and lies on the corners", () => {
  const { p, constraintId, slabId, roofId, wallIds, level } = room();
  assert.throws(() => addRoomOutline(p, constraintId, "slab", nid), /This room already has its floor slab: release it first to give the room another\./);
  assert.throws(() => addRoomOutline(p, constraintId, "roof", nid), /already has its roof/);
  assert.throws(() => addRoomOutline(p, "nothing", "slab", nid), /That rectangle room is not in the design\./);
  const reread = (mutate: (q: ArchitectProject) => void) => { const q = JSON.parse(JSON.stringify(p)) as ArchitectProject; mutate(q); return () => validateProject(q); };
  assert.throws(reread((q) => { slabOf(q, slabId).points[1] = [24100, 0]; }), /Slab 2 is driven by the parameters Width and Depth: its outline cannot be changed directly/, "a stored slab that is not on the corners");
  assert.throws(reread((q) => { const r = roofOf(q, roofId); r.points.push([20000, 1000]); r.edges.push({ pitch: 22.5, gable: false }); }), /Roof 2 is driven by/, "or has another number of points (with an edge each, so the roof's own rule is met)");
  assert.throws(reread((q) => { const c = q.constraints![0]!; if (c.kind === "rectangle") c.slabId = "ghost"; }), /A rectangle room refers to a slab that is not in the design\./);
  assert.throws(reread((q) => { const c = q.constraints![0]!; if (c.kind === "rectangle") c.roofId = "ghost"; }), /refers to a roof that is not in the design\./);
  assert.throws(reread((q) => {
    q.levels.push({ id: "upstairs", name: "Upstairs", elevation: 3000, height: 2700 });
    slabOf(q, slabId).levelId = "upstairs";
  }), /Slab 2 is not on the level of the room that drives it\./);
  const second = addRectangleRoom(p, { levelId: level, origin: [30000, 0], widthName: "W2", width: 3000, depthName: "D2", depth: 2000 }, nid);
  const twoRooms = JSON.parse(JSON.stringify(second.project)) as ArchitectProject;
  const other = twoRooms.constraints!.find((c) => c.id === second.constraintId)!;
  if (other.kind === "rectangle") other.slabId = slabId;
  assert.throws(() => validateProject(twoRooms), /Slab 2 is driven by two rooms\./);
  void wallIds;
});

test("the binding survives the saved record, the JSON backup and a copy, and a design without slabs or roofs on its rooms is exactly what it was", () => {
  const { p, bare } = room();
  const reread = validateProject(JSON.parse(JSON.stringify(p)));
  assert.deepEqual(reread.constraints, p.constraints);
  assert.deepEqual(reread.slabs, p.slabs);
  assert.equal(JSON.stringify(validateProject(JSON.parse(JSON.stringify(bare)))), JSON.stringify(bare), "a room with neither slab nor roof reads back byte for byte");
  assert.equal(JSON.stringify(bare.constraints).includes("slabId"), false, "no empty field is written for a room without them");
  const plain = validateProject(demonstration("room-outlines-plain"));
  assert.equal(JSON.stringify(validateProject(JSON.parse(JSON.stringify(plain)))), JSON.stringify(plain));
});

test("a slab on a locked layer refuses the parameter change that would move it, naming the layer, and nothing changes; an offset wall from the room still follows", () => {
  const { p, slabId, roofId, wallIds } = room();
  const layered = addLayer(p, "Floors", nid);
  let q = revise(p, layered.draft);
  q = revise(q, moveToLayer(q, [slabId], layered.layerId));
  const locked = revise(q, setLayerLocked(q, layered.layerId, true));
  assert.throws(() => setParameter(locked, "Width", 6000), /Floors/);
  assert.deepEqual(slabOf(locked, slabId).points, corners(20000, 0, 4000, 3000), "the slab is where it was and so are the walls");
  assert.deepEqual(locked.walls.find((w) => w.id === wallIds[1])!.b, [24000, 3000]);
  // With the layer open again the room, its slab, its roof and an offset wall from one of its walls all follow together.
  const open = revise(locked, setLayerLocked(locked, layered.layerId, false));
  const withOffset = addOffsetWall(open, { baseWallId: wallIds[0]!, distanceName: "Gap", distance: 800, side: "left" }, nid);
  const wider = setParameter(withOffset.project, "Width", 7000);
  assert.deepEqual(slabOf(wider, slabId).points, corners(20000, 0, 7000, 3000));
  assert.deepEqual(roofOf(wider, roofId).points, corners(20000, 0, 7000, 3000));
  const off = wider.walls.find((w) => w.id === withOffset.wallId)!;
  assert.ok(Math.abs(Math.hypot(off.b[0] - off.a[0], off.b[1] - off.a[1]) - 7000) < 1e-6, "the offset wall is as long as its base wall now");
});
