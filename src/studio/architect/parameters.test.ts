import test from "node:test";
import assert from "node:assert/strict";
import { demonstration, removeEntity, revise, validateProject, type ArchitectProject, type Point } from "./model.ts";
import { addOffsetWall, addParameter, addRectangleRoom, constraintOn, deleteParameter, describeConstraint, parameterUse, removeConstraint, setParameter } from "./parameters.ts";
import { deleteSelection } from "./batchEdit.ts";
import { transformSelection } from "./transforms.ts";
import { describeArchitectChange } from "./editingFeedback.ts";

// C-11: named driving dimensions. A rectangle room and an offset wall are the two constrained cases; a parameter changed regenerates everything that depends on it in one step, and a driven wall cannot be edited by its ends.
let seq = 0;
const nid = () => `par-${++seq}`;
const near = (a: readonly number[], b: readonly number[], tol = 1e-6) => a.length === b.length && a.every((x, i) => Math.abs(x - b[i]!) <= tol);
const lengthOf = (w: { a: Point; b: Point }) => Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);

function room(width = 4200, depth = 3000) {
  const p = validateProject(demonstration("parameters"));
  const made = addRectangleRoom(p, { levelId: p.levels[0].id, origin: [20000, 1000], widthName: "Width", width, depthName: "Depth", depth }, nid);
  return { p: made.project, level: p.levels[0].id, ids: made.wallIds, constraintId: made.constraintId, before: p };
}
const wallsOf = (p: ArchitectProject, ids: string[]) => ids.map((id) => p.walls.find((w) => w.id === id)!);
const door = (wallId: string, offset: number, width = 900) => ({ id: nid(), revision: 1, wallId, tag: "D90", kind: "door" as const, offset, width, height: 2100, sill: 0, hinge: "left" as const, swing: "in" as const });

test("a rectangle room is four walls at the origin whose width and depth are the parameters, closed corner to corner", () => {
  const { p, ids, before } = room();
  const walls = wallsOf(p, ids);
  assert.deepEqual(p.parameters!.map((x) => [x.name, x.value]), [["Width", 4200], ["Depth", 3000]]);
  assert.ok(near(walls[0]!.a, [20000, 1000]) && near(walls[0]!.b, [24200, 1000]));
  assert.ok(near(walls[1]!.a, [24200, 1000]) && near(walls[1]!.b, [24200, 4000]));
  assert.ok(near(walls[2]!.a, [24200, 4000]) && near(walls[2]!.b, [20000, 4000]));
  assert.ok(near(walls[3]!.a, [20000, 4000]) && near(walls[3]!.b, [20000, 1000]));
  assert.equal(p.walls.length, before.walls.length + 4);
  assert.equal(p.constraints!.length, 1);
  assert.equal(constraintOn(p, ids[2]!)!.kind, "rectangle");
  assert.equal(describeConstraint(p.constraints![0]!), "a rectangle room: Width by Depth");
  assert.equal(new Set(walls.map((w) => w.name)).size, 4, "four different wall names");
});

test("changing a parameter regenerates every wall it drives in one step, keeps the doors where they are on their walls, and bumps only what changed", () => {
  const { p, ids } = room();
  const withDoor = validateProject({ ...p, openings: [...p.openings, door(ids[0]!, 1000)] });
  const wider = setParameter(withDoor, "Width", 5000);
  const walls = wallsOf(wider, ids);
  assert.ok(near(walls[0]!.b, [25000, 1000]) && near(walls[1]!.a, [25000, 1000]) && near(walls[1]!.b, [25000, 4000]));
  assert.ok(near(walls[2]!.a, [25000, 4000]) && near(walls[2]!.b, [20000, 4000]));
  assert.ok(near(walls[3]!.a, [20000, 4000]) && near(walls[3]!.b, [20000, 1000]), "the wall on the origin side does not move");
  assert.equal(lengthOf(walls[0]!), 5000);
  assert.equal(wider.openings.find((o) => o.tag === "D90")!.offset, 1000, "the door keeps its place along its wall");
  assert.ok(walls[1]!.revision > wallsOf(withDoor, ids)[1]!.revision, "a wall that moved has a new revision");
  assert.deepEqual(wider.parameters!.map((x) => [x.name, x.revision]), [["Width", 2], ["Depth", 1]], "the changed parameter has a new revision, the other keeps its own");
  assert.equal(wider.walls.find((w) => w.id === wider.walls[0].id)!.revision, withDoor.walls[0].revision, "a wall that no constraint drives is untouched");
  const deeper = setParameter(wider, "depth", 2000);
  assert.ok(near(wallsOf(deeper, ids)[2]!.a, [25000, 3000]) && lengthOf(wallsOf(deeper, ids)[1]!) === 2000, "a name is found without regard to case");
});

