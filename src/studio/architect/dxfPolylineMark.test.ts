import { test } from "node:test";
import assert from "node:assert/strict";
import { demonstration, validateProject, type Point } from "./model.ts";
import { addPolyline } from "./draftingCurves.ts";
import { exportDxf, importDxf } from "./exchange.ts";
import { layersOf } from "./drawingLayers.ts";

/**
 * C-01: a polyline in a changed or foreign DXF. X-Ray marks the LWPOLYLINEs it writes for its own polylines (extended data: application XRAY, the string "polyline") and reads back as a polyline object only an
 * LWPOLYLINE that carries that mark. An LWPOLYLINE without it (a wall's outline, a foreign rectangle, a polyline another program drew) is read as separate lines, exactly as it always was.
 */
const OPEN: Point[] = [[1000, 1000], [4000, 1000], [4000, 3000]];
const CLOSED: Point[] = [[6000, 1000], [9000, 1000], [9000, 3000], [6000, 3000]];
const near = (a: readonly number[], b: readonly number[], tol = 1e-6) => a.length === b.length && a.every((x, i) => Math.abs(x - b[i]!) <= tol);
type Poly = { points: readonly (readonly [number, number, number?])[]; closed?: boolean; layer?: string; mark?: boolean | { app?: string; text?: string } };
const MARK = ["1001", "XRAY", "1000", "polyline"];
/** The rows of one LWPOLYLINE the way a CAD application writes it; a vertex's third value is a bulge. The mark (extended data) follows the vertices. */
function lwpolyline(p: Poly): string[] {
  const rows = ["0", "LWPOLYLINE", "100", "AcDbEntity", "8", p.layer ?? "0", "100", "AcDbPolyline", "90", String(p.points.length), "70", p.closed ? "1" : "0"];
  for (const v of p.points) { rows.push("10", String(v[0]), "20", String(v[1])); if (v[2] !== undefined) rows.push("42", String(v[2])); }
  if (p.mark === true) rows.push(...MARK);
  else if (p.mark) rows.push("1001", p.mark.app ?? "XRAY", "1000", p.mark.text ?? "polyline");
  return rows;
}
const asDxf = (polys: Poly[], units = 4, extra: string[] = []) => ["0", "SECTION", "2", "HEADER", "9", "$INSUNITS", "70", String(units), "0", "ENDSEC", "0", "SECTION", "2", "ENTITIES", ...polys.flatMap(lwpolyline), ...extra, "0", "ENDSEC", "0", "EOF", ""].join("\n");
const fileXY = (p: Point): [number, number] => [p[0], -p[1]];
const segments = (points: readonly Point[], closed: boolean) => points.slice(closed ? 0 : 1).map((_, i) => [points[closed ? i : i], points[(i + 1) % points.length]!] as const);

function design() {
  const demo = validateProject(demonstration("polyline-mark")), level = demo.levels[0]!.id;
  const a = addPolyline(demo, level, OPEN, false, () => "pl-open").draft;
  return validateProject(addPolyline(a, level, CLOSED, true, () => "pl-closed").draft);
}
/** Every LWPOLYLINE of a DXF's ENTITIES, as its group code and value rows. */
function lwpolylines(text: string): string[][] {
  const rows = text.split("\n"), start = rows.findIndex((r, i) => r === "ENTITIES" && rows[i - 1] === "2"), out: string[][] = [];
  let current: string[] | null = null;
  for (let i = start + 1; i + 1 < rows.length; i += 2) {
    if (rows[i] === "0") { current = rows[i + 1] === "LWPOLYLINE" ? [] : null; if (current) out.push(current); if (rows[i + 1] === "ENDSEC") break; }
    else current?.push(rows[i]!, rows[i + 1]!);
  }
  return out;
}
const marked = (rows: string[]) => rows.some((r, i) => r === "1001" && rows[i + 1] === "XRAY") && rows.some((r, i) => r === "1000" && rows[i + 1] === "polyline");

