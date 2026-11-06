import test from "node:test";
import assert from "node:assert/strict";
import { defaultLayers, newWall, removeEntity, revise, validateProject, type ArchitectProject, type Point } from "./model.ts";
import { addOffsetWall, addRectangleRoom, addWallLength, addWallRelation, constraintOn, describeConstraint, removeConstraint, setParameter, type WallRelationInput } from "./parameters.ts";
import { RELATION_WALLS as W, relationDesign } from "./wallRelations.fixture.ts";
import { deleteSelection } from "./batchEdit.ts";
import { copySelection, transformSelection } from "./transforms.ts";

// C-11: a wall can be kept in a relation to another wall (its base wall): parallel, perpendicular, the same length, or joined (an end on an end). The wall keeps what the relation leaves free and takes the rest from the base wall,
// which carries it whenever it changes; an edit of what the relation fixes is refused in a sentence naming the relation.
let seq = 0;
const nid = () => `relation-${++seq}`;
const near = (a: readonly number[], b: readonly number[], tol = 1e-6) => a.length === b.length && a.every((x, i) => Math.abs(x - b[i]!) <= tol);
const lengthOf = (w: { a: Point; b: Point }) => Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
const wall = (p: ArchitectProject, id: string) => p.walls.find((w) => w.id === id)!;
/** A sentence an error carries, tested as the message (String(error) starts with "Error: "). */
const sentence = (make: () => unknown, pattern: RegExp) => assert.throws(make, (e: unknown) => e instanceof Error && pattern.test(e.message), String(pattern));
const relate = (p: ArchitectProject, input: WallRelationInput) => addWallRelation(p, input, nid);
/** A copy of the design with one wall's ends set, as an edit of its ends in a form would leave it (not yet settled). */
const edited = (p: ArchitectProject, id: string, a: Point, b: Point) => { const q = structuredClone(p); wall(q, id).a = a; wall(q, id).b = b; return q; };
/** A turned to run along (0.6, 0.8) for 5000 mm: (3000, 4000) from its start. */
const A_TURNED: Point = [23000, 4000];

test("parallel: the wall keeps its start and its length and runs the way the base wall runs, the same way round as it ran when the relation was made", () => {
  const p = relationDesign();
  const made = relate(p, { wallId: W.B.id, baseWallId: W.A.id, relation: "parallel" });
  const b = wall(made.project, W.B.id);
  assert.ok(near(b.a, [20500, 2000]) && near(b.b, [22200, 2000]), `B (15-8-17, 1700 long) now runs east along A: ${JSON.stringify([b.a, b.b])}`);
  assert.ok(Math.abs(lengthOf(b) - 1700) < 1e-9, "its length is kept");
  const c = made.project.constraints!.at(-1)!;
  assert.ok(c.kind === "wallRelation" && c.relation === "parallel" && c.sense === 1 && c.wallId === W.B.id && c.baseWallId === W.A.id);
  assert.equal(describeConstraint(c, made.project), "a wall relation: Wall B parallel to Wall A");
  assert.equal(constraintOn(made.project, W.B.id)!.id, made.constraintId);
  assert.equal(constraintOn(made.project, W.A.id), undefined, "the base wall is not driven by it");
  assert.equal(p.constraints, undefined, "the design that was given is untouched");
  // A turns: B follows, its start where it was, its length kept, still running the same way as A.
  const turned = revise(made.project, edited(made.project, W.A.id, W.A.a, A_TURNED));
  assert.ok(near(wall(turned, W.B.id).a, [20500, 2000]) && near(wall(turned, W.B.id).b, [20500 + 1020, 2000 + 1360]), "B runs along (0.6, 0.8) for 1700: (21520, 3360)");
  assert.equal(turned.revision, made.project.revision + 1, "one step");
  // The same way round is remembered: a wall that ran the opposite way to A keeps running the opposite way.
  const q = structuredClone(p);
  const e = newWall(q, q.levels[0]!.id, [24000, 3000], [22500, 3000], defaultLayers());
  e.id = "wall-e"; e.name = "Wall E";
  q.walls.push(e);
  const withE = relate(revise(p, q), { wallId: "wall-e", baseWallId: W.A.id, relation: "parallel" });
  assert.ok(withE.project.constraints!.at(-1)!.kind === "wallRelation" && (withE.project.constraints!.at(-1) as { sense: number }).sense === -1);
  assert.ok(near(wall(withE.project, "wall-e").b, [22500, 3000]), "E already ran west, against A: nothing moves");
  const eTurned = revise(withE.project, edited(withE.project, W.A.id, W.A.a, A_TURNED));
  assert.ok(near(wall(eTurned, "wall-e").b, [24000 - 900, 3000 - 1200]), "E runs the opposite way to A, (-0.6, -0.8) for 1500: (23100, 1800)");
});

