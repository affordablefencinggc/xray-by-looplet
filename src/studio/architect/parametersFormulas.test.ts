import test from "node:test";
import assert from "node:assert/strict";
import { demonstration, revise, validateProject, type ArchitectProject, type Point } from "./model.ts";
import { addOffsetWall, addParameter, addRectangleRoom, addRoomOutline, addWallLength, addFormulaParameter, deleteParameter, formulaUsers, parameterNamed, setParameter, setParameterFormula } from "./parameters.ts";
import { describeArchitectChange } from "./editingFeedback.ts";

// C-11: a parameter may be a formula of other parameters (Depth = Width * 0.5). Its stored value is what the formula gives, worked out again in dependency order when a parameter it uses changes, so that the walls (and a room's
// slab and roof) follow in the same step. The formula language itself is tested in formulaLanguage.test.ts; this is the design: the operations, the walls, the rules between records.
/** The sentence an error carries, tested as the message (so that an anchored pattern means what it says). */
const sentence = (make: () => unknown, pattern: RegExp) => assert.throws(make, (e: unknown) => e instanceof Error && pattern.test(e.message), String(pattern));
let seq = 0;
const nid = () => `formula-${++seq}`;
const corners = (x: number, y: number, w: number, d: number): Point[] => [[x, y], [x + w, y], [x + w, y + d], [x, y + d]];
const valueOf = (p: ArchitectProject, name: string) => parameterNamed(p, name)!.value;
const wallCorners = (p: ArchitectProject, ids: string[]) => ids.map((id) => p.walls.find((w) => w.id === id)!.a);
const door = (wallId: string, offset: number, width = 900) => ({ id: nid(), revision: 1, wallId, tag: "D90", kind: "door" as const, offset, width, height: 2100, sill: 0, hinge: "left" as const, swing: "in" as const });

/** The demonstration with a 4000 by 3000 room at (20000, 0): the parameters Width 4000 and Depth 3000, both plain numbers. */
function room() {
  const base = validateProject(demonstration("formulas")), level = base.levels[0]!.id;
  const made = addRectangleRoom(base, { levelId: level, origin: [20000, 0], widthName: "Width", width: 4000, depthName: "Depth", depth: 3000 }, nid);
  return { base, p: made.project, wallIds: made.wallIds, constraintId: made.constraintId, level };
}

test("a parameter given a formula takes the value it gives and the room's walls follow; a change of the parameter it uses carries through in one step", () => {
  const { p, wallIds } = room();
  const half = setParameterFormula(p, "Depth", "Width * 0.5");
  assert.equal(parameterNamed(half, "Depth")!.formula, "Width * 0.5");
  assert.equal(valueOf(half, "Depth"), 2000);
  assert.deepEqual(wallCorners(half, wallIds), corners(20000, 0, 4000, 2000), "the room is 4000 by 2000 now");
  assert.equal(half.revision, p.revision + 1, "one step");
  assert.equal(describeArchitectChange(p, half), "change parameters", "named as a change of parameters");
  const wider = setParameter(half, "Width", 6000);
  assert.equal(valueOf(wider, "Depth"), 3000);
  assert.deepEqual(wallCorners(wider, wallIds), corners(20000, 0, 6000, 3000));
  assert.equal(wider.revision, half.revision + 1, "Width and Depth and the four walls changed in ONE step");
  assert.equal(describeArchitectChange(half, wider), "change parameters");
  assert.equal(parameterNamed(wider, "Depth")!.revision, parameterNamed(half, "Depth")!.revision + 1, "the formula parameter is a revision on");
  assert.equal(parameterNamed(p, "Depth")!.formula, undefined, "the design that was given is untouched");
  sentence(() => setParameter(half, "Depth", 1234), /^Depth is worked out from "Width \* 0\.5": change the parameters it uses, or take its formula off to type a value\.$/);
  assert.equal(valueOf(half, "Depth"), 2000);
});