test("X-Ray's own polylines are written as LWPOLYLINEs carrying the mark after their vertices, with the application in the file's APPID table; its walls' outlines are not marked", async () => {
  const p = design(), dxf = await exportDxf(p);
  const all = lwpolylines(dxf), mine = all.filter(marked);
  assert.equal(mine.length, 2, "one mark for each of the two polylines");
  assert.ok(all.length > mine.length, "the walls' and other outlines are LWPOLYLINEs too, unmarked");
  for (const rows of mine) {
    assert.deepEqual(rows.slice(-4), MARK, "the mark is the last thing in the entity, after the vertices");
    assert.equal(rows.filter((r) => r === "1001").length, 1);
  }
  const tables = dxf.slice(dxf.indexOf("2\nTABLES\n"), dxf.indexOf("0\nENDSEC", dxf.indexOf("2\nTABLES\n")));
  assert.match(tables, /0\nTABLE\n2\nAPPID\n(?:5\n[^\n]+\n)?(?:330\n[^\n]+\n)?100\nAcDbSymbolTable\n70\n\d+[\s\S]*?0\nAPPID\n(?:5\n[^\n]+\n)?(?:330\n[^\n]+\n)?100\nAcDbSymbolTableRecord\n100\nAcDbRegAppTableRecord\n2\nXRAY\n70\n0/, "the application XRAY is registered");
});

test("a design with no polyline writes no polyline mark and no extended data (only standard AC1027 ACAD APPID)", async () => {
  const dxf = await exportDxf(validateProject(demonstration("no-polyline")));
  assert.ok(dxf.includes("\n2\nACAD\n"), "AC1027 registers ACAD");
  assert.ok(!lwpolylines(dxf).some(marked), "no mark");
  assert.ok(!/\n1001\n/.test(dxf), "no extended data at all");
});

test("a changed drawing brings X-Ray's marked polylines back as polylines: exact vertices (y turned), the closed flag, no lines for them, and the design's own outlines still as lines", async () => {
  const p = design(), dxf = await exportDxf(p);
  const edited = dxf.replace("2\nENTITIES\n", "2\nENTITIES\n0\nLINE\n8\nNEW\n10\n100\n20\n100\n11\n200\n21\n100\n");
  assert.notEqual(edited, dxf);
  const back = await importDxf(edited, "j");
  assert.equal(back.parametric, false);
  const q = back.project;
  assert.equal(q.polylines?.length, 2);
  const byClosed = (closed: boolean) => q.polylines!.find((e) => e.closed === closed)!;
  const open = byClosed(false), closed = byClosed(true);
  open.points.forEach((pt, i) => assert.ok(near(pt, OPEN[i]!), `open point ${i}: ${pt}`));
  closed.points.forEach((pt, i) => assert.ok(near(pt, CLOSED[i]!), `closed point ${i}: ${pt}`));
  assert.equal(open.points.length, 3);
  assert.equal(closed.points.length, 4);
  const key = (a: Point, b: Point) => `${a[0] + 0},${a[1] + 0}>${b[0] + 0},${b[1] + 0}`, have = new Set(q.lines.map((l) => key(l.a, l.b)));
  for (const [a, b] of [...segments(OPEN, false), ...segments(CLOSED, true)]) assert.ok(!have.has(key(a, b)) && !have.has(key(b, a)), `no line for the segment ${a} to ${b}`);
  assert.ok(q.lines.length > 4, "the walls' outlines and the added line are lines as before");
  assert.ok(back.warnings.some((w) => /Polylines X-Ray marked as its own were read as polylines/.test(w)), back.warnings.join(" | "));
});

test("an LWPOLYLINE without the mark is read as separate lines, exact, whatever it is: open, closed, three vertices, a rectangle like a wall's outline", async () => {
  const foreign: Poly[] = [
    { points: OPEN.map(fileXY) },
    { points: CLOSED.map(fileXY), closed: true },
    { points: [[0, 0], [500, 0], [500, 500]], closed: true },
  ];
  const { project, warnings } = await importDxf(asDxf(foreign), "j");
  assert.equal(project.polylines, undefined, "no polyline object from an unmarked LWPOLYLINE");
  assert.equal(project.lines.length, 2 + 4 + 3, "each segment a line, the closing ones included");
  const key = (a: Point, b: Point) => `${a[0] + 0},${a[1] + 0}>${b[0] + 0},${b[1] + 0}`, have = new Set(project.lines.map((l) => key(l.a, l.b)));
  for (const [a, b] of [...segments(OPEN, false), ...segments(CLOSED, true)]) assert.ok(have.has(key(a, b)), `the line ${a} to ${b}`);
  assert.ok(!warnings.some((w) => /Polylines X-Ray marked/.test(w)));
});