test("perpendicular: the wall keeps its start and its length and runs to the left or to the right of the base wall, as it did when the relation was made", () => {
  const p = relationDesign();
  const made = relate(p, { wallId: W.D.id, baseWallId: W.C.id, relation: "perpendicular" });
  const d = wall(made.project, W.D.id);
  assert.ok(near(d.a, [28000, 500]) && near(d.b, [29500, 500]), `D (running south-east) is turned square to C (running south): east, 1500 long, from its start: ${JSON.stringify([d.a, d.b])}`);
  const c = made.project.constraints!.at(-1)!;
  assert.ok(c.kind === "wallRelation" && c.sense === 1, "to the left of C's direction (which, for a wall running south, is east)");
  // C turns to run east: left of east is north, so D runs north.
  const turned = revise(made.project, edited(made.project, W.C.id, W.C.a, [29000, 0]));
  assert.ok(near(wall(turned, W.D.id).a, [28000, 500]) && near(wall(turned, W.D.id).b, [28000, 500 - 1500]), "D now runs north, square to C, from the same start");
  // A wall that began on the right-hand side keeps the right-hand side.
  const q = structuredClone(p);
  const f = newWall(q, q.levels[0]!.id, [27000, 0], [25500, 0], defaultLayers());
  f.id = "wall-f"; f.name = "Wall F";
  q.walls.push(f);
  const withF = relate(revise(p, q), { wallId: "wall-f", baseWallId: W.C.id, relation: "perpendicular" });
  assert.ok((withF.project.constraints!.at(-1) as { sense: number }).sense === -1, "F began running west, to the right of C");
  assert.ok(near(wall(withF.project, "wall-f").b, [25500, 0]), "already square: nothing moves");
});

test("the same length: the wall keeps its start and its direction and takes the length of the base wall; the base wall's length carries it", () => {
  const p = relationDesign();
  const made = relate(p, { wallId: W.B.id, baseWallId: W.C.id, relation: "equalLength" });
  const b = wall(made.project, W.B.id);
  assert.ok(near(b.a, [20500, 2000]) && Math.abs(lengthOf(b) - 3000) < 1e-6, "B is 3000 long now, from the same start");
  assert.ok(near([(b.b[0] - b.a[0]) / 3000, (b.b[1] - b.a[1]) / 3000], [1500 / 1700, 800 / 1700], 1e-9), "along the direction it had");
  const longer = revise(made.project, edited(made.project, W.C.id, W.C.a, [26000, 4500]));
  assert.ok(Math.abs(lengthOf(wall(longer, W.B.id)) - 4500) < 1e-6 && near(wall(longer, W.B.id).a, [20500, 2000]), "C lengthened to 4500: so is B");
  // B can still be turned (its direction is its own) but not lengthened.
  const turned = revise(made.project, edited(made.project, W.B.id, [20500, 2000], [20500, 5000]));
  assert.ok(near(wall(turned, W.B.id).b, [20500, 5000]) && Math.abs(lengthOf(wall(turned, W.B.id)) - 3000) < 1e-9, "turned to run south, 3000 long");
  sentence(() => revise(made.project, edited(made.project, W.B.id, [20500, 2000], [20500, 6000])), /^Wall B is kept the same length as Wall C: its length cannot be changed directly\. Change Wall C, or remove the relation to edit Wall B freely\.$/);
});

