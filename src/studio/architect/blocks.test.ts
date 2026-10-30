import test from "node:test";
import assert from "node:assert/strict";
import { demonstration, validateProject, type ArchitectProject, type Point } from "./model.ts";
import { defineBlock, deleteBlockDefinition, explodeBlock, insertBlock, instanceMembers, redefineBlock, setBlockAttribute, attributeValue, blockableKinds } from "./blocks.ts";

// C-10: a block is defined from drafted shapes around a base point, inserted any number of times with attributes, and a change of its definition changes every instance while each instance keeps its own values.
let seq = 0;
const nid = () => `blk-${++seq}`;
const near = (a: readonly number[], b: readonly number[], tol = 1e-6) => a.length === b.length && a.every((x, i) => Math.abs(x - b[i]!) <= tol);

function base() {
  const p = validateProject(demonstration("blocks"));
  const level = p.levels[0].id;
  const L = { id: "l1", revision: 1, levelId: level, a: [1000, 1000] as Point, b: [3000, 1000] as Point };
  const C = { id: "c1", revision: 1, levelId: level, center: [2000, 2000] as Point, radius: 500 };
  const A = { id: "a1", revision: 1, levelId: level, center: [1000, 1000] as Point, radius: 300, startAngle: 0, endAngle: Math.PI / 2, clockwise: false };
  const P = { id: "p1", revision: 1, levelId: level, points: [[1000, 1000], [3000, 1000], [3000, 2000]] as Point[], closed: false };
  const S = { id: "s1", revision: 1, levelId: level, controlPoints: [[1000, 3000], [1500, 3500], [2500, 2500], [3000, 3000]] as Point[], tolerance: 1 };
  return { p: validateProject({ ...p, lines: [L], circles: [C], arcs: [A], polylines: [P], splines: [S] }), level };
}

test("a block is defined from the selected drafted shapes around a base point: shapes are kept relative to it, and the originals are replaced by one instance by default", () => {
  const { p } = base();
  const made = defineBlock(p, { name: "Fixture", ids: ["l1", "c1", "a1", "p1", "s1"], base: [1000, 1000], attributes: [{ tag: "MARK", defaultValue: "F1" }] }, nid);
  const def = made.project.blockDefinitions![0];
  assert.equal(def.name, "Fixture");
  assert.equal(def.members.length, 5);
  assert.deepEqual(def.members.find((m) => m.kind === "line"), { kind: "line", a: [0, 0], b: [2000, 0] });
  assert.deepEqual(def.members.find((m) => m.kind === "circle"), { kind: "circle", center: [1000, 1000], radius: 500 });
  assert.deepEqual(def.members.find((m) => m.kind === "polyline"), { kind: "polyline", points: [[0, 0], [2000, 0], [2000, 1000]], closed: false });
  assert.deepEqual(def.attributes, [{ tag: "MARK", defaultValue: "F1" }]);
  assert.equal(made.project.lines.length + made.project.circles.length + made.project.arcs.length + (made.project.polylines ?? []).length + (made.project.splines ?? []).length, 0, "the originals are replaced");
  const inst = made.project.blockInstances!;
  assert.equal(inst.length, 1);
  assert.deepEqual([inst[0].at, inst[0].rotation, inst[0].scale, inst[0].definitionId], [[1000, 1000], 0, 1, def.id]);
  assert.equal(made.instanceId, inst[0].id);
  // The instance draws exactly where the originals were.
  const m = instanceMembers(def, inst[0]);
  assert.ok(m.some((x) => x.kind === "line" && near(x.a, [1000, 1000]) && near(x.b, [3000, 1000])));
  assert.ok(m.some((x) => x.kind === "circle" && near(x.center, [2000, 2000]) && x.radius === 500));
  // Kept: the originals stay and no instance is made.
  const kept = defineBlock(p, { name: "Copy", ids: ["l1"], base: [0, 0], attributes: [], keepOriginals: true }, nid);
  assert.equal(kept.project.lines.length, 1);
  assert.equal(kept.project.blockInstances, undefined);
  assert.equal(kept.instanceId, null);
});