test("a formula can use formulas, stored in any order, and a change at the bottom reaches the top; the functions work in a design", () => {
  const { p, wallIds } = room();
  let q = addFormulaParameter(p, "Half", "Width / 2", nid);
  q = addFormulaParameter(q, "Gap", "Half - 100", nid);
  q = setParameterFormula(q, "Depth", "ceil(Width * 0.6, 100)");
  assert.equal(valueOf(q, "Half"), 2000);
  assert.equal(valueOf(q, "Gap"), 1900);
  assert.equal(valueOf(q, "Depth"), 2400, "4000 * 0.6 rounded up to a multiple of 100");
  const reordered = structuredClone(q);
  reordered.parameters!.reverse();
  assert.doesNotThrow(() => validateProject(reordered), "the stored order of the parameters does not matter");
  const changed = setParameter(q, "Width", 4100);
  assert.equal(valueOf(changed, "Half"), 2050);
  assert.equal(valueOf(changed, "Gap"), 1950);
  assert.equal(valueOf(changed, "Depth"), 2500, "2460 rounded up to a multiple of 100");
  assert.deepEqual(wallCorners(changed, wallIds), corners(20000, 0, 4100, 2500));
  assert.deepEqual(formulaUsers(q, "Width"), ["Depth", "Half"], "the parameters whose formulas use Width, in the order they are stored");
  assert.deepEqual(formulaUsers(q, "Half"), ["Gap"]);
  assert.deepEqual(formulaUsers(q, "Gap"), []);
  assert.equal(describeArchitectChange(p, addFormulaParameter(p, "Half", "Width / 2", nid)), "change parameters");
});

test("a formula that cannot be worked out is refused in a sentence and changes nothing: a circle, an unknown name, text that is not a formula, a division by zero and a value outside 1 to 1,000,000 mm", () => {
  const { p } = room();
  const half = setParameterFormula(p, "Depth", "Width * 0.5");
  const same = JSON.stringify(half);
  sentence(() => setParameterFormula(half, "Width", "Depth * 2"), /^Width and Depth work each other out in a circle \(Width = Depth \* 2; Depth = Width \* 0\.5\)\.$|^Depth and Width work each other out in a circle/);
  sentence(() => setParameterFormula(half, "Width", "Width + 1"), /^Width uses itself: Width = Width \+ 1\.$/);
  sentence(() => setParameterFormula(half, "Depth", "Widht * 0.5"), /^The formula of Depth, "Widht \* 0\.5", uses Widht, which is not a parameter\.$/);
  sentence(() => setParameterFormula(half, "Depth", "Width *"), /^The formula of Depth, "Width \*", ends too soon: it needs a number, a parameter or a bracket after "\*"\.$/);
  sentence(() => setParameterFormula(half, "Depth", "Width / (Width - Width)"), /divides by zero\.$/);
  sentence(() => setParameterFormula(half, "Depth", "Width - 4000"), /^The formula of Depth, "Width - 4000", gives 0 mm: a parameter is from 1 to 1,000,000 mm\.$/);
  sentence(() => setParameterFormula(half, "Depth", "Width * 1000"), /gives 4000000 mm: a parameter is from 1 to 1,000,000 mm\.$/);
  assert.throws(() => setParameter(half, "Width", 1), /Depth, "Width \* 0\.5", gives 0\.5 mm/, "a change that makes a formula give less than 1 mm is refused naming the formula");
  sentence(() => setParameterFormula(half, "Nothing", "1 + 1"), /^There is no parameter called Nothing\.$/);
  assert.equal(JSON.stringify(half), same, "the design is as it was");
  for (const bad of [() => addFormulaParameter(p, "9bad", "1 + 1", nid), () => addFormulaParameter(p, "Width", "1 + 1", nid), () => addFormulaParameter(p, "New", "   ", nid), () => addFormulaParameter(p, "New", "Nope + 1", nid)]) assert.throws(bad);
  sentence(() => addFormulaParameter(p, "Width", "1 + 1", nid), /^There is already a parameter called Width\.$/);
  sentence(() => addFormulaParameter(p, "New", "   ", nid), /^Give the formula of the new parameter\.$/);
  sentence(() => addFormulaParameter(p, "9bad", "1 + 1", nid), /is not allowed/);
});

