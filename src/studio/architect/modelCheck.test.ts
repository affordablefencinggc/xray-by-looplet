import test from "node:test";
import assert from "node:assert/strict";
import { demonstration, emptyProject, validateProject, type ArchitectProject, type Wall } from "./model.ts";
import { checkModel, explainRefusedDesign } from "./modelCheck.ts";
import { designQuantities, rooms } from "./geometry.ts";
import { exportIfc } from "./ifc.ts";
import { exportDxf } from "./exchange.ts";

// Q-04: the model check names duplicate walls, overlapping walls and open rooms in words, and leaves a sound model alone.
const base = emptyProject("job-q04");
const L = base.levels[0].id;
const wall = (id: string, a: [number, number], b: [number, number], extra: Partial<Wall> = {}): Wall => ({
  id, revision: 1, levelId: L, name: id, a, b, height: 2700,
  layers: [{ id: "l-" + id, name: "Brickwork", thickness: 110, kind: "solid", hatch: "brick", densityKgM3: null, rateM2: null, supplierReference: "", rateRevision: "", wastePercent: 0 }],
  ...extra,
} as unknown as Wall);
const room = (id: string, name: string, point: [number, number]) => ({ id, levelId: L, name, point }) as ArchitectProject["roomTags"][number];
const box = (): Wall[] => [wall("n", [0, 4000], [5000, 4000]), wall("e", [5000, 4000], [5000, 0]), wall("s", [5000, 0], [0, 0]), wall("w", [0, 0], [0, 4000])];
const project = (walls: Wall[], roomTags: ArchitectProject["roomTags"] = []): ArchitectProject => ({ ...base, walls, roomTags });

test("a sound closed room reports nothing", () => {
  assert.deepEqual(checkModel(project(box(), [room("r", "Studio", [2500, 2000])])), []);
});

test("a wall drawn twice is a duplicate, in either direction, and says what that costs", () => {
  for (const second of [wall("dup", [0, 0], [5000, 0]), wall("dup", [5000, 0], [0, 0])]) {
    const issues = checkModel(project([wall("a", [0, 0], [5000, 0]), second]));
    assert.equal(issues.length, 1);
    assert.equal(issues[0].code, "duplicate-wall");
    assert.match(issues[0].message, /hidden duplicate surface/);
    assert.match(issues[0].message, /adds 27\.00 m2 of wall face where 13\.50 m2 is drawn/, "the numbers are measured, not assumed");
    assert.doesNotMatch(issues[0].message, /count twice/, "the design quantities do not count a duplicate twice, so the message must not say they do");
  }
});

test("walls overlapping along one line are reported with the length; walls that only meet at an end are not", () => {
  const overlap = checkModel(project([wall("a", [0, 0], [5000, 0]), wall("b", [3000, 0], [8000, 0])]));
  assert.deepEqual(overlap.map(i => i.code), ["overlapping-walls"]);
  assert.match(overlap[0].message, /overlap for 2000 mm/);
  assert.deepEqual(checkModel(project([wall("a", [0, 0], [5000, 0]), wall("b", [5000, 0], [8000, 0])])), [], "end to end is fine");
  // The walls here are 110 mm thick, so centre lines 100 mm apart is NOT "apart": the solids share a 10 mm strip (0.05 m2) and are reported by the wall-solids test further down.
  // This control used 100 mm before that test existed; walls whose centre lines are 300 mm apart really are apart.
  assert.deepEqual(checkModel(project([wall("a", [0, 0], [5000, 0]), wall("b", [0, 300], [5000, 300])])), [], "parallel but apart is fine");
});

test("a demolished wall and the new wall that replaces it may share a line", () => {
  const lifecycle = (status: string) => ({ status }) as unknown as Wall["lifecycle"];
  assert.deepEqual(checkModel(project([wall("old", [0, 0], [5000, 0], { lifecycle: lifecycle("demolished") }), wall("new", [0, 0], [5000, 0], { lifecycle: lifecycle("new") })])), []);
});

