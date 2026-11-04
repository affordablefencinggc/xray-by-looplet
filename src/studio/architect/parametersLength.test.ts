import test from "node:test";
import assert from "node:assert/strict";
import { defaultLayers, demonstration, newWall, removeEntity, revise, validateProject, type ArchitectProject, type Point } from "./model.ts";
import { drivenWalls } from "./parameterSchema.ts";
import { addOffsetWall, addParameter, addRectangleRoom, addWallLength, constraintOn, deleteParameter, describeConstraint, parameterUse, removeConstraint, setParameter } from "./parameters.ts";
import { deleteSelection } from "./batchEdit.ts";
import { transformSelection } from "./transforms.ts";

// C-11: a parameter can drive the length of an existing wall (a driving dimension on the plan). The wall's start and its direction stay free (it can be moved or turned); only its length is the parameter's.
let seq = 0;
const nid = () => `len-${++seq}`;
const near = (a: readonly number[], b: readonly number[], tol = 1e-6) => a.length === b.length && a.every((x, i) => Math.abs(x - b[i]!) <= tol);
const lengthOf = (w: { a: Point; b: Point }) => Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
const door = (wallId: string, offset: number, width = 900) => ({ id: nid(), revision: 1, wallId, tag: "D90", kind: "door" as const, offset, width, height: 2100, sill: 0, hinge: "left" as const, swing: "in" as const });

/** The demonstration with one more wall, a 3-4-5 diagonal of length 5000 from (30000, 0), and a length parameter on it. */
function diagonal(length = 5000) {
  const p0 = validateProject(demonstration("wall-length")), level = p0.levels[0].id;
  const q = structuredClone(p0);
  const w = newWall(q, level, [30000, 0], [33000, 4000], defaultLayers());
  w.id = "diag";
  q.walls.push(w);
  const p = revise(p0, q);
  const made = addWallLength(p, { wallId: "diag", lengthName: "Run", length }, nid);
  return { p: made.project, base: p, level, constraintId: made.constraintId };
}
const wall = (p: ArchitectProject, id: string) => p.walls.find((w) => w.id === id)!;

test("a wall can be driven by a length parameter: its start and direction stay, its length is the parameter, and the parameter is a new one with the value given", () => {
  const { p, base } = diagonal(5000);
  assert.deepEqual(p.parameters!.map((x) => [x.name, x.value]), [["Run", 5000]]);
  assert.equal(p.constraints![0]!.kind, "wallLength");
  assert.ok(near(wall(p, "diag").a, [30000, 0]) && near(wall(p, "diag").b, [33000, 4000]), "already 5000 long: nothing moves");
  assert.equal(describeConstraint(p.constraints![0]!), "a wall length: Run");
  assert.equal(constraintOn(p, "diag")!.kind, "wallLength");
  assert.equal(base.constraints, undefined, "the design that was given is untouched");
  const longer = addWallLength(base, { wallId: "diag", lengthName: "Run", length: 6500 }, nid).project;
  assert.ok(near(wall(longer, "diag").a, [30000, 0]) && Math.abs(lengthOf(wall(longer, "diag")) - 6500) < 1e-6, "a different value gives the wall that length");
  assert.ok(near(wall(longer, "diag").b, [30000 + 3900, 5200]), "along the same direction (3-4-5)");
});

test("changing the parameter lengthens or shortens the wall along its own direction in one step, and an existing parameter is used as it stands", () => {
  const { p } = diagonal();
  const longer = setParameter(p, "Run", 10000);
  assert.ok(near(wall(longer, "diag").a, [30000, 0]) && near(wall(longer, "diag").b, [36000, 8000]));
  const shorter = setParameter(longer, "Run", 2500);
  assert.ok(near(wall(shorter, "diag").b, [31500, 2000]));
  assert.equal(longer.revision, p.revision + 1, "one step");
  assert.equal(wall(longer, "diag").revision, wall(p, "diag").revision + 1, "only the wall that changed is a revision on");
  const other = revise(p, (() => { const q = structuredClone(p); const w = newWall(q, p.levels[0].id, [40000, 0], [40000, 1000], defaultLayers()); w.id = "second"; q.walls.push(w); return q; })());
  const shared = addWallLength(other, { wallId: "second", lengthName: "run", length: 123 }, nid).project;
  assert.ok(Math.abs(lengthOf(wall(shared, "second")) - 5000) < 1e-6, "the existing Run (any case) is used as it stands, not the value given");
  assert.equal(shared.parameters!.length, 1);
  assert.equal(parameterUse(shared, "Run"), 2);
});