test("taking a formula off keeps the value as a plain number, and a plain parameter has none to take off", () => {
  const { p, wallIds } = room();
  const half = setParameterFormula(p, "Depth", "Width * 0.5");
  const plain = setParameterFormula(half, "Depth", "");
  assert.equal(parameterNamed(plain, "Depth")!.formula, undefined);
  assert.equal(valueOf(plain, "Depth"), 2000, "keeps what it had");
  assert.equal(plain.revision, half.revision + 1);
  const wider = setParameter(plain, "Width", 6000);
  assert.equal(valueOf(wider, "Depth"), 2000, "no longer follows Width");
  assert.deepEqual(wallCorners(wider, wallIds), corners(20000, 0, 6000, 2000));
  assert.doesNotThrow(() => setParameter(plain, "Depth", 2500), "and its value can be typed again");
  sentence(() => setParameterFormula(plain, "Depth", null), /^Depth has no formula to take off\.$/);
  assert.equal(JSON.stringify(setParameterFormula(half, "Depth", null)), JSON.stringify(plain), "null takes it off as an empty text does");
});

test("a parameter a formula uses cannot be deleted, a formula parameter nothing uses can, and one that drives a constraint is refused as before", () => {
  const { p } = room();
  const half = setParameterFormula(p, "Depth", "Width * 0.5");
  sentence(() => deleteParameter(half, "Width"), /^Width is used by the formula of Depth: change or take off that formula first\.$/);
  const two = addFormulaParameter(half, "Gap", "width / 10", nid);
  sentence(() => deleteParameter(two, "Width"), /^Width is used by the formula of Depth and Gap: change or take off those formulas first\.$/);
  const spare = addFormulaParameter(half, "Spare", "Width / 4", nid);
  assert.equal(parameterNamed(deleteParameter(spare, "Spare"), "Spare"), undefined, "a formula parameter that nothing uses goes");
  sentence(() => deleteParameter(half, "Depth"), /^Depth drives 1 constraint: remove it first\.$/);
});

test("a door that would no longer fit refuses a change that reaches the wall through a formula, naming it; a longer wall keeps the door where it is", () => {
  const { p, wallIds } = room();
  const half = setParameterFormula(p, "Depth", "Width * 0.5");
  const withDoor = validateProject({ ...half, openings: [...half.openings, door(wallIds[1]!, 1500)] });
  sentence(() => setParameter(withDoor, "Width", 2000), /Making Width 2000 mm would put D90 outside .+: it needs the wall from 1050 mm to 1950 mm and the wall would be 1000 mm long\. Move or narrow D90 first\./);
  sentence(() => setParameterFormula(withDoor, "Depth", "Width * 0.1"), /Giving Depth the formula Width \* 0\.1 would put D90 outside/);
  const longer = setParameter(withDoor, "Width", 8000);
  assert.equal(longer.openings.find((o) => o.tag === "D90")!.offset, 1500);
  assert.equal(valueOf(longer, "Depth"), 4000);
});

test("a formula parameter drives a wall length, an offset distance and a room with its slab and roof like any other: they follow when what it uses changes", () => {
  const { p, level, wallIds } = room();
  let q = setParameterFormula(p, "Depth", "Width * 0.75");
  const slab = addRoomOutline(q, q.constraints![0]!.id, "slab", nid), roof = addRoomOutline(slab.project, q.constraints![0]!.id, "roof", nid);
  q = roof.project;
  // an offset wall from the room's first wall, its distance a formula; a wall of its own whose length is a formula
  const offset = addOffsetWall(q, { baseWallId: wallIds[0]!, distanceName: "Gap", distance: 800, side: "left" }, nid);
  q = setParameterFormula(offset.project, "Gap", "Width / 5");
  const extra = structuredClone(q);
  extra.walls.push({ ...structuredClone(q.walls[0]!), id: "extra-wall", name: "Extra wall", a: [40000, 0], b: [41000, 0] });
  q = validateProject(extra);
  q = addWallLength(q, { wallId: "extra-wall", lengthName: "Run", length: 1000 }, nid).project;
  q = setParameterFormula(q, "Run", "Width - 1000");
  assert.equal(valueOf(q, "Gap"), 800);
  assert.equal(valueOf(q, "Run"), 3000);
  const wider = setParameter(q, "Width", 7000);
  assert.deepEqual(wallCorners(wider, wallIds), corners(20000, 0, 7000, 5250), "the room, 7000 by 7000 * 0.75");
  assert.deepEqual(wider.slabs.find((s) => s.id === slab.id)!.points, corners(20000, 0, 7000, 5250), "its slab");
  assert.deepEqual(wider.roofs.find((r) => r.id === roof.id)!.points, corners(20000, 0, 7000, 5250), "its roof");
  const off = wider.walls.find((w) => w.id === offset.wallId)!;
  assert.ok(Math.abs(off.a[1] + 1400) < 1e-6 && Math.abs(Math.hypot(off.b[0] - off.a[0], off.b[1] - off.a[1]) - 7000) < 1e-6, "the offset wall is 7000 / 5 = 1400 mm from its base (on the left of a wall that runs east is north, y -1400) and as long as it");
  const extraWall = wider.walls.find((w) => w.id === "extra-wall")!;
  assert.ok(Math.abs(Math.hypot(extraWall.b[0] - extraWall.a[0], extraWall.b[1] - extraWall.a[1]) - 6000) < 1e-6, "the wall whose length is a formula is 7000 - 1000 long");
  assert.equal(wider.revision, q.revision + 1, "all of it in one step");
  void level;
});