test("joined: one end of the wall lies on one end of the base wall and follows it; the wall's other end is its own", () => {
  const p = relationDesign();
  const made = relate(p, { wallId: W.D.id, baseWallId: W.C.id, relation: "joined", end: "a", baseEnd: "b" });
  const d = wall(made.project, W.D.id);
  assert.ok(near(d.a, [26000, 3000]) && near(d.b, [28900, 1700]), `D's start is on C's end (26000, 3000); its other end is where it was: ${JSON.stringify([d.a, d.b])}`);
  assert.equal(describeConstraint(made.project.constraints!.at(-1)!, made.project), "a wall relation: Wall D joined by its start to the end of Wall C");
  const moved = revise(made.project, edited(made.project, W.C.id, W.C.a, [26000, 3500]));
  assert.ok(near(wall(moved, W.D.id).a, [26000, 3500]) && near(wall(moved, W.D.id).b, [28900, 1700]), "C's end moved: D's start went with it, D's other end stayed");
  const free = revise(made.project, edited(made.project, W.D.id, d.a, [29500, 2000]));
  assert.ok(near(wall(free, W.D.id).b, [29500, 2000]) && near(wall(free, W.D.id).a, [26000, 3000]), "D's free end can be moved");
  sentence(() => revise(made.project, edited(made.project, W.D.id, [26100, 3000], d.b)), /^The start of Wall D is joined to the end of Wall C: that end cannot be moved directly\. Move the end of Wall C, or remove the relation to edit Wall D freely\.$/);
  // The end of D joined to the start of A.
  const other = relate(p, { wallId: W.D.id, baseWallId: W.A.id, relation: "joined", end: "b", baseEnd: "a" });
  assert.ok(near(wall(other.project, W.D.id).b, W.A.a) && near(wall(other.project, W.D.id).a, W.D.a), "D's end on A's start; D's start stays");
  assert.equal(describeConstraint(other.project.constraints!.at(-1)!, other.project), "a wall relation: Wall D joined by its end to the start of Wall A");
  // A wall that would be shorter than 1 mm once joined is refused.
  const q = structuredClone(p);
  wall(q, W.D.id).b = [26000, 3000.4];
  sentence(() => relate(revise(p, q), { wallId: W.D.id, baseWallId: W.C.id, relation: "joined", end: "a", baseEnd: "b" }), /^Wall D would be shorter than 1 mm once its start is joined to the end of Wall C\.$/);
  sentence(() => relate(p, { wallId: W.D.id, baseWallId: W.C.id, relation: "joined" }), /^Choose which end of each wall is to be joined\.$/);
});