test("a change that would put a door outside its wall is refused in a sentence naming the door and the wall, and the design is untouched", () => {
  const { p, ids } = room();
  const withDoor = validateProject({ ...p, openings: [...p.openings, door(ids[0]!, 3500)] });
  assert.throws(() => setParameter(withDoor, "Width", 3000), /Making Width 3000 mm would put D90 outside .+: it needs the wall from 3050 mm to 3950 mm and the wall would be 3000 mm long\. Move or narrow D90 first\./);
  assert.equal(withDoor.parameters![0].value, 4200);
  assert.throws(() => setParameter(withDoor, "Nothing", 3000), /no parameter called Nothing/);
  assert.throws(() => setParameter(withDoor, "Width", 0), /Width must be a number of millimetres/);
  assert.throws(() => setParameter(withDoor, "Width", Number.NaN), /Width must be a number of millimetres/);
});

test("an offset wall runs parallel to its base wall at the distance a parameter gives, on its left or right as seen on the plan, with the same ends along it, and follows the base wall", () => {
  const p = validateProject(demonstration("offset"));
  const base = p.walls[0]!; // (0,0) -> (9000,0): looking east on the plan, left is up (y negative)
  base.height = 3100; // not the level's 2700 (a new wall's height), so taking the base wall's height can be seen
  const left = addOffsetWall(p, { baseWallId: base.id, distanceName: "Gap", distance: 1000, side: "left" }, nid);
  const wall = left.project.walls.find((w) => w.id === left.wallId)!;
  assert.ok(near(wall.a, [0, -1000]) && near(wall.b, [9000, -1000]));
  assert.equal(wall.height, base.height);
  assert.deepEqual(wall.layers.map((l) => l.name), base.layers.map((l) => l.name));
  assert.notEqual(wall.layers[0].id, base.layers[0].id, "its layers are its own");
  const right = addOffsetWall(left.project, { baseWallId: base.id, distanceName: "Gap", distance: 1, side: "right" }, nid);
  const other = right.project.walls.find((w) => w.id === right.wallId)!;
  assert.ok(near(other.a, [0, 1000]) && near(other.b, [9000, 1000]), "the parameter Gap is shared: its value, not the 1 given, is used");
  assert.equal(right.project.parameters!.length, 1);
  // Gap changed: both follow.
  const wider = setParameter(right.project, "Gap", 1500);
  assert.ok(near(wider.walls.find((w) => w.id === left.wallId)!.a, [0, -1500]) && near(wider.walls.find((w) => w.id === right.wallId)!.b, [9000, 1500]));
  // The base wall is moved by its own ends: the offset walls follow it.
  const moved = structuredClone(wider);
  const baseMoved = moved.walls.find((w) => w.id === base.id)!;
  baseMoved.a = [0, 500]; baseMoved.b = [9500, 500];
  const settled = revise(wider, moved);
  assert.ok(near(settled.walls.find((w) => w.id === left.wallId)!.a, [0, -1000]) && near(settled.walls.find((w) => w.id === left.wallId)!.b, [9500, -1000]), "the offset wall follows its base wall");
  assert.ok(settled.walls.find((w) => w.id === left.wallId)!.revision > wider.walls.find((w) => w.id === left.wallId)!.revision);
});

