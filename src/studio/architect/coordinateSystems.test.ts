import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { demonstration, emptyProject, revise, validateProject, type ArchitectProject, type Point } from "./model.ts";
import {
  addLocalOrigin, clearProjectOrigin, cursorReadout, fromLocal, fromWorld, localOriginsOf, projectOriginOf, removeLocalOrigin, setProjectOrigin, toLocal, toWorld, updateLocalOrigin,
} from "./coordinateSystems.ts";
import { dxfShift, localOriginsFromUcs, readDxfUcsTable, rebaseFor } from "./dxfOrigins.ts";
import { exportDxf, importDxf } from "./exchange.ts";
import { describeArchitectChange } from "./editingFeedback.ts";
import { dxfReport } from "./conversionReport.ts";

/**
 * C-05: coordinate systems. The units and the tolerances are stated where they are asserted: the world is in metres, and a point comes back from any chain of conversions to within 1e-6 m (a
 * micrometre; a double holds a northing of 7e6 m to about 1e-9 m); the design and local frames are in millimetres and come back to within 1e-6 mm.
 */
const WORLD_TOLERANCE_M = 1e-6, DESIGN_TOLERANCE_MM = 1e-6;
const near = (actual: number, expected: number, tolerance: number, what: string) => assert.ok(Math.abs(actual - expected) <= tolerance, `${what}: ${actual} is ${Math.abs(actual - expected)} from ${expected} (tolerance ${tolerance})`);
const EASTING = 503210.5, NORTHING = 6945120.25, HEIGHT = 12.5;
/** A repeatable stream of numbers in [0, 1), so the points below are the same on every run. */
const stream = (seed: number) => () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
const level = (p: ArchitectProject) => p.levels[0]!.id;
/** The x and y of every entity of a type in a DXF text, as numbers. */
function entityGroups(dxf: string, type: string) {
  const rows = dxf.split("\n"), start = rows.findIndex((row, i) => row === "ENTITIES" && rows[i - 1] === "2"), out: { xs: number[]; ys: number[] }[] = [];
  let current: { xs: number[]; ys: number[] } | null = null, inside = false;
  for (let i = start + 1; i + 1 < rows.length; i += 2) {
    if (rows[i] === "0") {
      if (rows[i + 1] === "ENDSEC") break;
      inside = rows[i + 1] === type;
      current = inside ? { xs: [], ys: [] } : null;
      if (current) out.push(current);
    } else if (inside && current) {
      if (rows[i] === "10") current.xs.push(Number(rows[i + 1]));
      if (rows[i] === "20") current.ys.push(Number(rows[i + 1]));
    }
  }
  return out;
}
/** An empty design with a few lines and a circle and two local origins, at a project origin of a Brisbane survey grid. */
function surveyed() {
  const base = emptyProject("c05");
  const withOrigin = revise(base, setProjectOrigin(base, { easting: EASTING, northing: NORTHING, height: HEIGHT }));
  const first = addLocalOrigin(withOrigin, "Grid A", 1200, 3400, 30), second = addLocalOrigin(revise(withOrigin, first.draft), "Slab corner", 5000.25, 2000.5, -90);
  const p = structuredClone(revise(withOrigin, first.draft));
  p.coordinateSystems = structuredClone(second.draft.coordinateSystems!);
  const line = (a: Point, b: Point) => ({ id: randomUUID(), revision: 1, levelId: level(p), a, b });
  p.lines.push(line([1200, 3400], [4200, 3400]), line([4200, 3400], [4200, 7000.5]), line([0, 0], [9000, 0]));
  p.circles.push({ id: randomUUID(), revision: 1, levelId: level(p), center: [2500, 2500], radius: 400 });
  return { p: revise(withOrigin, p), a: first.originId, b: second.originId };
}