test("a room with a wall missing on one side is open and names the side; a room with no walls says so", () => {
  const open = checkModel(project(box().filter(w => w.id !== "e"), [room("r", "Studio", [2500, 2000])]));
  assert.deepEqual(open.map(i => i.code), ["open-room"]);
  assert.match(open[0].message, /Room "Studio" .* has no wall to its east, so it is not enclosed/);
  assert.match(checkModel(project([], [room("r", "Hall", [10, 10])]))[0].message, /has no walls on its level/);
});

test("a room on another level is not judged by this level's walls", () => {
  const p = project(box(), [{ ...room("r", "Upstairs", [2500, 2000]), levelId: "lvl-2" }]);
  p.levels = [...p.levels, { id: "lvl-2", name: "First", elevation: 2700, height: 2700 }];
  assert.match(checkModel(p)[0].message, /no walls on its level/);
});

// ---------------------------------------------------------------------------------------------------------------------------------
// Q-04 (second slice): what the first check could not see. Every number below is measured on a synthetic design with the app's own geometry.
// ---------------------------------------------------------------------------------------------------------------------------------
const slab = (id: string, name: string, x0: number, y0: number, x1: number, y1: number, extra: Record<string, unknown> = {}) =>
  ({ id, revision: 1, levelId: L, name, points: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], thickness: 150, offset: 0, material: "Concrete", ...extra }) as unknown as ArchitectProject["slabs"][number];
const roof = (id: string, name: string, x0: number, y0: number, x1: number, y1: number, extra: Record<string, unknown> = {}) =>
  ({ id, revision: 1, levelId: L, name, points: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], offset: 2700, eaves: 450, fasciaHeight: 140, fasciaThickness: 20, gutterEnabled: true, gutterWidth: 125, gutterDepth: 90, gutterThickness: 1.2,
    edges: [0, 1, 2, 3].map(() => ({ pitch: 22.5, gable: false })), ...extra }) as unknown as ArchitectProject["roofs"][number];
const withSlabs = (p: ArchitectProject, slabs: ArchitectProject["slabs"], roofs: ArchitectProject["roofs"] = []): ArchitectProject => ({ ...p, slabs, roofs });
// A 5000 x 4000 room whose south wall stops `gap` mm short of the west wall (walls 110 mm thick).
const boxWithSouthGap = (gap: number): Wall[] => [wall("n", [0, 4000], [5000, 4000]), wall("e", [5000, 4000], [5000, 0]), wall("s", [5000, 0], [gap, 0]), wall("w", [0, 0], [0, 4000])];
const codes = (issues: Array<{ code: string }>) => issues.map(i => i.code);

test("a room that looks closed to the four-direction test but is open at a corner is found, with the break named in mm", () => {
  // 100 mm between the end of the south wall and the west wall: the app finds NO room here (rooms() returns none), and the first version of this check found nothing wrong.
  const p = project(boxWithSouthGap(100), [room("r", "Studio", [2500, 2000])]);
  assert.deepEqual(rooms(p, L), [], "the app itself computes no room for this plan");
  const issues = checkModel(p);
  assert.deepEqual(codes(issues), ["room-not-enclosed"]);
  const m = issues[0].message;
  assert.match(m, /Room "Studio" on level Ground is not enclosed: the walls around it do not form a closed loop, so the app finds no floor area for it\./);
  assert.match(m, /wall "s" ends at \(100, 0\) mm, 100 mm from the centre line of wall "w" \(45 mm clear of its face\)/);
  assert.equal(issues[0].numbers?.gapMm, 100);
  assert.equal(issues[0].numbers?.clearMm, 45);
  assert.deepEqual([...issues[0].elements].sort(), ["r", "s", "w"]);
});

test("a gap smaller than half the wall thickness is closed by the walls themselves, and so is a corner that overshoots", () => {
  assert.deepEqual(checkModel(project(boxWithSouthGap(50), [room("r", "Studio", [2500, 2000])])), [], "50 mm is inside half of 110 mm: the app closes the room");
  const overshoot = [wall("n", [-200, 4000], [5200, 4000]), wall("e", [5000, 4300], [5000, -300]), wall("s", [5200, 0], [-200, 0]), wall("w", [0, -300], [0, 4300])];
  assert.deepEqual(checkModel(project(overshoot, [room("r", "Studio", [2500, 2000])])), [], "walls running past each other still enclose the room");
});