test("the mark has to be exactly ours: another application's, another string, the string without the application, or the application without the string is read as lines", async () => {
  const cases: [string, Poly["mark"]][] = [
    ["another application", { app: "OTHER" }],
    ["another string", { text: "wall" }],
    ["the application in other case", { app: "xray" }],
  ];
  for (const [name, mark] of cases) {
    const { project } = await importDxf(asDxf([{ points: OPEN.map(fileXY), mark }]), "j");
    assert.equal(project.polylines, undefined, `${name}: not a polyline`);
    assert.equal(project.lines.length, 2, `${name}: lines`);
  }
  const justApp = asDxf([{ points: OPEN.map(fileXY) }]).replace("0\nENDSEC\n0\nEOF", "1001\nXRAY\n0\nENDSEC\n0\nEOF");
  assert.equal((await importDxf(justApp, "j")).project.polylines, undefined, "the application alone");
});

test("a marked LWPOLYLINE that cannot be one of ours is read as it always was: bulges are skipped and named, too few distinct points or too many become lines", async () => {
  const bulged = await importDxf(asDxf([{ points: [[0, 0, 0.5], [1000, 0], [1000, 1000]], mark: true }], 4, ["0", "LINE", "8", "0", "10", "0", "20", "0", "11", "1000", "21", "0"]), "j");
  assert.equal(bulged.project.polylines, undefined);
  assert.ok(bulged.warnings.some((w) => /Bulged polylines skipped/.test(w)), "named and left out as before");
  // A closed one with two distinct points (a closed polyline needs three), and one whose points repeat down to one.
  const twoClosed = await importDxf(asDxf([{ points: [[0, 0], [1000, 0], [1000, 0]], closed: true, mark: true }]), "j");
  assert.equal(twoClosed.project.polylines, undefined, "a closed polyline of two different points");
  assert.equal(twoClosed.project.lines.length, 2, "read as the lines it always was");
  const oneDistinct = await importDxf(asDxf([{ points: [[0, 0], [0, 0]], mark: true }], 4, ["0", "LINE", "8", "0", "10", "0", "20", "0", "11", "1000", "21", "0"]), "j");
  assert.equal(oneDistinct.project.polylines, undefined, "a polyline needs two different points: one point repeated is not one");
  const notANumber = await importDxf(asDxf([{ points: [[Number.NaN, 0], [1000, 0], [1000, 1000]], mark: true }], 4, ["0", "LINE", "8", "0", "10", "0", "20", "0", "11", "1000", "21", "0"]), "j");
  assert.equal(notANumber.project.polylines, undefined, "a vertex that is not a number");
  const tooMany = await importDxf(asDxf([{ points: Array.from({ length: 2001 }, (_, i): [number, number] => [i * 10, (i % 5) * 10]), mark: true }]), "j");
  assert.equal(tooMany.project.polylines, undefined, "more points than a polyline holds");
  assert.ok(tooMany.project.lines.length > 1000, "lines");
});

test("the mark is for an LWPOLYLINE only: a heavy POLYLINE that carries it is read as lines", async () => {
  const heavy = ["0", "POLYLINE", "8", "0", "66", "1", "70", "0", ...MARK, "0", "VERTEX", "8", "0", "10", "0", "20", "0", "0", "VERTEX", "8", "0", "10", "1000", "20", "0", "0", "VERTEX", "8", "0", "10", "1000", "20", "-1000", "0", "SEQEND", "8", "0"];
  const { project } = await importDxf(["0", "SECTION", "2", "HEADER", "9", "$INSUNITS", "70", "4", "0", "ENDSEC", "0", "SECTION", "2", "ENTITIES", ...heavy, "0", "ENDSEC", "0", "EOF", ""].join("\n"), "j");
  assert.equal(project.polylines, undefined);
  assert.equal(project.lines.length, 2, "its two segments, as lines");
});