test("C-05: a design point is in the world at the project origin plus its offset, east for x and north against y, and the local origin reads it along its own axes with y up the plan", () => {
  const origin = { easting: EASTING, northing: NORTHING, height: HEIGHT };
  assert.deepEqual(toWorld(origin, [0, 0]), { easting: EASTING, northing: NORTHING }, "the design's (0, 0) is the project origin");
  assert.deepEqual(toWorld(origin, [1200, 3400]), { easting: EASTING + 1.2, northing: NORTHING - 3.4 }, "1200 mm east and 3400 mm south");
  assert.deepEqual(fromWorld(origin, EASTING + 1.2, NORTHING - 3.4).map((n) => Math.round(n * 1e6) / 1e6), [1200, 3400]);
  const here = { id: "u", name: "Grid A", x: 1200, y: 3400, rotation: 0 };
  assert.deepEqual(toLocal(here, [1200, 3400]), { u: 0, v: 0 }, "the origin reads 0, 0");
  assert.deepEqual(toLocal(here, [2200, 2400]), { u: 1000, v: 1000 }, "1000 mm east and 1000 mm north of it, on the plan (y runs south, so up the plan is a smaller y)");
  const turned = { ...here, rotation: 90 };
  assert.deepEqual(toLocal(turned, [2200, 3400]), { u: 0, v: -1000 }, "a quarter turn is exact: east of the origin is -v when the axes are turned to north");
  assert.deepEqual(toLocal(turned, [1200, 2400]), { u: 1000, v: 0 }, "and north of it is +u");
  assert.deepEqual(fromLocal(turned, 1000, 0), [1200, 2400]);
  assert.deepEqual(toLocal({ ...here, rotation: 180 }, [2200, 3400]), { u: -1000, v: 0 });
  assert.deepEqual(toLocal({ ...here, rotation: -90 }, [2200, 3400]), { u: 0, v: 1000 });
});

test("C-05: no drift: a point goes world to design to local and back, and local to design to world and back, within 1e-6 m in the world and 1e-6 mm in the design and the local frame", () => {
  const origin = { easting: EASTING, northing: NORTHING, height: HEIGHT }, next = stream(7);
  let worst = { world: 0, design: 0, local: 0 };
  for (let i = 0; i < 2000; i++) {
    const rotation = Math.round((next() * 720 - 360) * 1e6) / 1e6, local = { id: "u", name: "L", x: (next() - 0.5) * 2e6, y: (next() - 0.5) * 2e6, rotation };
    const design: Point = [(next() - 0.5) * 2e6, (next() - 0.5) * 2e6];
    // design -> world -> design
    const w = toWorld(origin, design), back = fromWorld(origin, w.easting, w.northing);
    worst.design = Math.max(worst.design, Math.abs(back[0] - design[0]), Math.abs(back[1] - design[1]));
    // design -> local -> design
    const l = toLocal(local, design), again = fromLocal(local, l.u, l.v);
    worst.local = Math.max(worst.local, Math.abs(again[0] - design[0]), Math.abs(again[1] - design[1]));
    // world -> design -> local -> design -> world
    const chain = toWorld(origin, fromLocal(local, ...(Object.values(toLocal(local, fromWorld(origin, w.easting, w.northing))) as [number, number])));
    worst.world = Math.max(worst.world, Math.abs(chain.easting - w.easting), Math.abs(chain.northing - w.northing));
  }
  near(worst.world, 0, WORLD_TOLERANCE_M, "world, metres, through the design and a local origin");
  near(worst.design, 0, DESIGN_TOLERANCE_MM, "design, millimetres, through the world");
  near(worst.local, 0, DESIGN_TOLERANCE_MM, "design, millimetres, through a local origin");
});