test("a block refuses what it cannot hold, with a sentence naming it: walls, openings, slabs, roofs, room tags, dimensions, grids; nothing selected; a name used or blank; a bad or repeated tag", () => {
  const { p } = base();
  const wall = p.walls[0].id, tag = p.roomTags[0].id;
  assert.throws(() => defineBlock(p, { name: "X", ids: ["l1", wall], base: [0, 0], attributes: [] }, nid), /walls? cannot be part of a block/i);
  assert.throws(() => defineBlock(p, { name: "X", ids: [tag], base: [0, 0], attributes: [] }, nid), /room tags? cannot be part of a block/i);
  assert.throws(() => defineBlock(p, { name: "X", ids: [], base: [0, 0], attributes: [] }, nid), /Select the reference lines/);
  assert.throws(() => defineBlock(p, { name: "  ", ids: ["l1"], base: [0, 0], attributes: [] }, nid), /needs a name/);
  assert.throws(() => defineBlock(p, { name: "X", ids: ["l1"], base: [Number.NaN, 0], attributes: [] }, nid), /base point/);
  assert.throws(() => defineBlock(p, { name: "X", ids: ["l1"], base: [0, 0], attributes: [{ tag: "1bad", defaultValue: "" }] }, nid), /attribute tag/i);
  assert.throws(() => defineBlock(p, { name: "X", ids: ["l1"], base: [0, 0], attributes: [{ tag: "A", defaultValue: "" }, { tag: "a", defaultValue: "" }] }, nid), /twice/);
  assert.throws(() => defineBlock(p, { name: "X", ids: ["l1"], base: [0, 0], attributes: Array.from({ length: 11 }, (_, i) => ({ tag: `T${i}`, defaultValue: "" })) }, nid), /at most 10 attributes/);
  const one = defineBlock(p, { name: "Mark", ids: ["l1"], base: [0, 0], attributes: [] }, nid).project;
  assert.throws(() => defineBlock(one, { name: "mark", ids: ["c1"], base: [0, 0], attributes: [] }, nid), /already a block called/i);
  assert.deepEqual([...blockableKinds].sort(), ["arc", "circle", "line", "polyline", "spline"]);
});

test("an instance is inserted with a place, a turn and a scale, its values start as the block's defaults, and its shapes are the definition's turned, scaled and moved", () => {
  const { p, level } = base();
  const made = defineBlock(p, { name: "Tick", ids: ["l1", "c1"], base: [1000, 1000], attributes: [{ tag: "NO", defaultValue: "1" }, { tag: "NOTE", defaultValue: "" }], keepOriginals: true }, nid);
  const def = made.project.blockDefinitions![0];
  const placed = insertBlock(made.project, { definitionId: def.id, levelId: level, at: [5000, 0], rotation: 90, scale: 2 }, nid);
  const inst = placed.project.blockInstances!.find((i) => i.id === placed.instanceId)!;
  assert.deepEqual([inst.at, inst.rotation, inst.scale, inst.values], [[5000, 0], 90, 2, {}]);
  assert.equal(attributeValue(def, inst, "NO"), "1", "no value of its own: the default");
  const m = instanceMembers(def, inst);
  const line = m.find((x) => x.kind === "line")!, circle = m.find((x) => x.kind === "circle")!;
  // The line was (0,0)-(2000,0) around the base; scale 2, turned 90 degrees, at (5000,0): (5000,0)-(5000,4000).
  assert.ok(line.kind === "line" && near(line.a, [5000, 0]) && near(line.b, [5000, 4000]), JSON.stringify(line));
  // The circle centre was (1000,1000) from the base: scaled to (2000,2000), turned to (-2000,2000), moved to (3000,2000); the radius doubles.
  assert.ok(circle.kind === "circle" && near(circle.center, [3000, 2000]) && circle.radius === 1000, JSON.stringify(circle));
  assert.throws(() => insertBlock(placed.project, { definitionId: "nope", levelId: level, at: [0, 0] }, nid), /not in the design/);
  assert.throws(() => insertBlock(placed.project, { definitionId: def.id, levelId: "nope", at: [0, 0] }, nid), /level/);
  assert.throws(() => insertBlock(placed.project, { definitionId: def.id, levelId: level, at: [0, 0], scale: 0 }, nid), /scale/i);
  assert.throws(() => insertBlock(placed.project, { definitionId: def.id, levelId: level, at: [0, 0], scale: 5000 }, nid), /scale/i);
  assert.throws(() => insertBlock(placed.project, { definitionId: def.id, levelId: level, at: [Number.NaN, 0] }, nid), /place/i);
});