test("an offset from a driven wall works out in dependency order, and a loop of offsets is refused", () => {
  const { p, ids } = room();
  const off = addOffsetWall(p, { baseWallId: ids[0]!, distanceName: "Skin", distance: 300, side: "right" }, nid);
  const wall = off.project.walls.find((w) => w.id === off.wallId)!;
  assert.ok(near(wall.a, [20000, 1300]) && near(wall.b, [24200, 1300]), "right of a wall running east is down the plan");
  const wider = setParameter(off.project, "Width", 6000);
  assert.ok(near(wider.walls.find((w) => w.id === off.wallId)!.b, [26000, 1300]), "the offset follows the room it is offset from");
  const looped = structuredClone(off.project);
  looped.constraints!.push({ id: "c-loop", revision: 1, kind: "offsetWall", levelId: looped.levels[0].id, baseWallId: off.wallId, wallId: ids[0]!, distanceParam: "Skin", side: "left" });
  assert.throws(() => validateProject(looped), /driven by two constraints/);
  const first = off.project, made = addOffsetWall(first, { baseWallId: off.wallId, distanceName: "Skin2", distance: 100, side: "right" }, nid), second = made.project;
  assert.ok(near(made.project.walls.find((w) => w.id === made.wallId)!.b, [24200, 1400]));
  const chained = setParameter(second, "Width", 6000);
  assert.ok(near(chained.walls.find((w) => w.id === off.wallId)!.b, [26000, 1300]) && near(chained.walls.find((w) => w.id === made.wallId)!.a, [20000, 1400]) && near(chained.walls.find((w) => w.id === made.wallId)!.b, [26000, 1400]), "an offset of an offset follows the room in the same step, worked out from where its base wall now is");
  const circle = structuredClone(second);
  const offsets = circle.constraints!.filter((c) => c.kind === "offsetWall") as Extract<(typeof circle.constraints & object)[number], { kind: "offsetWall" }>[];
  offsets[0]!.baseWallId = offsets[1]!.wallId;
  assert.throws(() => validateProject(circle), /circle/);
});

test("a driven wall cannot be edited by its ends: a move, a turn or a typed end is refused with the parameters named; removing the constraint frees it", () => {
  const { p, ids, constraintId } = room();
  const moved = transformSelection(p, [ids[0]!], { kind: "move", dx: 100, dy: 0 });
  assert.throws(() => revise(p, moved.draft), /is driven by the parameters Width and Depth: its ends cannot be changed directly\. Change the parameter, or remove the constraint/);
  const typed = structuredClone(p);
  typed.walls.find((w) => w.id === ids[1]!)!.b = [24200, 5000];
  assert.throws(() => revise(p, typed), /driven by the parameters Width and Depth/);
  const freed = removeConstraint(p, constraintId);
  assert.equal(freed.constraints, undefined, "no empty list is kept");
  assert.equal(freed.parameters!.length, 2, "the parameters stay");
  assert.ok(near(freed.walls.find((w) => w.id === ids[0]!)!.b, [24200, 1000]), "the walls stay where they were");
  const free = transformSelection(freed, [ids[0]!], { kind: "move", dx: 100, dy: 0 });
  assert.ok(near(revise(freed, free.draft).walls.find((w) => w.id === ids[0]!)!.a, [20100, 1000]));
  assert.throws(() => removeConstraint(freed, constraintId), /not in the design/);
});