test("C-05: the project origin and local origins are set, changed and removed as one undo step each, with sentences for what is refused, and a design that uses none is stored as it was", () => {
  const demo = demonstration("c05-old"), text = JSON.stringify(demo);
  assert.equal(demo.coordinateSystems, undefined);
  assert.equal(JSON.stringify(validateProject(JSON.parse(text))), text, "validating the saved text changes nothing");
  assert.equal(projectOriginOf(demo), undefined);
  assert.deepEqual(localOriginsOf(demo), []);
  const set = revise(demo, setProjectOrigin(demo, { easting: EASTING, northing: NORTHING, height: HEIGHT }));
  assert.deepEqual(projectOriginOf(set), { easting: EASTING, northing: NORTHING, height: HEIGHT });
  const cleared = clearProjectOrigin(set);
  assert.equal(cleared.coordinateSystems, undefined, "no table is stored when nothing is left in it");
  assert.equal(JSON.stringify(cleared), JSON.stringify({ ...set, coordinateSystems: undefined }), "and the design is what it was but for that");
  assert.throws(() => setProjectOrigin(demo, { easting: Number.NaN, northing: 0, height: 0 }), /Easting must be a number/);
  assert.throws(() => setProjectOrigin(demo, { easting: 2e8, northing: 0, height: 0 }), /Easting must be between -100,000,000 and 100,000,000 metres/);
  assert.throws(() => setProjectOrigin(demo, { easting: 0, northing: 0, height: 1e6 }), /Height must be between/);
  const { draft, originId } = addLocalOrigin(set, " Grid A ", 100, 200, 15);
  const withOne = revise(set, draft);
  assert.deepEqual(localOriginsOf(withOne).map((o) => [o.name, o.x, o.y, o.rotation]), [["Grid A", 100, 200, 15]]);
  assert.throws(() => addLocalOrigin(withOne, "grid a", 0, 0, 0), /"grid a" already exists/);
  assert.throws(() => addLocalOrigin(withOne, "  ", 0, 0, 0), /Give the local origin a name/);
  assert.throws(() => addLocalOrigin(withOne, "x".repeat(61), 0, 0, 0), /at most 60/);
  assert.throws(() => addLocalOrigin(withOne, "Far", 2e6, 0, 0), /X must be between/);
  assert.throws(() => addLocalOrigin(withOne, "Turn", 0, 0, 400), /Rotation must be between -360 and 360 degrees/);
  const moved = updateLocalOrigin(withOne, originId, { x: 300, rotation: -45, name: "Grid B" });
  assert.deepEqual(localOriginsOf(moved).map((o) => [o.name, o.x, o.y, o.rotation]), [["Grid B", 300, 200, -45]]);
  assert.throws(() => updateLocalOrigin(withOne, "nope", { x: 1 }), /not in the design/);
  assert.equal(removeLocalOrigin(withOne, originId).coordinateSystems!.local.length, 0);
  assert.equal(clearProjectOrigin(removeLocalOrigin(withOne, originId)).coordinateSystems, undefined);
  let many = set;
  for (let i = 0; i < 50; i++) many = revise(many, addLocalOrigin(many, `UCS ${i}`, i, i, 0).draft);
  assert.throws(() => addLocalOrigin(many, "One more", 0, 0, 0), /at most 50 local origins/);
  // Validation refuses a table that repeats a name or an id, whatever wrote it.
  const dup = structuredClone(withOne);
  dup.coordinateSystems!.local.push({ ...dup.coordinateSystems!.local[0]!, id: "other", name: "GRID A" });
  assert.throws(() => validateProject(dup), /names must be unique/);
  assert.equal(describeArchitectChange(demo, set), "change coordinate systems", "a change to the origins changes no object, so it is worded for undo as what it is");
  assert.equal(JSON.stringify(validateProject(JSON.parse(JSON.stringify(withOne)))), JSON.stringify(withOne), "the origins survive save and reload byte for byte");
});

test("C-05: the cursor reads in the design always, in the world when the project origin is set and in the local origin picked, and a point on an axis reads 0.0, not -0.0", () => {
  const { p, a } = surveyed();
  assert.deepEqual(cursorReadout(demonstration("none"), [12.34, -5.67]).map((l) => l.text), ["X 12.3 · Y -5.7 mm"], "no origins: the readout is what it always was");
  assert.deepEqual(cursorReadout(p, [1200, 3400]).map((l) => [l.id, l.text]), [["design", "X 1200.0 · Y 3400.0 mm"], ["world", "E 503211.700 · N 6945116.850 m"]]);
  assert.deepEqual(cursorReadout(p, [2200, 2400], a).map((l) => [l.id, l.label, l.text]), [
    ["design", "Design", "X 2200.0 · Y 2400.0 mm"], ["world", "World", "E 503212.700 · N 6945117.850 m"], ["local", "Grid A", "U 1366.0 · V 366.0 mm"],
  ], "the same point in the three systems; Grid A is turned 30 degrees");
  assert.equal(cursorReadout(p, [1200, 3400], a).at(-1)!.text, "U 0.0 · V 0.0 mm");
  const turned = revise(p, updateLocalOrigin(p, a, { rotation: 0 }));
  assert.equal(cursorReadout(turned, [1200, 3400.04], a).at(-1)!.text, "U 0.0 · V 0.0 mm", "a reading of -0.04 mm is 0.0, not -0.0");
  assert.equal(cursorReadout(p, [1200, 3400], "gone").length, 2, "a local origin that is gone is not read");
});