test("an edit of what a relation fixes is refused naming the relation; what it leaves free can still be edited, moved, turned or scaled", () => {
  const p = relationDesign();
  const par = relate(p, { wallId: W.B.id, baseWallId: W.A.id, relation: "parallel" }).project;
  sentence(() => revise(par, edited(par, W.B.id, [20500, 2000], [22200, 2500])), /^Wall B is kept parallel to Wall A: its direction cannot be changed directly\. Turn Wall A, or remove the relation to edit Wall B freely\.$/);
  assert.ok(near(wall(revise(par, edited(par, W.B.id, [20500, 2000], [23000, 2000])), W.B.id).b, [23000, 2000]), "lengthened along its own line: allowed");
  assert.ok(near(wall(revise(par, edited(par, W.B.id, [21000, 2500], [22700, 2500])), W.B.id).a, [21000, 2500]), "moved sideways with its direction kept: allowed");
  sentence(() => revise(par, transformSelection(par, [W.B.id], { kind: "rotate", about: [20500, 2000], degrees: 30 }).draft), /^Wall B is kept parallel to Wall A/);
  assert.ok(near(wall(revise(par, transformSelection(par, [W.B.id], { kind: "move", dx: 300, dy: 200 }).draft), W.B.id).a, [20800, 2200]), "the Move panel moves it");
  assert.doesNotThrow(() => revise(par, transformSelection(par, [W.B.id], { kind: "scale", about: [20500, 2000], factor: 2 }).draft), "scaled about its start: still parallel, twice as long");
  // The base wall and the driven wall together: moved, turned and scaled as a pair they stay in their relation.
  const pair = [W.A.id, W.B.id];
  assert.doesNotThrow(() => revise(par, transformSelection(par, pair, { kind: "move", dx: 1000, dy: -500 }).draft));
  const rotated = revise(par, transformSelection(par, pair, { kind: "rotate", about: [20000, 0], degrees: 90 }).draft);
  assert.ok(Math.abs(wall(rotated, W.B.id).b[0] - wall(rotated, W.B.id).a[0]) < 1e-6 && wall(rotated, W.B.id).b[1] > wall(rotated, W.B.id).a[1], "both turned a quarter: A runs south, so does B");
  assert.doesNotThrow(() => revise(par, transformSelection(par, pair, { kind: "scale", about: [20000, 0], factor: 1.5 }).draft));
  // Perpendicular and joined: the same refusals through the Move and Rotate panels.
  const perp = relate(p, { wallId: W.D.id, baseWallId: W.C.id, relation: "perpendicular" }).project;
  sentence(() => revise(perp, transformSelection(perp, [W.D.id], { kind: "rotate", about: [28000, 500], degrees: 10 }).draft), /^Wall D is kept perpendicular to Wall C: its direction cannot be changed directly\. Turn Wall C, or remove the relation to edit Wall D freely\.$/);
  const join = relate(p, { wallId: W.D.id, baseWallId: W.C.id, relation: "joined", end: "a", baseEnd: "b" }).project;
  sentence(() => revise(join, transformSelection(join, [W.D.id], { kind: "move", dx: 500, dy: 0 }).draft), /^The start of Wall D is joined to the end of Wall C/);
  assert.doesNotThrow(() => revise(join, transformSelection(join, [W.D.id, W.C.id], { kind: "move", dx: 500, dy: 0 }).draft), "both moved together stay joined");
});

test("a chain of relations is worked out in dependency order whatever order it is stored in, and through parameters, offsets and rooms the walls follow in one step", () => {
  const p = relationDesign();
  let q = relate(p, { wallId: W.B.id, baseWallId: W.A.id, relation: "parallel" }).project;
  q = relate(q, { wallId: W.D.id, baseWallId: W.B.id, relation: "perpendicular" }).project;
  const reordered = structuredClone(q);
  reordered.constraints!.reverse();
  const checked = validateProject(reordered);
  const turned = revise(checked, edited(checked, W.A.id, W.A.a, A_TURNED));
  // B runs along (0.6, 0.8) for 1700. D was made square to B when B ran east and D ran south-east, so D is on B's right-hand side and stays there:
  // the right of (0.6, 0.8) is (-0.8, 0.6), and D keeps its start and its length of 1500.
  assert.ok(near(wall(turned, W.B.id).b, [21520, 3360]));
  assert.ok(near(wall(turned, W.D.id).a, W.D.a) && near(wall(turned, W.D.id).b, [28000 - 1200, 500 + 900], 1e-6), "D, 1500 long from its start, square to B on B's right: (26800, 1400)");
  assert.equal(turned.revision, checked.revision + 1, "all in one step");
  // A relation to a wall that a length parameter drives: the parameter reaches the related wall.
  const withLength = addWallLength(p, { wallId: W.C.id, lengthName: "Run", length: 3000 }, nid).project;
  const equalToC = relate(withLength, { wallId: W.B.id, baseWallId: W.C.id, relation: "equalLength" }).project;
  const longer = setParameter(equalToC, "Run", 4200);
  assert.ok(Math.abs(lengthOf(wall(longer, W.C.id)) - 4200) < 1e-6 && Math.abs(lengthOf(wall(longer, W.B.id)) - 4200) < 1e-6, "Run 4200: C and B are both 4200 long");
  assert.equal(longer.revision, equalToC.revision + 1);
  // A relation to a wall of a rectangle room: a wall the same length as the room's first wall follows Width.
  const room = addRectangleRoom(p, { levelId: p.levels[0]!.id, origin: [40000, 0], widthName: "Width", width: 4000, depthName: "Depth", depth: 3000 }, nid);
  const sameAsWidth = relate(room.project, { wallId: W.B.id, baseWallId: room.wallIds[0]!, relation: "equalLength" }).project;
  const wider = setParameter(sameAsWidth, "Width", 5500);
  assert.ok(Math.abs(lengthOf(wall(wider, W.B.id)) - 5500) < 1e-6, "Width 5500: B is 5500 long");
  // And an offset wall from a related wall.
  const offset = addOffsetWall(relate(p, { wallId: W.B.id, baseWallId: W.A.id, relation: "parallel" }).project, { baseWallId: W.B.id, distanceName: "Gap", distance: 600, side: "left" }, nid);
  const turnedOffset = revise(offset.project, edited(offset.project, W.A.id, W.A.a, A_TURNED));
  const off = wall(turnedOffset, offset.wallId);
  assert.ok(Math.abs(lengthOf(off) - 1700) < 1e-6 && near([off.b[0] - off.a[0], off.b[1] - off.a[1]], [1020, 1360], 1e-6), "the offset wall from B turns with A, through B");
});

