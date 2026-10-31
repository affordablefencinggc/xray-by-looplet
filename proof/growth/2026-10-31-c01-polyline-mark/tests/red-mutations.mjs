// C-01 polyline mark: deliberate breaks of how X-Ray marks the LWPOLYLINEs it writes for its own polylines and reads back only marked ones as polyline objects (the writer, the APPID table, each rule of the mark, each rule
// of what can be a polyline, the coordinates, the layer, the far-origin move, the geometry guard and the warning); the polyline mark suite and the curve, spline-import, C-05 and C-06 DXF suites run after each; each must go red.
// Usage: node proof/growth/2026-10-31-c01-polyline-mark/tests/red-mutations.mjs [out.json]   (--check only verifies that every mutation applies)
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
const A = "src/studio/architect/";
const DC = A + "dxfCurves.ts", EX = A + "exchange.ts";
const suites = ["dxfPolylineMark", "draftingCurves", "dxfSplineImport", "coordinateSystems", "dxfLayers"].map((n) => A + n + ".test.ts");
function applyBreak(m, text) {
  const count = text.split(m.from).length - 1;
  if (count !== 1) throw new Error(`${m.name}: expected exactly 1 match in ${m.file}, found ${count}`);
  return text.replace(m.from, () => m.to);
}
const mutations = [
  // writing the mark
  { name: "the mark is not written", file: DC, from: "    put(1001, POLYLINE_APPLICATION, 1000, POLYLINE_MARK);\n", to: "" },
  { name: "the mark is written before the vertices", file: DC, from: "    for (const pt of e.points) put(10, shift.dx + pt[0], 20, shift.dy - pt[1]);\n    put(1001, POLYLINE_APPLICATION, 1000, POLYLINE_MARK);", to: "    put(1001, POLYLINE_APPLICATION, 1000, POLYLINE_MARK);\n    for (const pt of e.points) put(10, shift.dx + pt[0], 20, shift.dy - pt[1]);" },
  { name: "the application is written under another name", file: DC, from: 'export const POLYLINE_APPLICATION = "XRAY"', to: 'export const POLYLINE_APPLICATION = "XRAYPL"' },
  { name: "the string is written as another", file: DC, from: 'POLYLINE_MARK = "polyline";', to: 'POLYLINE_MARK = "polylines";' },
  { name: "the APPID table is written for every design", file: DC, from: "  if (!p.polylines?.length) return [];\n", to: "" },
  { name: "the APPID table is never written", file: EX, from: "    ...polylineAppIdTable(p),\n", to: "" },
  { name: "the APPID table does not register the application", file: DC, from: '"100", "AcDbRegAppTableRecord", "2", POLYLINE_APPLICATION, "70", "0", "0", "ENDTAB"]', to: '"100", "AcDbRegAppTableRecord", "2", "OTHER", "70", "0", "0", "ENDTAB"]' },
  // reading it back
  { name: "the application is not checked", file: DC, from: "if (x?.applicationName !== POLYLINE_APPLICATION || !x.customStrings?.includes(POLYLINE_MARK)) return null;", to: "if (!x?.customStrings?.includes(POLYLINE_MARK)) return null;" },
  { name: "the string is not checked", file: DC, from: "if (x?.applicationName !== POLYLINE_APPLICATION || !x.customStrings?.includes(POLYLINE_MARK)) return null;", to: "if (x?.applicationName !== POLYLINE_APPLICATION) return null;" },
  { name: "the application is compared without regard to case", file: DC, from: "x?.applicationName !== POLYLINE_APPLICATION ||", to: "x?.applicationName?.toUpperCase() !== POLYLINE_APPLICATION.toUpperCase() ||" },
  { name: "an unmarked LWPOLYLINE is read as a polyline", file: DC, from: "if (x?.applicationName !== POLYLINE_APPLICATION || !x.customStrings?.includes(POLYLINE_MARK)) return null;", to: "" },
  { name: "a bulge is accepted", file: DC, from: "if (vertices.some((v) => v.bulge) || vertices.some(", to: "if (vertices.some(" },
  { name: "a vertex that is not a number is accepted", file: DC, from: " || vertices.some((v) => !Number.isFinite(v.x) || !Number.isFinite(v.y))) return null;", to: ") return null;" },
  { name: "repeated points are kept", file: DC, from: "const points = withoutRepeats(vertices.map((v): Point => [v.x * factor, -v.y * factor])),", to: "const points = vertices.map((v): Point => [v.x * factor, -v.y * factor]),", },
  { name: "a closed polyline of two points is accepted", file: DC, from: "points.length < (closed ? 3 : MIN_POLYLINE_POINTS)", to: "points.length < MIN_POLYLINE_POINTS" },
  { name: "a polyline of one point is accepted", file: DC, from: "points.length < (closed ? 3 : MIN_POLYLINE_POINTS)", to: "points.length < (closed ? 3 : 1)" },
  { name: "more points than a polyline holds are accepted", file: DC, from: "|| points.length > MAX_POLYLINE_POINTS) return null;", to: ") return null;" },
  { name: "the closed flag is ignored", file: DC, from: "closed = Boolean(e.shape);", to: "closed = false;" },
  { name: "the y of a vertex is not turned", file: DC, from: "vertices.map((v): Point => [v.x * factor, -v.y * factor])", to: "vertices.map((v): Point => [v.x * factor, v.y * factor])" },
  { name: "the file's units are not applied to vertices", file: DC, from: "vertices.map((v): Point => [v.x * factor, -v.y * factor])", to: "vertices.map((v): Point => [v.x, -v.y])" },
  // where the object goes
  { name: "a marked polyline is not read as one", file: EX, from: 'const ownPolyline = e.type === "LWPOLYLINE" ? readPolylineObject(e, factor) : null;', to: "const ownPolyline = null as ReturnType<typeof readPolylineObject>;" },
  { name: "any entity with the mark is read as a polyline, not only an LWPOLYLINE", file: EX, from: 'const ownPolyline = e.type === "LWPOLYLINE" ? readPolylineObject(e, factor) : null;', to: 'const ownPolyline = e.type === "LWPOLYLINE" || e.type === "POLYLINE" ? readPolylineObject(e, factor) : null;' },
  { name: "a polyline is not put on its layer", file: EX, from: "points: ownPolyline.points, closed: ownPolyline.closed }, e.layer);", to: "points: ownPolyline.points, closed: ownPolyline.closed }, undefined);" },
  { name: "a file with only polylines is refused as having no geometry", file: EX, from: "&& !p.splines?.length && !p.polylines?.length)", to: "&& !p.splines?.length)" },
  { name: "a polyline far from the origin is not moved with the drawing", file: EX, from: "    for (const e of p.polylines ?? []) e.points = e.points.map(moved);\n", to: "" },
  { name: "a polyline's points are not counted in how far a drawing lies", file: EX, from: ", ...(p.polylines ?? []).flatMap((e) => e.points)]),", to: "]),"},
  { name: "the notice that polylines were read is not said", file: EX, from: 'warnings.add("Polylines X-Ray marked as its own were read as polylines; any other polyline was read as separate lines.");', to: "" },
];