test("C-05: with a project origin the DXF is written in world coordinates, each local origin is a UCS, and without them the file is exactly as it was", async () => {
  const { p, a, b } = surveyed();
  const dxf = await exportDxf(p);
  const rows = dxf.split("\n"), start = rows.findIndex((row, i) => row === "ENTITIES" && rows[i - 1] === "2");
  const firstLine = rows.slice(start, rows.indexOf("LINE", start) + 24), at = (code: string) => firstLine[firstLine.indexOf(code, firstLine.indexOf("AcDbLine")) + 1];
  assert.deepEqual([at("10"), at("20"), at("30"), at("11"), at("21"), at("31")], ["503211700", "6945116850", "12500", "503214700", "6945116850", "12500"], "design (1200, 3400) to (4200, 3400) at the origin E 503210.5 N 6945120.25 H 12.5, in millimetres");
  assert.deepEqual(dxfShift(p), { dx: EASTING * 1000, dy: NORTHING * 1000, dz: HEIGHT * 1000 });
  assert.deepEqual(dxfShift(demonstration("none")), { dx: 0, dy: 0, dz: 0 });
  const table = readDxfUcsTable(dxf);
  assert.deepEqual(table.map((u) => u.name), ["Grid A", "Slab corner"]);
  assert.deepEqual(table[0]!.origin, [503211700, 6945116850], "Grid A is at the design point (1200, 3400)");
  near(Math.atan2(table[0]!.xaxis[1], table[0]!.xaxis[0]) * 180 / Math.PI, 30, 1e-9, "Grid A's x axis, degrees");
  assert.deepEqual(table[1]!.xaxis, [0, -1], "Slab corner is turned -90 degrees: its x axis runs south, exact at a quarter turn");
  assert.equal(a === b, false);
  // The outlines of the walls are polylines of the file: every vertex is in world coordinates too.
  const demo = demonstration("c05-walls"), worldDemo = revise(demo, setProjectOrigin(demo, { easting: EASTING, northing: NORTHING, height: HEIGHT })), outlines = entityGroups(await exportDxf(worldDemo), "LWPOLYLINE");
  assert.ok(outlines.length >= 5, "the wall outlines");
  assert.ok(outlines.every((o) => o.xs.every((x) => x >= EASTING * 1000 - 200 && x <= EASTING * 1000 + 9200) && o.ys.every((y) => y <= NORTHING * 1000 + 200 && y >= NORTHING * 1000 - 6200)), "every wall outline vertex is within the design's 9000 by 6000 mm of the project origin, north up");
  const plain = demonstration("c05-plain"), plainDxf = await exportDxf(plain);
  assert.ok(!plainDxf.includes("AcDbUCSTableRecord"), "no local origins, no UCS table");
  // The unchanged file restores the design with its origins, bit for bit.
  const back = await importDxf(dxf, p.id);
  assert.equal(back.parametric, true);
  assert.deepEqual(back.project, p);
  assert.match(dxfReport(p).kept.find((e) => e.id === "coordinates")!.detail, /world coordinates/, "the report says the file is in the project's coordinates");
  assert.equal(dxfReport(plain).kept.some((e) => e.id === "coordinates"), false);
});