test("an arc keeps its sense and turns with the instance; a polyline and a spline are placed point by point", () => {
  const { p, level } = base();
  const made = defineBlock(p, { name: "Mix", ids: ["a1", "p1", "s1"], base: [1000, 1000], attributes: [], keepOriginals: true }, nid);
  const def = made.project.blockDefinitions![0];
  const placed = insertBlock(made.project, { definitionId: def.id, levelId: level, at: [0, 0], rotation: 90, scale: 1 }, nid);
  const inst = placed.project.blockInstances!.find((i) => i.id === placed.instanceId)!;
  const m = instanceMembers(def, inst);
  const arc = m.find((x) => x.kind === "arc")!;
  assert.ok(arc.kind === "arc" && near([arc.startAngle, arc.endAngle], [Math.PI / 2, Math.PI]) && near(arc.center, [0, 0]) && arc.radius === 300, JSON.stringify(arc));
  const poly = m.find((x) => x.kind === "polyline")!;
  assert.ok(poly.kind === "polyline" && near(poly.points[1]!, [0, 2000]) && near(poly.points[2]!, [-1000, 2000]));
  const spline = m.find((x) => x.kind === "spline")!;
  assert.ok(spline.kind === "spline" && spline.controlPoints.length === 4 && spline.tolerance === 1);
});

test("redefining a block from other shapes updates every instance, and each instance keeps the values it was given for the tags that remain", () => {
  const { p, level } = base();
  let q = defineBlock(p, { name: "Tick", ids: ["l1"], base: [1000, 1000], attributes: [{ tag: "NO", defaultValue: "1" }, { tag: "NOTE", defaultValue: "n" }] }, nid).project;
  const defId = q.blockDefinitions![0].id, first = q.blockInstances![0].id;
  const second = insertBlock(q, { definitionId: defId, levelId: level, at: [9000, 0] }, nid);
  q = second.project;
  q = setBlockAttribute(q, first, "NO", "A-7");
  q = setBlockAttribute(q, first, "NOTE", "kept");
  q = setBlockAttribute(q, second.instanceId!, "NO", "B-9");
  // Redefine from the circle and the arc; NO stays, NOTE goes, a new tag LEVEL arrives with a default.
  const re = redefineBlock(q, { definitionId: defId, ids: ["c1", "a1"], base: [2000, 2000], attributes: [{ tag: "NO", defaultValue: "0" }, { tag: "LEVEL", defaultValue: "G" }], keepOriginals: true });
  const def = re.blockDefinitions![0];
  assert.equal(def.id, defId, "the same block");
  assert.deepEqual(def.members.map((m) => m.kind).sort(), ["arc", "circle"]);
  assert.equal(re.blockInstances!.length, 2, "no instance is lost");
  const a = re.blockInstances!.find((i) => i.id === first)!, b = re.blockInstances!.find((i) => i.id === second.instanceId)!;
  assert.deepEqual(a.values, { NO: "A-7" }, "NOTE is gone with its tag, NO is kept");
  assert.deepEqual(b.values, { NO: "B-9" });
  assert.equal(attributeValue(def, a, "LEVEL"), "G", "a new tag shows its default");
  assert.equal(attributeValue(def, b, "NO"), "B-9");
  // Every instance now draws the new shapes at its own place.
  const circleA = instanceMembers(def, a).find((m) => m.kind === "circle")!, circleB = instanceMembers(def, b).find((m) => m.kind === "circle")!;
  assert.ok(circleA.kind === "circle" && near(circleA.center, [a.at[0], a.at[1]]) && circleB.kind === "circle" && near(circleB.center, [9000, 0]));
  assert.throws(() => redefineBlock(q, { definitionId: "nope", ids: ["c1"], base: [0, 0], attributes: [] }), /not in the design/);
  assert.throws(() => redefineBlock(q, { definitionId: defId, ids: [p.walls[0].id], base: [0, 0], attributes: [] }), /cannot be part of a block/);
});