test("a relation is refused when the wall is already driven, is related to itself or to a wall that depends on it, is on another level, is too short to have a direction or would put a door outside it", () => {
  const p = relationDesign();
  const withLen = addWallLength(p, { wallId: W.B.id, lengthName: "Run", length: 1700 }, nid).project;
  sentence(() => relate(withLen, { wallId: W.B.id, baseWallId: W.A.id, relation: "parallel" }), /^Wall B is already driven by a wall length: Run: remove that constraint first\.$/);
  const room = addRectangleRoom(p, { levelId: p.levels[0]!.id, origin: [40000, 0], widthName: "W", width: 4000, depthName: "D", depth: 3000 }, nid);
  sentence(() => relate(room.project, { wallId: room.wallIds[1]!, baseWallId: W.A.id, relation: "parallel" }), /already driven by a rectangle room/);
  const par = relate(p, { wallId: W.B.id, baseWallId: W.A.id, relation: "parallel" }).project;
  sentence(() => relate(par, { wallId: W.B.id, baseWallId: W.C.id, relation: "equalLength" }), /^Wall B is already driven by a wall relation: Wall B parallel to Wall A: remove that constraint first\.$/);
  sentence(() => relate(p, { wallId: W.A.id, baseWallId: W.A.id, relation: "parallel" }), /^A wall cannot be related to itself\.$/);
  sentence(() => relate(par, { wallId: W.A.id, baseWallId: W.B.id, relation: "parallel" }), /^Wall A cannot be kept in a relation to Wall B: Wall B already depends on Wall A, and they would depend on each other in a circle\.$/);
  const chain = relate(par, { wallId: W.C.id, baseWallId: W.B.id, relation: "perpendicular" }).project;
  sentence(() => relate(chain, { wallId: W.A.id, baseWallId: W.C.id, relation: "equalLength" }), /Wall C already depends on Wall A, and they would depend on each other in a circle/);
  sentence(() => relate(p, { wallId: W.B.id, baseWallId: "nothing", relation: "parallel" }), /^Choose the wall it is to be related to\.$/);
  sentence(() => relate(p, { wallId: "nothing", baseWallId: W.A.id, relation: "parallel" }), /^Select the wall that is to be kept in a relation\.$/);
  sentence(() => relate(p, { wallId: W.B.id, baseWallId: W.A.id, relation: "touching" as never }), /^Choose parallel, perpendicular, the same length or joined\.$/);
  // another level
  const upstairs = structuredClone(p);
  upstairs.levels.push({ id: "upstairs", name: "Upstairs", elevation: 3000, height: 2700 });
  const u = newWall(upstairs, "upstairs", [20000, 0], [24000, 0], defaultLayers());
  u.id = "wall-up"; u.name = "Wall Up";
  upstairs.walls.push(u);
  sentence(() => relate(revise(p, upstairs), { wallId: W.B.id, baseWallId: "wall-up", relation: "parallel" }), /^Wall Up is on another level than Wall B: a relation is between two walls of one level\.$/);
  // A wall that is too short to have a direction cannot be a relation's base (a design cannot hold one, so the draft of an edit is where it shows), nor keep its direction to be lengthened along.
  const par2 = relate(p, { wallId: W.B.id, baseWallId: W.A.id, relation: "parallel" }).project;
  sentence(() => revise(par2, edited(par2, W.A.id, W.A.a, [W.A.a[0] + 0.2, W.A.a[1]])), /^Wall B cannot be kept parallel to Wall A: Wall A is shorter than 1 mm and has no direction\.$/);
  const perp2 = relate(p, { wallId: W.D.id, baseWallId: W.C.id, relation: "perpendicular" }).project;
  sentence(() => revise(perp2, edited(perp2, W.C.id, W.C.a, [W.C.a[0], W.C.a[1] + 0.5])), /^Wall D cannot be kept perpendicular to Wall C: Wall C is shorter than 1 mm and has no direction\.$/);
  const equal2 = relate(p, { wallId: W.B.id, baseWallId: W.C.id, relation: "equalLength" }).project;
  sentence(() => revise(equal2, edited(equal2, W.B.id, W.B.a, [W.B.a[0] + 0.2, W.B.a[1]])), /^Wall B cannot be kept the same length as Wall C: Wall B is shorter than 1 mm and has no direction\.$/);
  // a door that would no longer sit in the wall: it is centred 1200 along Wall B (1700 long) and 900 wide, so it needs the wall from 750 mm to 1650 mm
  const door = { id: nid(), revision: 1, wallId: W.B.id, tag: "D90", kind: "door" as const, offset: 1200, width: 900, height: 2100, sill: 0, hinge: "left" as const, swing: "in" as const };
  const withDoor = validateProject({ ...p, openings: [...p.openings, door] });
  sentence(() => relate(withDoor, { wallId: W.B.id, baseWallId: W.D.id, relation: "equalLength" }), /^Keeping Wall B the same length as Wall D would put D90 outside Wall B: it needs the wall from 750 mm to 1650 mm and the wall would be 1500 mm long\. Move or narrow D90 first\.$/);
  assert.equal(withDoor.constraints, undefined, "nothing was changed");
  assert.doesNotThrow(() => relate(withDoor, { wallId: W.B.id, baseWallId: W.C.id, relation: "equalLength" }), "a longer wall keeps the door where it is");
  // A relation that moves the wall the door is in, turning it, keeps the door on the wall (openings are positioned along the wall).
  const turnedWithDoor = relate(withDoor, { wallId: W.B.id, baseWallId: W.A.id, relation: "parallel" }).project;
  assert.equal(turnedWithDoor.openings.find((o) => o.id === door.id)!.offset, 1200, "the door stays 1200 along the wall");
});