test("C-05: no drift through a changed DXF: every object comes back at the same world position within 1e-6 m, and the local origins at the same world position and angle", async () => {
  const { p } = surveyed(), origin = projectOriginOf(p)!;
  const dxf = await exportDxf(p), stray = "0\nLINE\n8\nNEW\n10\n503210000\n20\n6945120000\n11\n503210500\n21\n6945119000\n";
  const back = await importDxf(dxf.replace("2\nENTITIES\n", "2\nENTITIES\n" + stray), "j");
  assert.equal(back.parametric, false, "a changed drawing is read as geometry");
  const q = back.project, now = projectOriginOf(q)!;
  assert.ok(now, "the drawing was beyond the design's reach, so the project origin was set to bring it back");
  assert.ok(Number.isInteger(now.easting) && Number.isInteger(now.northing), "in whole metres");
  assert.ok(back.warnings.some((w) => /farther from the origin than a design reaches/.test(w)));
  const worldOf = (project: ArchitectProject, point: Point) => toWorld(projectOriginOf(project)!, point);
  const key = (w: { easting: number; northing: number }) => `${w.easting.toFixed(5)},${w.northing.toFixed(5)}`;
  const was = p.lines.map((l) => [worldOf(p, l.a), worldOf(p, l.b)] as const);
  for (const [a, b] of was) {
    const match = q.lines.find((l) => Math.abs(worldOf(q, l.a).easting - a.easting) <= WORLD_TOLERANCE_M && Math.abs(worldOf(q, l.a).northing - a.northing) <= WORLD_TOLERANCE_M && Math.abs(worldOf(q, l.b).easting - b.easting) <= WORLD_TOLERANCE_M && Math.abs(worldOf(q, l.b).northing - b.northing) <= WORLD_TOLERANCE_M);
    assert.ok(match, `the line from ${key(a)} to ${key(b)} comes back`);
  }
  const circle = q.circles[0]!, was0 = worldOf(p, p.circles[0]!.center), now0 = worldOf(q, circle.center);
  near(now0.easting, was0.easting, WORLD_TOLERANCE_M, "circle centre, easting m");
  near(now0.northing, was0.northing, WORLD_TOLERANCE_M, "circle centre, northing m");
  near(circle.radius, 400, DESIGN_TOLERANCE_MM, "circle radius, mm");
  assert.ok(q.lines.some((l) => Math.abs(worldOf(q, l.a).easting - 503210) <= WORLD_TOLERANCE_M && Math.abs(worldOf(q, l.a).northing - 6945120) <= WORLD_TOLERANCE_M), "the line added in CAD is where the file puts it");
  // The design coordinates are small again: the drawing hangs from the top left.
  assert.ok(q.lines.every((l) => [...l.a, ...l.b].every((n) => Math.abs(n) < 1e5)), "within a hundred metres of the origin");
  assert.deepEqual(localOriginsOf(q).map((o) => o.name), ["Grid A", "Slab corner"]);
  for (const was1 of localOriginsOf(p)) {
    const o = localOriginsOf(q).find((x) => x.name === was1.name)!, w0 = worldOf(p, [was1.x, was1.y]), w1 = worldOf(q, [o.x, o.y]);
    near(w1.easting, w0.easting, WORLD_TOLERANCE_M, `${was1.name} easting, m`);
    near(w1.northing, w0.northing, WORLD_TOLERANCE_M, `${was1.name} northing, m`);
    near(o.rotation, was1.rotation, 1e-9, `${was1.name} rotation, degrees`);
  }
  // Exporting what came back puts every coordinate back where the file had it, to a micrometre.
  const again = await exportDxf(validateProject(q)), numbers = (text: string) => [...text.matchAll(/\n(1[01]|2[01])\n(-?[\d.e+-]+)\n/g)].map((m) => Number(m[2]));
  const fileWas = numbers(dxf.slice(dxf.indexOf("2\nENTITIES"))), fileNow = numbers(again.slice(again.indexOf("2\nENTITIES")));
  const nearest = (value: number) => Math.min(...fileNow.map((n) => Math.abs(n - value)));
  assert.ok(fileWas.every((n) => nearest(n) <= WORLD_TOLERANCE_M * 1000), "every coordinate of the first file is in the second, to 1e-6 m (the file is in millimetres)");
  assert.equal(origin.easting, EASTING);
});