if (process.argv.includes("--check")) {
  for (const m of mutations) { try { applyBreak(m, fs.readFileSync(path.join(root, m.file), "utf8")); console.log(`ok    ${m.name}`); } catch (error) { console.log(`FAIL  ${error.message}`); process.exitCode = 1; } }
  process.exit();
}
function runSuites() {
  const r = spawnSync(process.execPath, ["--experimental-strip-types", "--test", "--test-reporter=tap", ...suites], { cwd: root, encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
  const out = `${r.stdout}\n${r.stderr}`;
  const failed = [...new Set([...out.matchAll(/^\s*not ok \d+ - (.+)$/gm)].map((m) => m[1]))];
  return { pass: Number((out.match(/^# pass (\d+)/m) ?? [])[1] ?? NaN), fail: Number((out.match(/^# fail (\d+)/m) ?? [])[1] ?? NaN), failed };
}
const baseline = runSuites();
console.log(`baseline: pass ${baseline.pass}, fail ${baseline.fail}`);
if (baseline.fail !== 0) throw new Error("the suites must be green before the red runs");
const results = [];
let allRed = true;
for (const m of mutations) {
  const file = path.join(root, m.file), bytes = fs.readFileSync(file), text = bytes.toString("utf8");
  try {
    fs.writeFileSync(file, applyBreak(m, text));
    const run = runSuites();
    results.push({ mutation: m.name, file: m.file, ...run });
    console.log(`${run.failed.length > 0 ? "RED  " : "GREEN (not caught!) "}${m.name}: ${run.failed.length} tests failing`);
    for (const f of run.failed) console.log(`      - ${f.slice(0, 150)}`);
    if (!run.failed.length) allRed = false;
  } finally { fs.writeFileSync(file, bytes); }
}
const after = runSuites();
console.log(`restored: pass ${after.pass}, fail ${after.fail}`);
if (after.fail !== 0) throw new Error("the suites are not green after the files were put back");
if (process.argv[2]) fs.writeFileSync(path.join(root, process.argv[2]), JSON.stringify({ baseline, mutations: results, restored: after, allRed }, null, 2) + "\n");
console.log(allRed ? `all ${mutations.length} mutations were caught` : "SOME MUTATIONS WERE NOT CAUGHT");
process.exitCode = allRed ? 0 : 1;