test("a parameter is deleted only when no constraint uses it; deleting a driven wall takes its constraint and leaves the other walls as ordinary walls", () => {
  const { p, ids } = room();
  assert.equal(parameterUse(p, "Width"), 1);
  assert.throws(() => deleteParameter(p, "Width"), /Width drives 1 constraint: remove it first/);
  const extra = addParameter(p, "Spare", 123, nid);
  assert.equal(deleteParameter(extra, "spare").parameters!.length, 2);
  const gone = deleteSelection(p, [ids[0]!]);
  assert.equal(gone.constraints, undefined);
  const settled = revise(p, gone);
  assert.equal(settled.walls.filter((w) => ids.includes(w.id)).length, 3);
  assert.equal(removeEntity(p, ids[1]!).constraints, undefined);
  // Deleting the base wall of an offset takes the offset's constraint, not the offset wall.
  const plain = validateProject(demonstration("offset-delete"));
  const off = addOffsetWall(plain, { baseWallId: plain.walls[0]!.id, distanceName: "G", distance: 500, side: "left" }, nid);
  const without = removeEntity(off.project, plain.walls[0]!.id);
  assert.equal(without.constraints, undefined);
  assert.ok(without.walls.some((w) => w.id === off.wallId), "the offset wall stays, as an ordinary wall");
});

test("the rules refuse a name or value that cannot be a parameter, a repeated name, two rooms on one width name, and a stored design that does not match its constraint", () => {
  const p = validateProject(demonstration("rules"));
  assert.throws(() => addParameter(p, "1bad", 100), /not allowed/);
  assert.throws(() => addParameter(p, "A-B", 100), /not allowed/);
  assert.throws(() => addParameter(p, "Ok", 0), /millimetres/);
  assert.throws(() => addParameter(p, "Ok", 2_000_000), /millimetres/);
  const one = addParameter(p, "Ok", 100, nid);
  assert.throws(() => addParameter(one, "ok", 200), /already a parameter called ok/);
  assert.throws(() => addRectangleRoom(p, { levelId: p.levels[0].id, origin: [0, 0], widthName: "W", width: 1000, depthName: "w", depth: 1000 }), /two different parameters/);
  assert.throws(() => addRectangleRoom(p, { levelId: "nope", origin: [0, 0], widthName: "W", width: 1000, depthName: "D", depth: 1000 }), /Choose a level/);
  assert.throws(() => addOffsetWall(p, { baseWallId: "nope", distanceName: "G", distance: 100, side: "left" }), /Select the wall/);
  const { p: roomed } = room();
  const tampered = JSON.parse(JSON.stringify(roomed));
  const firstWall = (roomed.constraints![0] as { wallIds: string[] }).wallIds[0];
  tampered.walls.find((w: { id: string }) => w.id === firstWall).b = [24300, 1000];
  assert.throws(() => validateProject(tampered), /is driven by the parameters Width and Depth/);
  const missing = JSON.parse(JSON.stringify(roomed));
  missing.parameters = missing.parameters.filter((x: { name: string }) => x.name !== "Depth");
  assert.throws(() => validateProject(missing), /uses the parameter Depth, which is not in the design/);
  const dup = JSON.parse(JSON.stringify(roomed));
  dup.parameters.push({ id: "dup", revision: 1, name: "WIDTH", value: 5 });
  assert.throws(() => validateProject(dup), /Parameter names must be unique/);
  const extra = JSON.parse(JSON.stringify(roomed));
  extra.constraints[0].extra = 1;
  assert.throws(() => validateProject(extra));
});

test("a design with no parameters saves and reads back with neither key, and one with parameters reads back exactly", () => {
  const p = validateProject(demonstration("plain"));
  assert.equal("parameters" in p, false);
  assert.equal("constraints" in p, false);
  const { p: roomed } = room();
  assert.deepEqual(validateProject(JSON.parse(JSON.stringify(roomed))), roomed);
});

test("Undo names the steps: add constraint, remove constraint, change parameters", () => {
  const { p, constraintId, before } = room();
  assert.equal(describeArchitectChange(before, p), "add constraint");
  assert.equal(describeArchitectChange(p, setParameter(p, "Width", 5000)), "change parameters");
  assert.equal(describeArchitectChange(p, removeConstraint(p, constraintId)), "remove constraint");
  assert.equal(describeArchitectChange(p, addParameter(p, "Spare", 5, nid)), "change parameters");
});