test("C-05: a survey DXF in metres beyond the design's reach is brought back to the origin with the project origin set, and one within reach is left where it is", async () => {
  const entity = (x1: number, y1: number, x2: number, y2: number) => ["0", "LINE", "8", "0", "10", String(x1), "20", String(y1), "11", String(x2), "21", String(y2)].join("\n");
  const dxf = (units: number, entities: string[]) => ["0", "SECTION", "2", "HEADER", "9", "$INSUNITS", "70", String(units), "0", "ENDSEC", "0", "SECTION", "2", "ENTITIES", ...entities, "0", "ENDSEC", "0", "EOF", ""].join("\n");
  const survey = await importDxf(dxf(6, [entity(503210.25, 6945100.5, 503215.75, 6945100.5), entity(503215.75, 6945100.5, 503215.75, 6945110.125)]), "j");
  const origin = projectOriginOf(survey.project)!;
  assert.deepEqual([origin.easting, origin.northing, origin.height], [503210, 6945111, 0], "whole metres: the west edge floored and the north edge raised");
  assert.deepEqual(survey.project.lines.map((l) => [l.a, l.b]), [[[250, 10500], [5750, 10500]], [[5750, 10500], [5750, 875]]], "millimetres from the origin, east and south");
  const w = toWorld(origin, survey.project.lines[0]!.a);
  near(w.easting, 503210.25, WORLD_TOLERANCE_M, "easting m");
  near(w.northing, 6945100.5, WORLD_TOLERANCE_M, "northing m");
  const exported = await exportDxf(survey.project), file = [...exported.matchAll(/AcDbLine\n10\n([^\n]+)\n20\n([^\n]+)\n30\n([^\n]+)\n11\n([^\n]+)\n21\n([^\n]+)\n/g)].map((m) => m.slice(1, 6).map(Number));
  assert.deepEqual(file[0], [503210250, 6945100500, 0, 503215750, 6945100500], "written back in millimetres at the coordinates it came in at");
  const small = await importDxf(dxf(4, [entity(0, 0, 4000, 0)]), "j");
  assert.equal(small.project.coordinateSystems, undefined, "a drawing within a kilometre of the origin is left where it is");
  assert.equal(rebaseFor([[1e6, -1e6]]), null, "exactly at the reach is within it");
  assert.notEqual(rebaseFor([[1e6 + 1, 0]]), null);
  assert.deepEqual(rebaseFor([[-2e6, -3e6], [-1.5e6, -2.5e6]]), { easting: -2000, northing: 3000, moveX: 2e6, moveY: 3e6 }, "negative coordinates are brought back too");
});

test("C-05: a UCS of a file becomes a local origin, CAD's own and repeated names and too many are left out and counted", () => {
  const records = [
    { name: "Plan A", origin: [1000, 2000] as [number, number], xaxis: [0, 1] as [number, number] }, { name: "*ACTIVE", origin: [0, 0] as [number, number], xaxis: [1, 0] as [number, number] },
    { name: "plan a", origin: [5, 5] as [number, number], xaxis: [1, 0] as [number, number] }, { name: "Far", origin: [9e9, 0] as [number, number], xaxis: [1, 0] as [number, number] }, { name: "   ", origin: [0, 0] as [number, number], xaxis: [1, 0] as [number, number] },
  ];
  const { origins, skipped } = localOriginsFromUcs(records, 1, { moveX: 100, moveY: 50 }, () => "id");
  assert.deepEqual(origins, [{ id: "id", name: "Plan A", x: 1100, y: -1950, rotation: 90 }], "moved with the drawing, y flipped to run south, the x axis read as an angle");
  assert.equal(skipped, 4);
  const metres = localOriginsFromUcs([{ name: "In metres", origin: [1.5, 2], xaxis: [1, 0] }], 1000, { moveX: 0, moveY: 0 }, () => "m");
  assert.deepEqual(metres.origins[0], { id: "m", name: "In metres", x: 1500, y: -2000, rotation: 0 }, "the file's unit is applied");
  const many = localOriginsFromUcs(Array.from({ length: 60 }, (_, i) => ({ name: `U${i}`, origin: [i, i] as [number, number], xaxis: [1, 0] as [number, number] })), 1, { moveX: 0, moveY: 0 }, () => "x");
  assert.equal(many.origins.length, 50);
  assert.equal(many.skipped, 10);
  assert.deepEqual(readDxfUcsTable("not a dxf"), []);
});
