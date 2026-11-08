import test from "node:test";
import assert from "node:assert/strict";
import { defaultLayers, demonstration, newWall, revise, validateProject, type ArchitectProject } from "./model.ts";
import { addOffsetWall, addParameter, addRectangleRoom, addWallLength, addWallRelation, setParameter, setParameterFormula } from "./parameters.ts";
import { RELATION_WALLS, relationDesign } from "./wallRelations.fixture.ts";

// C-11, the coordinate limit. Every point of a design lies from -1,000,000 to 1,000,000 mm of its origin (model.ts). A parameter value inside the parameter's own range (1 to 1,000,000 mm) can still drive a wall past
// that, and the C-11 solver fuzz (proof/growth/2026-11-08-c11-analysis, 3 of 2000 steps: Width = 999999 once, CLen = 999999 twice) found the person was then shown the schema's raw error list ("too_big at walls.7.b.0
// (maximum 1000000) ... and 8 more"). The operations now refuse in a sentence that names the step, the wall and how far, and the limit; what they accept is exactly what they accepted before.
let seq = 0;
const nid = () => `limit-${++seq}`;
const LIMIT_WORDS = "past the 1,000,000 mm a design can reach from its origin.";
/** What a person must not be shown: the schema's error list (JSON text), or anything that is not a sentence. */
const isSentence = (text: string) => !/^\s*[[{]/.test(text) && !/too_big|"code"|"path"|walls\.\d+\./.test(text) && /^[A-Z].*\.$/.test(text);
const refusal = (run: () => unknown): string => {
  try { run(); } catch (e) { return (e as Error).message; }
  return "(accepted)";
};

/** The demonstration with a rectangle room at (40000, 0): Width 4000 by Depth 3000 (the fuzz's own room). */
function roomDesign() {
  const p0 = validateProject(demonstration("limit-room")), level = p0.levels[0]!.id;
  const made = addRectangleRoom(p0, { levelId: level, origin: [40000, 0], widthName: "Width", width: 4000, depthName: "Depth", depth: 3000 }, nid);
  return { p: made.project, level, wallIds: made.wallIds };
}
const nameOf = (p: ArchitectProject, id: string) => p.walls.find((w) => w.id === id)!.name;
/** The demonstration with a free wall "far" from (400000, 0) to (404000, 0), 4000 long, running east. */
function farWall() {
  const p0 = validateProject(demonstration("limit-far")), level = p0.levels[0]!.id, q = structuredClone(p0);
  const w = newWall(q, level, [400000, 0], [404000, 0], defaultLayers());
  w.id = "far";
  q.walls.push(w);
  return { p: revise(p0, q), level, name: w.name };
}

test("the limit the sentences name is the limit the design holds: a wall may end exactly 1,000,000 mm from the origin and not a millimetre more", () => {
  const p = validateProject(demonstration("limit-schema")), level = p.levels[0]!.id;
  const withEnd = (x: number) => {
    const q = structuredClone(p), w = newWall(q, level, [0, 0], [x, 0], defaultLayers());
    q.walls.push(w);
    return q;
  };
  assert.doesNotThrow(() => validateProject(withEnd(1_000_000)));
  assert.throws(() => validateProject(withEnd(1_000_001)));
  const lowEnd = (x: number) => {
    const q = structuredClone(p), w = newWall(q, level, [x, 0], [0, 0], defaultLayers());
    q.walls.push(w);
    return q;
  };
  assert.doesNotThrow(() => validateProject(lowEnd(-1_000_000)));
  assert.throws(() => validateProject(lowEnd(-1_000_001)));
});

test("fuzz seed 4: Width = 999999 on a room whose corner is at x = 40000 is refused in a sentence naming Width, the wall, how far it would reach and the limit, not as the schema's error list", () => {
  const { p, wallIds } = roomDesign();
  const before = structuredClone(p), first = nameOf(p, wallIds[0]!);
  const said = refusal(() => setParameter(p, "Width", 999999));
  assert.equal(said, `Making Width 999999 mm would put the end of ${first} at x = 1,039,999 mm, ${LIMIT_WORDS} Choose a smaller Width.`);
  assert.ok(isSentence(said), said);
  assert.deepEqual(p, before, "the design that was given is untouched");
});

test("fuzz seeds 5 and 7: CLen = 999999 on a wall length that Wall A is kept equal to is refused in a sentence naming CLen and the wall that would pass the limit (Wall A, which follows it)", () => {
  let p = relationDesign("limit-clen");
  p = addWallLength(p, { wallId: RELATION_WALLS.C.id, lengthName: "CLen", length: 3000 }, nid).project;
  p = addWallRelation(p, { wallId: RELATION_WALLS.A.id, baseWallId: RELATION_WALLS.C.id, relation: "equalLength" }, nid).project;
  p = addWallRelation(p, { wallId: RELATION_WALLS.D.id, baseWallId: RELATION_WALLS.C.id, relation: "joined", end: "a", baseEnd: "b" }, nid).project;
  const before = structuredClone(p);
  const said = refusal(() => setParameter(p, "CLen", 999999));
  assert.equal(said, `Making CLen 999999 mm would put the end of Wall A at x = 1,019,999 mm, ${LIMIT_WORDS} Choose a smaller CLen.`);
  assert.ok(isSentence(said), said);
  assert.deepEqual(p, before);
});

test("the boundary is the schema's: the far wall may end exactly at 1,000,000 mm (Width 960000) and Width 960001 is refused by name", () => {
  const { p, wallIds } = roomDesign();
  const fits = setParameter(p, "Width", 960_000);
  assert.equal(Math.max(...fits.walls.flatMap((w) => [w.a[0], w.b[0]])), 1_000_000, "a design with a wall ending exactly on the limit is accepted");
  assert.equal(refusal(() => setParameter(p, "Width", 960_001)), `Making Width 960001 mm would put the end of ${nameOf(p, wallIds[0]!)} at x = 1,000,001 mm, ${LIMIT_WORDS} Choose a smaller Width.`);
});

test("no value of a parameter is ever answered with anything but an accepted design or a sentence, and it is accepted exactly when no wall passes the limit", () => {
  const { p } = roomDesign();
  for (const name of ["Width", "Depth"]) {
    for (const value of [1, 4000, 500_000, 959_999, 960_000, 960_001, 999_999, 1_000_000]) {
      const said = refusal(() => setParameter(p, name, value));
      const reach = name === "Width" ? 40_000 + value : 0 + value; // the far wall's end: the corner x plus the width; the depth runs along y from y = 0
      const fits = reach <= 1_000_000;
      if (fits) assert.equal(said, "(accepted)", `${name} = ${value} fits and must be accepted`);
      else assert.ok(isSentence(said) && said.includes(`Making ${name} ${value} mm would put`) && said.includes("1,000,000 mm"), `${name} = ${value}: ${said}`);
    }
  }
});

test("a wall length typed for a new length parameter that would end past the limit is refused in a sentence naming the parameter (addWallLength)", () => {
  const { p, name } = farWall();
  const before = structuredClone(p);
  const said = refusal(() => addWallLength(p, { wallId: "far", lengthName: "Run", length: 999_999 }, nid));
  assert.equal(said, `Making Run 999999 mm would put the end of ${name} at x = 1,399,999 mm, ${LIMIT_WORDS} Choose a smaller Run.`);
  assert.deepEqual(p, before);
  assert.doesNotThrow(() => addWallLength(p, { wallId: "far", lengthName: "Run", length: 600_000 }, nid), "600000 from x = 400000 ends exactly on the limit and is accepted");
  assert.ok(refusal(() => addWallLength(p, { wallId: "far", lengthName: "Run", length: 600_001 }, nid)).includes("x = 1,000,001 mm"));
});

test("a formula that works a parameter out to a value that would drive a wall past the limit is refused in a sentence naming the formula (setParameterFormula)", () => {
  const { p, name } = farWall();
  let q = addWallLength(p, { wallId: "far", lengthName: "Run", length: 4000 }, nid).project;
  q = addParameter(q, "Big", 900_000, nid);
  const before = structuredClone(q);
  const said = refusal(() => setParameterFormula(q, "Run", "Big * 1"));
  assert.equal(said, `Giving Run the formula Big * 1 would put the end of ${name} at x = 1,300,000 mm, ${LIMIT_WORDS} Change the formula or the parameters it uses.`);
  assert.deepEqual(q, before);
});

test("a new rectangle room whose corner and width reach past the limit is refused in a sentence (addRectangleRoom)", () => {
  const p0 = validateProject(demonstration("limit-new-room")), level = p0.levels[0]!.id;
  const before = structuredClone(p0);
  const said = refusal(() => addRectangleRoom(p0, { levelId: level, origin: [999_000, 0], widthName: "Wide", width: 4000, depthName: "Deep", depth: 3000 }, nid));
  assert.match(said, /^Making the room Wide by Deep would put the end of Wall \d+ at x = 1,003,000 mm, past the 1,000,000 mm a design can reach from its origin\. Choose a smaller width or depth, or a corner nearer the origin\.$/);
  assert.deepEqual(p0, before);
  assert.doesNotThrow(() => addRectangleRoom(p0, { levelId: level, origin: [996_000, 0], widthName: "Wide", width: 4000, depthName: "Deep", depth: 3000 }, nid), "a corner at 996000 with 4000 of width ends exactly on the limit");
});

test("an offset wall whose distance would put it past the limit is refused in a sentence on the side that reaches past, and accepted on the side that does not (addOffsetWall)", () => {
  const p0 = validateProject(demonstration("limit-offset")), level = p0.levels[0]!.id, q = structuredClone(p0);
  const base = newWall(q, level, [0, 5000], [4000, 5000], defaultLayers());
  base.id = "base";
  q.walls.push(base);
  const p = revise(p0, q);
  const tries = (["left", "right"] as const).map((side) => ({ side, said: refusal(() => addOffsetWall(p, { baseWallId: "base", distanceName: "Gap", distance: 999_999, side }, nid)) }));
  const refused = tries.filter((t) => t.said !== "(accepted)");
  assert.equal(refused.length, 1, `one side reaches y = 1,004,999 and the other y = -994,999: ${JSON.stringify(tries)}`);
  assert.match(refused[0]!.said, /^Making Gap 999999 mm would put the (start|end) of Wall \d+ at y = 1,004,999 mm, past the 1,000,000 mm a design can reach from its origin\. Choose a smaller distance\.$/);
});

test("a relation that would put a wall past the limit is refused in a sentence naming the relation (addWallRelation)", () => {
  const p0 = relationDesign("limit-relation"), q = structuredClone(p0);
  const c = q.walls.find((w) => w.id === RELATION_WALLS.C.id)!;
  c.b = [26_000, 990_000]; // Wall C, 990,000 mm long and still inside the limit
  const p = revise(p0, q);
  const before = structuredClone(p);
  const said = refusal(() => addWallRelation(p, { wallId: RELATION_WALLS.A.id, baseWallId: RELATION_WALLS.C.id, relation: "equalLength" }, nid));
  assert.match(said, /^Keeping Wall A .*Wall C would put the end of Wall A at x = 1,010,000 mm, past the 1,000,000 mm a design can reach from its origin\. Choose another wall or another relation\.$/);
  assert.ok(isSentence(said), said);
  assert.deepEqual(p, before);
});

test("what was refused for another reason before is refused for that reason still: a door the new length would leave outside its wall keeps its own sentence", () => {
  const { p } = roomDesign();
  const q = structuredClone(p), host = q.walls.find((w) => w.id === q.constraints!.find((c) => c.kind === "rectangle")!.wallIds[0])!;
  const door = structuredClone(q.openings.find((o) => o.kind === "door")!);
  door.id = "limit-door"; door.wallId = host.id; door.tag = "D77"; door.offset = 3500; door.width = 900;
  q.openings.push(door);
  const withDoor = revise(p, q);
  const said = refusal(() => setParameter(withDoor, "Width", 3000));
  assert.match(said, /^Making Width 3000 mm would put D77 outside /);
});
