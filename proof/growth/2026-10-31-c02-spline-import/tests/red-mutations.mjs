// C-02 spline import: deliberate breaks of how a SPLINE in a changed or foreign DXF becomes a spline object (the rules of readSplineObject, the tolerance read from the text and its order, the layer, the far-origin
// rebase, the geometry guard) and of the fallback to pieces; the spline import suite and the existing curve and C-05/C-06 DXF suites run after each; each must go red.
// Usage: node proof/growth/2026-10-31-c02-spline-import/tests/red-mutations.mjs [out.json]   (--check only verifies that every mutation applies)
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
const A = "src/studio/architect/";
const DC = A + "dxfCurves.ts", EX = A + "exchange.ts";
const suites = ["dxfSplineImport", "draftingCurves", "coordinateSystems", "dxfLayers"].map((n) => A + n + ".test.ts");
function applyBreak(m, text) {
  const count = text.split(m.from).length - 1;
  if (count !== 1) throw new Error(`${m.name}: expected exactly 1 match in ${m.file}, found ${count}`);
  return text.replace(m.from, () => m.to);
}
const mutations = [
  // which SPLINEs are X-Ray's own form
  { name: "a rational spline is read as a spline object", file: DC, from: "if (e.rational || e.closed || e.periodic ||", to: "if (e.closed || e.periodic ||" },
  { name: "a closed spline is read as a spline object", file: DC, from: "if (e.rational || e.closed || e.periodic ||", to: "if (e.rational || e.periodic ||" },
  { name: "a periodic spline is read as a spline object", file: DC, from: "if (e.rational || e.closed || e.periodic ||", to: "if (e.rational || e.closed ||" },
  { name: "the degree is not checked", file: DC, from: " || e.degreeOfSplineCurve !== SPLINE_DEGREE) return null;", to: ") return null;" },
  { name: "fewer than four control points are accepted", file: DC, from: "points.length < MIN_SPLINE_POINTS ||", to: "points.length < 1 ||" },
  { name: "more than 200 control points are accepted", file: DC, from: "|| points.length > MAX_SPLINE_POINTS ||", to: "||" },
  { name: "the number of knots is not checked", file: DC, from: "|| knots.length !== points.length + SPLINE_DEGREE + 1) return null;", to: ") return null;" },
  { name: "a control point that is not a number is accepted", file: DC, from: "if (points.some((c) => !Number.isFinite(c.x) || !Number.isFinite(c.y)) || knots.some((k) => !Number.isFinite(k))) return null;", to: "" },
  { name: "knots must start at zero and end at the count (no rescaling)", file: DC, from: "Math.abs((k - first) / span - own[i]! / ownSpan) > 1e-9", to: "Math.abs(k - own[i]!) > 1e-9" },
  { name: "knots with an offset are not the same curve", file: DC, from: "Math.abs((k - first) / span - own[i]! / ownSpan) > 1e-9", to: "Math.abs(k / span - own[i]! / ownSpan) > 1e-9" },
  { name: "uneven knots are accepted", file: DC, from: "knots.some((k, i) => Math.abs((k - first) / span - own[i]! / ownSpan) > 1e-9)", to: "false" },
  { name: "the y of a control point is not turned", file: DC, from: "points.map((c): Point => [c.x * factor, -c.y * factor])", to: "points.map((c): Point => [c.x * factor, c.y * factor])" },
  { name: "the file's units are not applied to control points", file: DC, from: "points.map((c): Point => [c.x * factor, -c.y * factor])", to: "points.map((c): Point => [c.x, -c.y])" },
  // the tolerance
  { name: "the tolerance is not read from the file", file: DC, from: "tolerance: importedTolerance(fileTolerance, factor) }", to: "tolerance: importedTolerance(undefined, factor) }" },
  { name: "a tolerance is not clamped to the most", file: DC, from: "Math.min(MAX_SPLINE_TOLERANCE, Math.max(MIN_SPLINE_TOLERANCE, fileTolerance * factor))", to: "Math.max(MIN_SPLINE_TOLERANCE, fileTolerance * factor)" },
  { name: "a tolerance is not clamped to the least", file: DC, from: "Math.min(MAX_SPLINE_TOLERANCE, Math.max(MIN_SPLINE_TOLERANCE, fileTolerance * factor))", to: "Math.min(MAX_SPLINE_TOLERANCE, fileTolerance * factor)" },
  { name: "a tolerance is not in the file's units", file: DC, from: "Math.max(MIN_SPLINE_TOLERANCE, fileTolerance * factor))", to: "Math.max(MIN_SPLINE_TOLERANCE, fileTolerance))" },
  { name: "a zero or negative tolerance is taken", file: DC, from: "fileTolerance !== undefined && fileTolerance > 0 ?", to: "fileTolerance !== undefined ?" },
  { name: "a file without a tolerance gets none sensible (0.01)", file: DC, from: ": IMPORT_SPLINE_TOLERANCE);", to: ": MIN_SPLINE_TOLERANCE);" },
  { name: "the tolerance is read from the first SPLINE only", file: DC, from: "if (inSpline) out.push(undefined);", to: "if (inSpline && !out.length) out.push(undefined);" },
  { name: "a tolerance is read from anywhere in the file, not only the SPLINE it is in", file: DC, from: "} else if (inSpline && code === \"44\") {", to: "} else if (code === \"44\" && out.length) {" },
  { name: "the tolerances are not read from the ENTITIES section only", file: DC, from: "    if (!inEntities) continue;\n    if (code === \"0\") {\n      if (v.trim() === \"ENDSEC\") break;\n      inSpline", to: "    if (code === \"0\") {\n      if (v.trim() === \"ENDSEC\") break;\n      inSpline" },
  { name: "the next SPLINE gets the tolerance of the one left out", file: EX, from: "readSplineObject(e, factor, splineTolerances[splineNumber++])", to: "readSplineObject(e, factor, splineTolerances[splineNumber])" },
  // where the object goes
  { name: "a spline is not put on its layer", file: EX, from: "controlPoints: own.controlPoints, tolerance: own.tolerance }, e.layer);", to: "controlPoints: own.controlPoints, tolerance: own.tolerance }, undefined);" },
  { name: "a file with only splines is refused as having no geometry", file: EX, from: "&& !p.blockInstances?.length && !p.splines?.length)", to: "&& !p.blockInstances?.length)" },
  { name: "a spline far from the origin is not moved with the drawing", file: EX, from: "    for (const s of p.splines ?? []) s.controlPoints = s.controlPoints.map(moved);\n", to: "" },
  { name: "a spline's points are not counted in how far a drawing lies", file: EX, from: "...(p.splines ?? []).flatMap((s) => s.controlPoints)]),", to: "]),"},
  // the fallback
  { name: "a spline of another form is left out instead of read as pieces", file: EX, from: '          warnings.add("Splines were read as straight segments within 1 mm of the curve; only a cubic', to: '          return { project: p, warnings: [], parametric: false } as never;\n          warnings.add("Splines were read as straight segments within 1 mm of the curve; only a cubic' },
  { name: "the warning for pieces is not said", file: EX, from: 'warnings.add("Splines were read as straight segments within 1 mm of the curve; only a cubic with clamped uniform knots, as X-Ray writes it, is read as a spline with its control points.");', to: "" },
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