test("a copy of a related wall is a plain wall: a constraint names its walls by identity and a copy has a new one", () => {
  const p = relationDesign();
  const par = relate(p, { wallId: W.B.id, baseWallId: W.A.id, relation: "parallel" }).project;
  const copied = copySelection(par, [W.B.id], { kind: "line", dx: 0, dy: 3000, copies: 1 });
  assert.equal(copied.refusal, null);
  const made = revise(par, copied.draft);
  assert.equal(made.constraints!.length, 1, "no constraint was copied");
  const copy = wall(made, copied.created[0]!);
  assert.ok(near(copy.a, [20500, 5000]) && near(copy.b, [22200, 5000]), "the copy is Wall B moved 3000 south");
  const turned = revise(made, edited(made, W.A.id, W.A.a, A_TURNED));
  assert.ok(near(wall(turned, copy.id).b, [22200, 5000]), "the copy does not follow Wall A");
  assert.ok(near(wall(turned, W.B.id).b, [21520, 3360]), "Wall B still does");
});

test("removing the relation frees the wall where it is; deleting either wall removes the relation and leaves the other wall as it is", () => {
  const p = relationDesign();
  const made = relate(p, { wallId: W.B.id, baseWallId: W.A.id, relation: "parallel" });
  const freed = removeConstraint(made.project, made.constraintId);
  assert.equal(freed.constraints, undefined);
  assert.ok(near(wall(freed, W.B.id).b, [22200, 2000]), "B stays where it was put");
  assert.ok(near(wall(revise(freed, edited(freed, W.B.id, [20500, 2000], [22200, 2500])), W.B.id).b, [22200, 2500]), "free to edit again");
  for (const gone of [removeEntity(made.project, W.A.id), deleteSelection(made.project, [W.A.id])]) {
    assert.equal(gone.constraints, undefined, "the base wall is gone and so is the relation");
    assert.ok(near(wall(gone, W.B.id).b, [22200, 2000]), "B is where it was");
  }
  for (const gone of [removeEntity(made.project, W.B.id), deleteSelection(made.project, [W.B.id])]) assert.equal(gone.constraints, undefined, "the related wall is gone and so is the relation");
  // A wall that is the base of two relations: deleting it frees both.
  const two = relate(made.project, { wallId: W.D.id, baseWallId: W.A.id, relation: "perpendicular" }).project;
  assert.equal(two.constraints!.length, 2);
  assert.equal(removeEntity(two, W.A.id).constraints, undefined);
});