test("the wall can still be moved and turned, but a typed end, a drag of an end or a scale that changes its length is refused with the parameter named", () => {
  const { p } = diagonal();
  const moved = transformSelection(p, ["diag"], { kind: "move", dx: 250, dy: -100 });
  const after = revise(p, moved.draft);
  assert.ok(near(wall(after, "diag").a, [30250, -100]) && Math.abs(lengthOf(wall(after, "diag")) - 5000) < 1e-6, "moved with its length kept");
  const turned = revise(p, transformSelection(p, ["diag"], { kind: "rotate", about: [30000, 0], degrees: 90 }).draft);
  assert.ok(Math.abs(lengthOf(wall(turned, "diag")) - 5000) < 1e-6 && !near(wall(turned, "diag").b, wall(p, "diag").b), "turned with its length kept");
  const longerTurned = wall(setParameter(turned, "Run", 6000), "diag");
  assert.ok(near(longerTurned.a, wall(turned, "diag").a) && Math.abs(lengthOf(longerTurned) - 6000) < 1e-6, "after the turn the parameter still lengthens it along its new direction");
  const typed = structuredClone(p);
  wall(typed, "diag").b = [33000, 5000];
  assert.throws(() => revise(p, typed), /is driven by the wall length Run: its length cannot be changed directly\. Change the parameter, or remove the constraint/);
  assert.throws(() => revise(p, transformSelection(p, ["diag"], { kind: "scale", about: [30000, 0], factor: 2 }).draft), /driven by the wall length Run/);
});

test("a wall driven by length and an offset wall from it: the offset wall follows when the parameter changes, whatever order the constraints are stored in", () => {
  const { p } = diagonal();
  const withOffset = addOffsetWall(p, { baseWallId: "diag", distanceName: "Gap", distance: 800, side: "left" }, nid);
  const reordered = structuredClone(withOffset.project);
  reordered.constraints!.reverse();
  const checked = validateProject(reordered);
  const changed = setParameter(checked, "Run", 7500);
  const off = wall(changed, withOffset.wallId);
  assert.ok(Math.abs(lengthOf(off) - 7500) < 1e-6, "the offset wall is as long as its base wall now");
  assert.ok(near(off.a, [30640, -480], 1e-6) && near(off.b, [35140, 5520], 1e-6), "800 mm to the left of the base wall, which now ends at (34500, 6000)");
});

test("a window that would no longer sit inside the shortened wall refuses the change in a sentence naming it", () => {
  const { p } = diagonal();
  const withDoor = validateProject({ ...p, openings: [...p.openings, door("diag", 4000)] }), doorOf = (q: ArchitectProject) => q.openings.find((o) => o.wallId === "diag")!;
  assert.throws(() => setParameter(withDoor, "Run", 3000), /Making Run 3000 mm would put D90 outside .+: it needs the wall from 3550 mm to 4450 mm and the wall would be 3000 mm long\. Move or narrow D90 first\./);
  assert.equal(doorOf(setParameter(withDoor, "Run", 6000)).offset, 4000, "a longer wall keeps the door where it is on the wall");
});

test("a wall can have one driver only, and the constraint is refused for a missing wall, a wall too short to have a direction and a value out of range", () => {
  const { p, base } = diagonal();
  assert.throws(() => addWallLength(p, { wallId: "diag", lengthName: "Other", length: 100 }, nid), /already driven by a wall length: Run/);
  const room = addRectangleRoom(base, { levelId: base.levels[0].id, origin: [50000, 0], widthName: "W", width: 3000, depthName: "D", depth: 2000 }, nid);
  assert.throws(() => addWallLength(room.project, { wallId: room.wallIds[0]!, lengthName: "L", length: 100 }, nid), /already driven by a rectangle room/);
  assert.throws(() => addWallLength(base, { wallId: "nothing", lengthName: "L", length: 100 }, nid), /Select the wall/);
  const q = structuredClone(base);
  const tiny = newWall(q, base.levels[0].id, [60000, 0], [60000.2, 0], defaultLayers());
  tiny.id = "tiny";
  q.walls.push(tiny);
  assert.throws(() => addWallLength(q, { wallId: "tiny", lengthName: "L", length: 100 }, nid), /at least 1 mm long/);
  assert.throws(() => addWallLength(base, { wallId: "diag", lengthName: "L", length: 0 }, nid), /must be a number of millimetres/);
  assert.throws(() => addWallLength(base, { wallId: "diag", lengthName: "9bad", length: 100 }, nid), /not allowed/);
});