test("a vertex moved in CAD keeps the mark: the polyline comes back with the moved vertex; repeated points are dropped as when drawing", async () => {
  const dxf = await exportDxf(design());
  const moved = dxf.replace("2\nENTITIES\n", "2\nENTITIES\n0\nLINE\n8\nNEW\n10\n100\n20\n100\n11\n200\n21\n100\n").replace("\n4000\n20\n-1000\n", "\n4200\n20\n-1000\n");
  assert.notEqual(moved, dxf, "a vertex of the open polyline is changed in the text");
  const { project } = await importDxf(moved, "j");
  const open = project.polylines!.find((e) => !e.closed)!;
  assert.ok(near(open.points[1]!, [4200, 1000]), `the moved vertex: ${open.points[1]}`);
  const repeated = await importDxf(asDxf([{ points: [[0, 0], [0, 0], [1000, 0], [1000, 1000]].map(([x, y]) => [x!, y!] as [number, number]), mark: true }]), "j");
  assert.equal(repeated.project.polylines![0]!.points.length, 3, "a repeated point is dropped");
});

test("a marked polyline is on its layer here, with the layer's hidden state, and in the file's units", async () => {
  const dxf = asDxf([{ points: [[0, 0], [10, 0], [10, -10]], layer: "A-POLY", mark: true }, { points: [[0, 0], [5, 0], [5, -5]], layer: "0", mark: true }], 1)
    .replace("0\nSECTION\n2\nENTITIES\n", "0\nSECTION\n2\nTABLES\n0\nTABLE\n2\nLAYER\n70\n1\n0\nLAYER\n2\nA-POLY\n70\n1\n62\n7\n6\nCONTINUOUS\n0\nENDTAB\n0\nENDSEC\n0\nSECTION\n2\nENTITIES\n");
  const { project } = await importDxf(dxf, "j");
  assert.equal(project.polylines?.length, 2);
  const layer = layersOf(project).find((l) => l.name === "A-POLY")!;
  assert.ok(layer && layer.visible === false, "frozen in the file, hidden here");
  assert.equal(project.polylines!.filter((e) => e.layerId === layer.id).length, 1);
  const onA = project.polylines!.find((e) => e.layerId === layer.id)!;
  assert.ok(near(onA.points[1]!, [254, 0]) && near(onA.points[2]!, [254, 254]), "inches become millimetres, y turned");
});

test("a polyline far from the origin (a survey drawing) is brought back with the lines, alone or with them", async () => {
  const far: Poly = { points: [[500000, 6900000], [500300, 6900100], [500600, 6900000]], mark: true };
  const alone = await importDxf(asDxf([far], 6), "j");
  assert.equal(alone.project.polylines?.length, 1);
  assert.ok(alone.project.coordinateSystems?.project, "the project origin records where it was");
  assert.ok(Math.max(...alone.project.polylines![0]!.points.flat().map(Math.abs)) < 5_000_000, "near the origin");
  const withLine = await importDxf(asDxf([far], 6, ["0", "LINE", "8", "0", "10", "500000", "20", "6900000", "11", "500600", "21", "6900000"]), "j");
  const poly = withLine.project.polylines![0]!, line = withLine.project.lines[0]!;
  assert.ok(near(poly.points[0]!, [line.a[0], line.a[1]]) && near(poly.points[2]!, [line.b[0], line.b[1]]), "the polyline and the line keep their relative places");
});

test("written again from the imported drawing the polylines are marked LWPOLYLINEs with the same vertices", async () => {
  const dxf = await exportDxf(design());
  const edited = dxf.replace("2\nENTITIES\n", "2\nENTITIES\n0\nLINE\n8\nNEW\n10\n100\n20\n100\n11\n200\n21\n100\n");
  const back = (await importDxf(edited, "j")).project, again = await exportDxf(back);
  const mine = lwpolylines(again).filter(marked);
  assert.equal(mine.length, 2);
  const vertices = (rows: string[]) => rows.flatMap((r, i) => (r === "10" ? [[Number(rows[i + 1]), Number(rows[i + 3])]] : []));
  const closedRows = mine.find((r) => r[r.indexOf("70") + 1] === "1")!, openRows = mine.find((r) => r[r.indexOf("70") + 1] === "0")!;
  assert.deepEqual(vertices(openRows), OPEN.map(fileXY));
  assert.deepEqual(vertices(closedRows), CLOSED.map(fileXY));
});