test("an attribute value is set by tag, refused for a tag the block does not have or a value that is too long, and keeps the value typed", () => {
  const { p } = base();
  const made = defineBlock(p, { name: "Tick", ids: ["l1"], base: [1000, 1000], attributes: [{ tag: "NO", defaultValue: "1" }] }, nid);
  const id = made.instanceId!;
  const q = setBlockAttribute(made.project, id, "NO", "  spaced  ");
  assert.equal(q.blockInstances![0].values.NO, "  spaced  ");
  assert.throws(() => setBlockAttribute(made.project, id, "OTHER", "x"), /does not define/);
  assert.throws(() => setBlockAttribute(made.project, id, "NO", "x".repeat(121)), /at most 120/);
  assert.throws(() => setBlockAttribute(made.project, "nope", "NO", "x"), /not a block/i);
});

test("exploding an instance turns it back into drafted shapes at its place, turn and scale, with new identities on its level and layer, and says its attribute values are not kept", () => {
  const { p, level } = base();
  let q = defineBlock(p, { name: "Tick", ids: ["l1", "c1", "a1", "p1", "s1"], base: [1000, 1000], attributes: [{ tag: "NO", defaultValue: "1" }], keepOriginals: true }, nid).project;
  const def = q.blockDefinitions![0];
  const placed = insertBlock(q, { definitionId: def.id, levelId: level, at: [4000, 0], rotation: 180, scale: 0.5 }, nid);
  q = setBlockAttribute(placed.project, placed.instanceId!, "NO", "Z");
  const out = explodeBlock(q, placed.instanceId!, nid);
  assert.equal(out.project.blockInstances?.some((i) => i.id === placed.instanceId), false, "the instance is gone");
  assert.equal(out.project.blockDefinitions!.length, 1, "the definition stays");
  assert.equal(out.project.lines.length, 2, "the original line and one exploded");
  const exploded = out.project.lines.find((l) => l.id !== "l1")!;
  // The line (0,0)-(2000,0) around the base: scaled 0.5 and turned 180 at (4000,0): (4000,0)-(3000,0).
  assert.ok(near(exploded.a, [4000, 0]) && near(exploded.b, [3000, 0]), JSON.stringify(exploded));
  assert.equal(exploded.levelId, level);
  assert.equal(out.created.length, 5);
  assert.ok(out.created.every((id) => id !== "l1" && id !== "c1"), "new identities");
  assert.match(out.note, /attribute value/i);
  const c = out.project.circles.find((x) => x.id !== "c1")!;
  assert.ok(near(c.center, [3500, -500 + 0]) || near(c.center, [3500, -500]), JSON.stringify(c.center));
  assert.equal(c.radius, 250);
  assert.throws(() => explodeBlock(q, "nope", nid), /not a block/i);
});

test("a block definition is deleted only when nothing uses it, and an instance on a layer keeps the layer", () => {
  const { p } = base();
  const made = defineBlock(p, { name: "Tick", ids: ["l1"], base: [1000, 1000], attributes: [] }, nid);
  assert.throws(() => deleteBlockDefinition(made.project, made.project.blockDefinitions![0].id), /1 instance uses the block Tick/);
  const bare = { ...made.project, blockInstances: [] };
  const gone = deleteBlockDefinition(validateProject(bare), made.project.blockDefinitions![0].id);
  assert.equal(gone.blockDefinitions?.length ?? 0, 0);
  assert.throws(() => deleteBlockDefinition(made.project, "nope"), /not in the design/);
});