test("a wall that stops short of the BODY of another wall (a T junction that does not touch) is measured against that wall", () => {
  // An open gap inside a closed box is not a defect in the box.
  const partition = [...box(), wall("p1", [2500, 0], [2500, 1900]), wall("p2", [2500, 4000], [2500, 2100])];
  assert.deepEqual(checkModel(project(partition, [room("a", "West", [1200, 2000]), room("b", "East", [3800, 2000])])), []);
  // The east wall stops 300 mm short of the north wall: not enclosed, and the break is measured to the body of the north wall.
  const broken = [wall("n", [0, 4000], [6000, 4000]), wall("e", [5000, 3700], [5000, 0]), wall("s", [5000, 0], [0, 0]), wall("w", [0, 0], [0, 4000])];
  const issues = checkModel(project(broken, [room("r", "Studio", [2500, 2000])]));
  assert.deepEqual(codes(issues), ["room-not-enclosed"]);
  assert.match(issues[0].message, /wall "e" ends at \(5000, 3700\) mm, 300 mm from the centre line of wall "n" \(245 mm clear of its face\)/);
});

test("the demonstration design reports nothing", () => {
  assert.deepEqual(checkModel(demonstration("job-demo")), []);
});

test("a room tag placed inside a wall is named, not reported as an open room", () => {
  const issues = checkModel(project(box(), [room("r", "Studio", [0, 2000])]));
  assert.deepEqual(codes(issues), ["room-tag-in-wall"]);
  assert.match(issues[0].message, /Room tag "Studio" on level Ground sits inside wall "w"/);
  assert.match(issues[0].message, /Move the tag into the room/);
});