test("the relation survives the saved record and the JSON backup, and a stored wall that is not where its relation puts it, or a relation that is not whole, is refused", () => {
  const p = relationDesign();
  let q = relate(p, { wallId: W.B.id, baseWallId: W.A.id, relation: "parallel" }).project;
  q = relate(q, { wallId: W.D.id, baseWallId: W.C.id, relation: "joined", end: "a", baseEnd: "b" }).project;
  const reread = validateProject(JSON.parse(JSON.stringify(q)));
  assert.deepEqual(reread.constraints, q.constraints);
  assert.equal(JSON.stringify(validateProject(JSON.parse(JSON.stringify(p)))), JSON.stringify(p), "a design with no relation reads back byte for byte");
  const reread2 = (mutate: (d: ArchitectProject) => void) => { const d = JSON.parse(JSON.stringify(q)) as ArchitectProject; mutate(d); return () => validateProject(d); };
  sentence(reread2((d) => { wall(d, W.B.id).b = [22200, 2100]; }), /^Wall B is kept parallel to Wall A: its direction cannot be changed directly/);
  sentence(reread2((d) => { wall(d, W.D.id).a = [26000, 3100]; }), /^The start of Wall D is joined to the end of Wall C/);
  const rel = (d: ArchitectProject, id: string) => d.constraints!.find((c) => c.kind === "wallRelation" && c.wallId === id)! as Record<string, unknown>;
  sentence(reread2((d) => { delete rel(d, W.B.id).sense; }), /^The relation of Wall B to Wall A does not hold what a parallel relation holds\.$/);
  sentence(reread2((d) => { rel(d, W.B.id).end = "a"; rel(d, W.B.id).baseEnd = "b"; }), /does not hold what a parallel relation holds/);
  sentence(reread2((d) => { rel(d, W.B.id).end = "a"; }), /does not hold what a parallel relation holds/);
  sentence(reread2((d) => { delete rel(d, W.D.id).baseEnd; }), /^The relation of Wall D to Wall C does not hold what a joined relation holds\.$/);
  sentence(reread2((d) => { rel(d, W.D.id).sense = 1; }), /does not hold what a joined relation holds/);
  sentence(reread2((d) => { rel(d, W.B.id).baseWallId = W.B.id; }), /^A wall cannot be related to itself\.$/);
  sentence(reread2((d) => { rel(d, W.B.id).baseWallId = "ghost"; }), /^A constraint refers to a wall that is not in the design\.$/);
  sentence(reread2((d) => { d.levels.push({ id: "upstairs", name: "Upstairs", elevation: 3000, height: 2700 }); wall(d, W.A.id).levelId = "upstairs"; }), /^Wall A is not on the level of the relation that Wall B is kept in\.$/);
  sentence(reread2((d) => { d.constraints!.push({ ...(rel(d, W.B.id) as object), id: "second" } as never); }), /^Wall B is driven by two constraints\.$/);
});