test("the formula survives the saved record and the JSON backup, a stored value that is not what the formula gives is refused, and a design without formulas is exactly what it was", () => {
  const { p } = room();
  const half = setParameterFormula(p, "Depth", "Width * 0.5");
  const reread = validateProject(JSON.parse(JSON.stringify(half)));
  assert.deepEqual(reread.parameters, half.parameters);
  assert.equal(JSON.stringify(validateProject(JSON.parse(JSON.stringify(p)))), JSON.stringify(p), "a design with no formula reads back byte for byte");
  assert.ok(p.parameters!.every((x) => !("formula" in x)), "no empty field is written for a plain parameter");
  const tampered = JSON.parse(JSON.stringify(half));
  tampered.parameters.find((x: { name: string }) => x.name === "Depth").value = 2100;
  sentence(() => validateProject(tampered), /^Depth is worked out from "Width \* 0\.5" and must be 2000 mm; it is stored as 2100 mm\.$/);
  const badText = JSON.parse(JSON.stringify(half));
  badText.parameters.find((x: { name: string }) => x.name === "Depth").formula = "Width *";
  sentence(() => validateProject(badText), /ends too soon/);
  const unknown = JSON.parse(JSON.stringify(half));
  unknown.parameters.find((x: { name: string }) => x.name === "Depth").formula = "Nothing * 2";
  sentence(() => validateProject(unknown), /uses Nothing, which is not a parameter\./);
  const looped = JSON.parse(JSON.stringify(half));
  looped.parameters.find((x: { name: string }) => x.name === "Width").formula = "Depth * 2";
  sentence(() => validateProject(looped), /work each other out in a circle/);
  const plain = validateProject(demonstration("formulas-plain"));
  assert.equal(JSON.stringify(validateProject(JSON.parse(JSON.stringify(plain)))), JSON.stringify(plain));
  void addParameter;
});

test("a draft edited by hand gets its formulas worked out by revise, in a design with no constraints at all too", () => {
  const { p } = room();
  const half = setParameterFormula(p, "Depth", "Width * 0.5");
  const edited = structuredClone(half);
  edited.parameters!.find((x) => x.name === "Width")!.value = 6000;
  const settled = revise(half, edited);
  assert.equal(valueOf(settled, "Depth"), 3000, "Depth follows the hand-edited Width when the draft is settled");
  assert.deepEqual(wallCorners(settled, half.constraints![0]!.kind === "rectangle" ? (half.constraints![0] as { wallIds: string[] }).wallIds : []), corners(20000, 0, 6000, 3000));
  // No constraint anywhere: the formulas are still worked out (the early return for a design without constraints must not skip them).
  const base = validateProject(demonstration("formulas-bare"));
  let q = addParameter(base, "Span", 4000, nid);
  q = addFormulaParameter(q, "Half", "Span / 2", nid);
  assert.equal(q.constraints, undefined);
  const wider = revise(q, (() => { const d = structuredClone(q); d.parameters!.find((x) => x.name === "Span")!.value = 5000; return d; })());
  assert.equal(valueOf(wider, "Half"), 2500, "a design with parameters and formulas and no constraint");
  assert.equal(valueOf(setParameter(q, "Span", 6000), "Half"), 3000);
  // A draft that would leave a formula parameter with a value that is not what its formula gives is made right, not refused: the value is derived.
  const wrong = structuredClone(q);
  wrong.parameters!.find((x) => x.name === "Half")!.value = 123;
  assert.equal(valueOf(revise(q, wrong), "Half"), 2000);
});