test("a duplicate wall says what the design quantities take, measured, and that the plan and the exports contain both", async () => {
  const dup = project([wall("a", [0, 0], [5000, 0]), wall("b", [0, 0], [5000, 0])]);
  const q = designQuantities(dup).rows;
  const faceOf = (id: string) => Math.max(...q.filter(r => r.wallId === id).map(r => r.areaM2));
  assert.equal(faceOf("a").toFixed(2), "13.50");
  assert.equal(faceOf("b").toFixed(2), "0.00", "the second wall adds nothing to the design quantities: the first message was wrong to say the area counts twice");
  const issues = checkModel(dup);
  assert.deepEqual(codes(issues), ["duplicate-wall"]);
  assert.match(issues[0].message, /The design quantities count 13\.50 m2 for "a" and 0\.00 m2 for "b"/);
  assert.match(issues[0].message, /a program reading those files adds 27\.00 m2 of wall face where 13\.50 m2 is drawn/);
  assert.doesNotMatch(issues[0].message, /count twice/);
  assert.deepEqual([issues[0].numbers?.listedM2, issues[0].numbers?.drawnM2], [27, 13.5]);
  // The claim that the exports contain both walls is itself checked against the real exporter.
  assert.equal((exportIfc(dup).match(/IFCWALL\(/g) ?? []).length, 2, "the IFC export lists the wall twice");
  assert.equal((exportIfc(project([wall("a", [0, 0], [5000, 0])])).match(/IFCWALL\(/g) ?? []).length, 1);
  const polylines = async (p: ArchitectProject) => ((await exportDxf(p)).match(/LWPOLYLINE/g) ?? []).length;
  assert.equal(await polylines(dup), 2, "the DXF export draws the wall twice");
  assert.equal(await polylines(project([wall("a", [0, 0], [5000, 0])])), 1);
});

test("overlapping walls report the overlap length, what the design quantities count for each, and what the exports add up to", () => {
  const p = project([wall("a", [0, 0], [5000, 0]), wall("b", [3000, 0], [8000, 0])]);
  const q = designQuantities(p).rows, faceOf = (id: string) => Math.max(...q.filter(r => r.wallId === id).map(r => r.areaM2));
  assert.equal(faceOf("a").toFixed(2), "13.50");
  assert.equal(faceOf("b").toFixed(2), "8.10", "the overlapped 2000 mm is taken out of the second wall");
  const issues = checkModel(p);
  assert.deepEqual(codes(issues), ["overlapping-walls"]);
  assert.match(issues[0].message, /overlap for 2000 mm/);
  assert.match(issues[0].message, /The design quantities count 13\.50 m2 for "a" and 8\.10 m2 for "b"/);
  assert.match(issues[0].message, /a program reading those files adds 27\.00 m2 of wall face where 21\.60 m2 is drawn/);
  assert.deepEqual([issues[0].numbers?.overlapMm, issues[0].numbers?.listedM2, issues[0].numbers?.drawnM2], [2000, 27, 21.6]);
});

test("two slabs that overlap are found with the area counted twice; touching slabs, separate heights and replacement pairs are not", () => {
  const a = slab("s1", "Slab A", 0, 0, 5000, 4000), b = slab("s2", "Slab B", 3000, 0, 8000, 4000);
  const p = withSlabs(project([]), [a, b]);
  assert.deepEqual(designQuantities(p).rows.map(r => r.areaM2), [20, 20], "the design quantities list both slabs in full: 40 m2 for 32 m2 of floor");
  const issues = checkModel(p);
  assert.deepEqual(codes(issues), ["overlapping-slabs"]);
  assert.match(issues[0].message, /Slabs "Slab A" and "Slab B" on level Ground overlap over 8\.00 m2/);
  assert.match(issues[0].message, /list 20\.00 m2 and 20\.00 m2 but together they cover 32\.00 m2, so 8\.00 m2 of slab is counted twice/);
  assert.deepEqual([issues[0].numbers?.overlapM2, issues[0].numbers?.listedM2, issues[0].numbers?.coveredM2], [8, 40, 32]);
  assert.deepEqual(checkModel(withSlabs(project([]), [a, slab("s3", "Slab C", 5000, 0, 9000, 4000)])), [], "slabs that only meet at an edge are fine");
  assert.deepEqual(checkModel(withSlabs(project([]), [a, slab("s4", "Slab D", 3000, 0, 8000, 4000, { offset: 3000 })])), [], "a slab a storey above is a different floor");
  const life = (status: string) => ({ lifecycle: { status, reference: "r" } });
  assert.deepEqual(checkModel(withSlabs(project([]), [slab("o", "Old", 0, 0, 5000, 4000, life("demolished")), slab("n", "New", 0, 0, 5000, 4000, life("new"))])), []);
});

test("two roofs on one level and one height that overlap in plan are found with the shared plan area", () => {
  const r1 = roof("r1", "Roof A", 0, 0, 5000, 4000), r2 = roof("r2", "Roof B", 3000, 0, 8000, 4000);
  const issues = checkModel(withSlabs(project([]), [], [r1, r2]));
  assert.deepEqual(codes(issues), ["overlapping-roofs"]);
  assert.match(issues[0].message, /Roofs "Roof A" and "Roof B" on level Ground overlap over 8\.00 m2 in plan/);
  assert.equal(issues[0].numbers?.overlapM2, 8);
  assert.deepEqual(checkModel(withSlabs(project([]), [], [r1, roof("r3", "Roof C", 3000, 0, 8000, 4000, { offset: 5400 })])), [], "a roof at another height is a different roof");
});

test("a room outside every floor slab is named when slabs exist; a design with no slabs at all is not nagged", () => {
  const walls = [...box(), wall("mid", [2500, 0], [2500, 4000])];
  const tags = [room("w", "West", [1200, 2000]), room("e", "East", [3800, 2000])];
  const half = withSlabs(project(walls, tags), [slab("s", "Floor", 2500, 0, 5000, 4000)]);
  const issues = checkModel(half);
  assert.deepEqual(codes(issues), ["room-no-floor"]);
  assert.match(issues[0].message, /Room "West" on level Ground is not over any floor slab/);
  assert.match(issues[0].message, /its floor area is missing from the slab quantity/);
  assert.deepEqual(checkModel(project(walls, tags)), [], "no slabs drawn at all: nothing is claimed");
  assert.deepEqual(checkModel(withSlabs(project(walls, tags), [slab("s", "Floor", 0, 0, 5000, 4000)])), []);
});

test("a wall whose layers are all voids has no material to count and says so", () => {
  const hollow = wall("hollow", [0, 0], [5000, 0], { layers: [{ id: "c", name: "Cavity", thickness: 50, kind: "void", hatch: "none", densityKgM3: null, rateM2: null, supplierReference: "", rateRevision: "", wastePercent: 0 }] as unknown as Wall["layers"] });
  const issues = checkModel(project([hollow]));
  assert.deepEqual(codes(issues), ["wall-no-material"]);
  assert.match(issues[0].message, /Wall "hollow" on level Ground has only void layers/);
});

// ---------------------------------------------------------------------------------------------------------------------------------
// A design the loader refuses: the loader stops at the first problem in a few words; explainRefusedDesign lists every problem it can find.
// ---------------------------------------------------------------------------------------------------------------------------------
const refused = (mutate: (d: Record<string, any>) => void): string => {
  const d = JSON.parse(JSON.stringify(demonstration("job-refusal")));
  mutate(d);
  const raw = JSON.stringify(d);
  assert.throws(() => validateProject(JSON.parse(raw)), "the loader really does refuse this design");
  return raw;
};

test("a slab that crosses itself is refused by the loader and explained by edge, with the crossing point", () => {
  const raw = refused(d => { d.slabs[0].points = [[0, 0], [9000, 6000], [9000, 0], [0, 4000]]; });
  assert.throws(() => validateProject(JSON.parse(raw)), /Boundary crosses itself/);
  const found = explainRefusedDesign(raw);
  assert.deepEqual(found.map(f => f.code), ["boundary-crosses-itself"]);
  assert.match(found[0].message, /The slab "Ground slab" crosses itself: edge 1 \(0, 0\)-\(9000, 6000\) crosses edge 3 \(9000, 0\)-\(0, 4000\) at about \(3600, 2400\)\./);
  assert.match(found[0].message, /Redraw its outline so the edges only meet at corners/);
  // A perfectly symmetric bow-tie has two lobes that cancel out: the loader then says only that the boundary has no area.
  const symmetric = refused(d => { d.slabs[0].points = [[0, 0], [9000, 6000], [9000, 0], [0, 6000]]; });
  assert.throws(() => validateProject(JSON.parse(symmetric)), /Boundary has no area/);
  assert.deepEqual(explainRefusedDesign(symmetric).map(f => f.code).sort(), ["boundary-crosses-itself", "boundary-no-area"]);
});

test("an opening that does not fit its wall is explained with where it runs and how long the wall is", () => {
  const raw = refused(d => { const door = d.openings.find((o: any) => o.tag === "D01"); door.offset = 8500; door.height = 3000; });
  const found = explainRefusedDesign(raw);
  const codesFound = found.map(f => f.code);
  assert.ok(codesFound.includes("opening-outside-wall") && codesFound.includes("opening-too-tall"), codesFound.join(", "));
  assert.match(found.find(f => f.code === "opening-outside-wall")!.message, /Opening "D01" \(1800 mm wide, centred 8500 mm along\) runs from 7600 mm to 9400 mm but its wall "Wall 3" is only 9000 mm long/);
});

test("several problems are listed together, where the loader would name only the first", () => {
  const raw = refused(d => {
    d.slabs[0].points = [[0, 0], [9000, 6000], [9000, 0], [0, 6000]];
    d.openings[1].offset = -100;
    d.walls[1].id = d.walls[0].id;
  });
  const found = explainRefusedDesign(raw);
  assert.ok(found.length >= 3, "found " + found.map(f => f.code).join(", "));
  for (const code of ["boundary-crosses-itself", "opening-outside-wall", "duplicate-identity"]) assert.ok(found.some(f => f.code === code), "names " + code + ": " + found.map(f => f.code).join(", "));
});

test("a value the loader rejects by type is named by element and field, not as a bare list of numbers", () => {
  const raw = refused(d => { d.walls[2].height = -5; });
  const found = explainRefusedDesign(raw);
  const rule = found.find(f => f.code === "loader-rule");
  assert.ok(rule, found.map(f => f.code).join(", "));
  assert.match(rule.message, /^The wall "Wall 3": height /);
});

test("text that is not JSON, and a record that is not an object, are said plainly; a sound design needs no explanation", () => {
  assert.match(explainRefusedDesign("{ not json")[0].message, /^The saved design is not readable text/);
  assert.match(explainRefusedDesign("42")[0].message, /not a design record at all/);
  assert.deepEqual(explainRefusedDesign(null), []);
  assert.deepEqual(explainRefusedDesign(JSON.stringify(demonstration("job-sound"))), []);
});

test("a demolished wall no longer encloses a room, even though the app still draws it", () => {
  const lifecycle = { status: "demolished", reference: "demolition notice" } as unknown as Wall["lifecycle"];
  const walls = box().map(w => (w.id === "e" ? { ...w, lifecycle } : w));
  const issues = checkModel(project(walls, [room("r", "Studio", [2500, 2000])]));
  assert.deepEqual(codes(issues), ["open-room"]);
  assert.match(issues[0].message, /no wall to its east/);
});

test("the numbers a finding reports are the numbers the quantities hold: a wall of another height changes the drawn area", () => {
  const tall = wall("tall", [0, 0], [5000, 0], { height: 3000 }), low = wall("low", [0, 0], [5000, 0], { height: 2400 });
  const issues = checkModel(project([tall, low]));
  assert.equal(issues[0].code, "duplicate-wall");
  assert.deepEqual([issues[0].numbers?.listedM2, issues[0].numbers?.drawnM2], [27, 15], "listed 15.0 + 12.0 m2; the 2400 mm wall lies inside the 3000 mm wall, so 15.0 m2 is drawn");
});

// ---------------------------------------------------------------------------------------------------------------------------------
// Q-04 (wall solids): walls whose solids overlap although they do not lie on one line. The first overlap test only compared walls on ONE line (within 1 mm).
// The arithmetic is written out next to each case; the footprint of a wall is its centre line widened by its thickness, with square ends.
// ---------------------------------------------------------------------------------------------------------------------------------
const thick = (id: string, thickness: number) => [{ id: "l-" + id, name: "Brickwork", thickness, kind: "solid", hatch: "brick", densityKgM3: null, rateM2: null, supplierReference: "", rateRevision: "", wastePercent: 0 }] as unknown as Wall["layers"];
const wallT = (id: string, a: [number, number], b: [number, number], thickness = 200, extra: Partial<Wall> = {}) => wall(id, a, b, { layers: thick(id, thickness), ...extra });

test("a wall parallel to another with its centre line 100 mm off is reported with the shared area, in words and numbers", () => {
  // Two 200 mm walls, 6000 mm long, centre lines 100 mm apart: they share a strip 200 - 100 = 100 mm deep over 6000 mm = 600000 mm2 = 0.60 m2.
  const issues = checkModel(project([wallT("south", [0, 0], [6000, 0]), wallT("parallel", [0, 100], [6000, 100])]));
  assert.deepEqual(codes(issues), ["overlapping-wall-solids"]);
  assert.deepEqual(issues[0].elements, ["south", "parallel"]);
  assert.match(issues[0].message, /^Walls "south" and "parallel" on level Ground do not lie on one line, but their solids overlap: they share 0\.60 m2 of plan along 6000 mm/);
  assert.match(issues[0].message, /centre lines are 100 mm apart and the walls are 200 mm and 200 mm thick/);
  assert.match(issues[0].message, /Move one so their centre lines are at least 200 mm apart \(they then only touch\), or delete one\./);
  assert.deepEqual([issues[0].numbers?.sharedM2, issues[0].numbers?.sharedLengthMm, issues[0].numbers?.centreLinesApartMm], [0.6, 6000, 100]);
});

test("a wall 2 mm off the line of another (so the old 1 mm line test skips it) is reported: 198 mm of depth over 3000 mm = 0.59 m2", () => {
  // y in [-100, 100] and y in [-98, 102] share y in [-98, 100] = 198 mm; 198 * 3000 = 594000 mm2 = 0.594 m2, shown as 0.59.
  const issues = checkModel(project([wallT("east", [0, 0], [3000, 0]), wallT("near", [0, 2], [3000, 2])]));
  assert.deepEqual(codes(issues), ["overlapping-wall-solids"]);
  assert.match(issues[0].message, /share 0\.59 m2 of plan along 3000 mm/);
  assert.equal(issues[0].numbers?.sharedM2, 0.594);
});

test("walls on ONE line keep the old finding and are not reported twice", () => {
  const issues = checkModel(project([wallT("a", [0, 0], [5000, 0]), wallT("b", [3000, 0], [8000, 0])]));
  assert.deepEqual(codes(issues), ["overlapping-walls"]);
  assert.deepEqual(codes(checkModel(project([wallT("a", [0, 0], [5000, 0]), wallT("a2", [0, 0], [5000, 0])]))), ["duplicate-wall"]);
});

test("walls that only touch, sit apart, meet at a corner, a T or a cross, or kink a little are NOT reported", () => {
  const none = (walls: Wall[], why: string) => assert.deepEqual(checkModel(project(walls)), [], why);
  none([wallT("a", [0, 0], [5000, 0]), wallT("b", [0, 200], [5000, 200])], "200 mm walls with centre lines 200 mm apart touch face to face: shared area 0");
  none([wallT("a", [0, 0], [5000, 0]), wallT("b", [0, 300], [5000, 300])], "centre lines 300 mm apart: 100 mm of air between 200 mm walls");
  none([wallT("a", [0, 0], [5000, 0]), wallT("b", [5000, 0], [5000, 4000])], "an L corner shares 100 x 100 mm = 0.01 m2: a junction");
  none([wallT("a", [0, 0], [5000, 0]), wallT("b", [2500, 0], [2500, 4000])], "a T shares 200 x 100 mm = 0.02 m2: a junction");
  none([wallT("a", [0, 0], [5000, 0]), wallT("b", [2500, -2000], [2500, 2000])], "a cross shares 200 x 200 mm = 0.04 m2: a junction");
  none([wallT("a", [0, 0], [5000, 0]), wallT("b", [5000, 0], [5000 + 5000 * Math.cos(4 * Math.PI / 180), 5000 * Math.sin(4 * Math.PI / 180)])], "a 4 degree kink shares about 0.00035 m2");
  none([wallT("a", [0, 0], [2000, 0]), wallT("b", [2500, 0], [5000, 0])], "one line, apart along it");
  none([wallT("a", [0, 0], [2500, 0]), wallT("b", [2500, 0], [5000, 0])], "one line, end to end");
});

test("a demolished wall and the new wall that replaces it may sit off each other's line too (a wall moved by 100 mm in an alteration)", () => {
  const lifecycle = (status: string) => ({ status }) as unknown as Wall["lifecycle"];
  assert.deepEqual(checkModel(project([wallT("old", [0, 0], [6000, 0], 200, { lifecycle: lifecycle("demolished") }), wallT("new", [0, 100], [6000, 100], 200, { lifecycle: lifecycle("new") })])), []);
  // Two existing walls drawn like that are not a replacement and are reported.
  assert.deepEqual(codes(checkModel(project([wallT("a", [0, 0], [6000, 0]), wallT("b", [0, 100], [6000, 100])]))), ["overlapping-wall-solids"]);
});

test("walls on different levels are not compared", () => {
  const p = project([wallT("a", [0, 0], [6000, 0]), wallT("b", [0, 100], [6000, 100], 200, { levelId: "lvl-2" })]);
  p.levels = [...p.levels, { id: "lvl-2", name: "First", elevation: 2700, height: 2700 }];
  assert.deepEqual(checkModel(p), []);
});

test("a sound room with a parallel inner wall a full thickness away still reports nothing, and the overlap is reported next to other findings", () => {
  const sound = [...box(), wall("inner", [0, 1000], [5000, 1000])];
  assert.deepEqual(checkModel(project(sound, [room("r", "Studio", [2500, 2000])])), []);
  const mixed = [...box(), wall("shadow", [0, 60], [5000, 60])];
  const issues = checkModel(project(mixed, [room("r", "Studio", [2500, 2000])]));
  assert.deepEqual(codes(issues), ["overlapping-wall-solids"], "110 mm walls with centre lines 60 mm apart share 110 - 60 = 50 mm over 5000 mm = 0.25 m2");
  assert.match(issues[0].message, /share 0\.25 m2 of plan along 5000 mm/);
});

test("high-rise buildings flag missing elevators and fire-isolated escape stairs, and clear once cores span all storeys", () => {
  const tower = emptyProject("tower-check");
  tower.levels = Array.from({ length: 10 }, (_, i) => ({
    id: `lv-${i + 1}`,
    name: i === 0 ? "Ground" : `Level ${i + 1}`,
    elevation: i * 3600,
    height: 3600,
  }));
  for (const lv of tower.levels) {
    tower.slabs.push({
      id: `slab-${lv.id}`,
      revision: 1,
      levelId: lv.id,
      name: `${lv.name} slab`,
      points: [[0, 0], [24000, 0], [24000, 18000], [0, 18000]],
      thickness: 200,
      offset: 0,
      material: "Concrete",
    });
  }
  const missingIssues = checkModel(validateProject(tower), { includeAdvisories: true });
  const missingCodes = codes(missingIssues);
  assert.ok(missingCodes.includes("high-rise-no-elevator"), `expected high-rise-no-elevator, got ${missingCodes.join(",")}`);
  assert.ok(missingCodes.includes("high-rise-no-fire-stairs"), `expected high-rise-no-fire-stairs, got ${missingCodes.join(",")}`);

  // Add only 1 passenger lift and 1 fire stair core -> tall tower (>= 25 m) still flags missing firefighter lift & second fire stair
  tower.elevators = [{
    id: "lift-1", revision: 1, levelId: "lv-1", tag: "L1", name: "Passenger Lift 1",
    kind: "passenger", center: [10000, 9000], shaftWidthMm: 2100, shaftDepthMm: 2300,
    wallThicknessMm: 200, doorSide: "south", doorWidthMm: 1100, doorHeightMm: 2100,
    pitDepthMm: 1500, overrunMm: 3800, fireRating: "120/120/120", cutSlabs: true,
  }];
  tower.stairs = tower.levels.slice(0, -1).map((lv, idx) => ({
    id: `fs1-${idx}`, revision: 1, levelId: lv.id, toLevelId: tower.levels[idx + 1]!.id,
    name: `Fire Stair 1 (${lv.name})`, layout: "U" as const, stairKind: "fire-isolated" as const,
    fireRating: "120/120/120", enclosureWallThicknessMm: 200, doorSide: "south" as const,
    origin: [3000, 7000] as [number, number], width: 1200, length: 4800, riseMm: 3600,
    riserCount: 20, goingMm: 252.6, cutUpperSlab: true,
  }));
  const partialCodes = codes(checkModel(validateProject(tower), { includeAdvisories: true }));
  assert.ok(partialCodes.includes("high-rise-no-fire-lift"), `expected high-rise-no-fire-lift, got ${partialCodes.join(",")}`);
  assert.ok(partialCodes.includes("high-rise-single-fire-stair"), `expected high-rise-single-fire-stair, got ${partialCodes.join(",")}`);

  // Add firefighter/stretcher emergency lift + second remote fire stair core -> all vertical circulation checks pass
  tower.elevators.push({
    id: "lift-2", revision: 1, levelId: "lv-1", tag: "FL1", name: "Firefighter Emergency Lift",
    kind: "fire-fighter", center: [13000, 9000], shaftWidthMm: 2200, shaftDepthMm: 2600,
    wallThicknessMm: 200, doorSide: "south", doorWidthMm: 1100, doorHeightMm: 2100,
    pitDepthMm: 1500, overrunMm: 3800, fireRating: "120/120/120", cutSlabs: true,
  });
  for (let idx = 0; idx < tower.levels.length - 1; idx++) {
    const lv = tower.levels[idx]!;
    tower.stairs.push({
      id: `fs2-${idx}`, revision: 1, levelId: lv.id, toLevelId: tower.levels[idx + 1]!.id,
      name: `Fire Stair 2 (${lv.name})`, layout: "U", stairKind: "fire-isolated",
      fireRating: "120/120/120", enclosureWallThicknessMm: 200, doorSide: "north",
      origin: [18000, 7000], width: 1200, length: 4800, riseMm: 3600,
      riserCount: 20, goingMm: 252.6, cutUpperSlab: true,
    });
  }
  const finalCodes = codes(checkModel(validateProject(tower), { includeAdvisories: true }));
  assert.ok(!finalCodes.some((c) => c.startsWith("high-rise-") || c === "vertical-core-incomplete"), `unexpected high-rise issues: ${finalCodes.join(",")}`);
});