test("removing the constraint frees the wall where it is; deleting the wall removes its constraint; a parameter in use cannot be deleted", () => {
  const { p, constraintId } = diagonal();
  assert.throws(() => deleteParameter(p, "Run"), /Run drives 1 constraint: remove it first/);
  const freed = removeConstraint(p, constraintId);
  assert.equal(freed.constraints, undefined);
  assert.ok(near(wall(freed, "diag").b, [33000, 4000]));
  assert.ok(near(revise(freed, (() => { const q = structuredClone(freed); wall(q, "diag").b = [33000, 5000]; return q; })()).walls.find((w) => w.id === "diag")!.b, [33000, 5000]), "free to edit again");
  const deleted = deleteSelection(p, ["diag"]);
  assert.equal(deleted.constraints, undefined, "the wall is gone and so is what drove it");
  assert.equal(deleted.parameters!.length, 1, "the parameter stays");
  assert.equal(removeEntity(p, "diag").constraints, undefined, "the single-object delete too");
});

test("the constraint survives the saved record and a stored wall that does not match its parameter is refused", () => {
  const { p } = diagonal();
  const reread = validateProject(JSON.parse(JSON.stringify(p)));
  assert.deepEqual(reread.constraints, p.constraints);
  const tampered = JSON.parse(JSON.stringify(p));
  tampered.walls.find((w: { id: string }) => w.id === "diag").b = [33000, 4100];
  assert.throws(() => validateProject(tampered), /driven by the wall length Run/);
  const plain = validateProject(demonstration("wall-length-plain"));
  assert.equal(JSON.stringify(validateProject(JSON.parse(JSON.stringify(plain)))), JSON.stringify(plain), "a design without constraints is exactly what it was");
  void addParameter;
});

test("the solver works out an offset from a length-driven wall in dependency order and refuses a driven wall that has no direction", () => {
  const { p } = diagonal();
  const withOffset = addOffsetWall(p, { baseWallId: "diag", distanceName: "Gap", distance: 800, side: "left" }, nid).project;
  const host = structuredClone(withOffset);
  host.constraints!.reverse();
  host.parameters!.find((x) => x.name === "Run")!.value = 7500;
  const driven = drivenWalls(host);
  const offsetId = (host.constraints!.find((c) => c.kind === "offsetWall") as { wallId: string }).wallId;
  assert.ok(near(driven.get("diag")!.b, [34500, 6000], 1e-6), "the base wall is worked out at its new length");
  assert.ok(near(driven.get(offsetId)!.b, [35140, 5520], 1e-6), "and the offset wall is worked out from that, not from where the base wall still is");
  const flat = structuredClone(p);
  wall(flat, "diag").b = [30000.2, 0];
  assert.throws(() => drivenWalls(flat), /diag.*must be at least 1 mm long|must be at least 1 mm long to be driven by a length/);
});

test("giving a wall an existing parameter that is shorter than the wall refuses it, in a sentence naming a window that would no longer fit", () => {
  const { base } = diagonal();
  const withShort = addParameter(base, "Short", 3000, nid);
  const withDoor = validateProject({ ...withShort, openings: [...withShort.openings, door("diag", 4000)] });
  assert.throws(() => addWallLength(withDoor, { wallId: "diag", lengthName: "Short", length: 99999 }, nid), /Making Short 3000 mm would put D90 outside .+: it needs the wall from 3550 mm to 4450 mm and the wall would be 3000 mm long. Move or narrow D90 first./);
  assert.equal(withDoor.constraints, undefined, "nothing was changed");
  const made = addWallLength(withShort, { wallId: "diag", lengthName: "Short", length: 99999 }, nid).project;
  assert.ok(Math.abs(lengthOf(wall(made, "diag")) - 3000) < 1e-6, "with no window in the way the wall takes the parameter's length");
});