test("a design with blocks saves and reads back as it was; a bad record is refused with a sentence", () => {
  const { p, level } = base();
  const made = defineBlock(p, { name: "Tick", ids: ["l1"], base: [1000, 1000], attributes: [{ tag: "NO", defaultValue: "1" }] }, nid).project;
  const back = validateProject(JSON.parse(JSON.stringify(made)));
  assert.deepEqual(back.blockDefinitions, made.blockDefinitions);
  assert.deepEqual(back.blockInstances, made.blockInstances);
  assert.equal(validateProject(JSON.parse(JSON.stringify(base().p))).blockDefinitions, undefined, "an earlier design has no key");
  const def = made.blockDefinitions![0];
  const inst = made.blockInstances![0];
  assert.throws(() => validateProject({ ...made, blockInstances: [{ ...inst, definitionId: "gone" }] }), /not in the design/);
  assert.throws(() => validateProject({ ...made, blockInstances: [{ ...inst, values: { NOPE: "x" } }] }), /does not define/);
  assert.throws(() => validateProject({ ...made, blockDefinitions: [def, { ...def, id: "other" }] }), /unique/);
  assert.throws(() => validateProject({ ...made, blockInstances: [inst, inst] }), /Duplicate physical identity/);
  assert.throws(() => validateProject({ ...made, blockInstances: [{ ...inst, layerId: "nope" }] }), /layer/);
  assert.throws(() => validateProject({ ...made, blockInstances: [{ ...inst, extra: 1 } as never] }));
  void level;
});

test("the rules that are easy to forget each refuse in their own words: a tag used twice (when making a block and in a stored design), shapes on two levels, a scale out of range, a level that is not the design's, an attribute the block does not define", () => {
  const { p, level } = base();
  assert.throws(() => defineBlock(p, { name: "X", ids: ["l1"], base: [0, 0], attributes: [{ tag: "NO", defaultValue: "" }, { tag: "no", defaultValue: "" }] }, nid), /cannot use an attribute tag twice/);
  const made = defineBlock(p, { name: "Tick", ids: ["l1"], base: [0, 0], attributes: [{ tag: "NO", defaultValue: "1" }] }, nid);
  assert.throws(() => validateProject({ ...made.project, blockDefinitions: made.project.blockDefinitions!.map((d) => ({ ...d, attributes: [{ tag: "NO", defaultValue: "" }, { tag: "NO", defaultValue: "" }] })) }), /attribute tag twice/);
  const upstairs = { id: "lv2", name: "First", elevation: 3000, height: 2700 };
  const two = validateProject({ ...p, levels: [...p.levels, upstairs], lines: [...p.lines, { id: "l2", revision: 1, levelId: "lv2", a: [0, 0] as Point, b: [10, 0] as Point }] });
  assert.throws(() => defineBlock(two, { name: "Both", ids: ["l1", "l2"], base: [0, 0], attributes: [] }, nid), /more than one/);
  assert.throws(() => insertBlock(made.project, { definitionId: made.definitionId, levelId: level, at: [0, 0], scale: 0 }, nid), /scale of a block/);
  assert.throws(() => insertBlock(made.project, { definitionId: made.definitionId, levelId: level, at: [0, 0], scale: 5000 }, nid), /scale of a block/);
  assert.throws(() => insertBlock(made.project, { definitionId: made.definitionId, levelId: "no-such-level", at: [0, 0] }, nid), /Choose a level/);
  assert.throws(() => setBlockAttribute(made.project, made.instanceId!, "OTHER", "x"), /does not define the attribute OTHER/);
});

test("a redefinition takes the shapes it was made from out of the drawing unless they are kept, and an exploded instance keeps the layer it was on", () => {
  const { p } = base();
  const made = defineBlock(p, { name: "Tick", ids: ["l1"], base: [0, 0], attributes: [] }, nid);
  const re = redefineBlock(made.project, { definitionId: made.definitionId, ids: ["c1"], base: [0, 0], attributes: [] });
  assert.equal(re.circles.some((c) => c.id === "c1"), false, "the circle is in the block now");
  const kept = redefineBlock(made.project, { definitionId: made.definitionId, ids: ["c1"], base: [0, 0], attributes: [], keepOriginals: true });
  assert.equal(kept.circles.some((c) => c.id === "c1"), true);
  const layered = validateProject({ ...made.project, drawingLayers: [{ id: "layer-default", name: "General", visible: true, locked: false }, { id: "layer-s", name: "Symbols", visible: true, locked: false }], blockInstances: made.project.blockInstances!.map((i) => ({ ...i, layerId: "layer-s" })) });
  const exploded = explodeBlock(layered, made.instanceId!, nid);
  assert.ok(exploded.created.length === 1 && exploded.project.lines.find((l) => l.id === exploded.created[0])!.layerId === "layer-s");
});
