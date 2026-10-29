// C-01 and C-02 polylines and splines, deliberate breaks: break one thing at a time in the curve maths, the operations, the drawing, the selection, the transforms, the DXF entities and the reports; run the suites that carry the tests, record which tests go red, restore the file.
// Usage: node proof/growth/2026-10-30-c01-c02-polyline-spline/tests/red-mutations.mjs [out.json]      (--check only verifies that every mutation matches exactly once)
// Every mutation must match its target text exactly once and turn at least one test red. The files are put back from their own bytes afterwards.
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
const suites = ["src/studio/architect/draftingCurves.test.ts", "src/studio/architect/dxfLayers.test.ts"];
const A = "src/studio/architect/";
const DC = A + "draftingCurves.ts", DX = A + "dxfCurves.ts", DR = A + "drawing.ts", SE = A + "selection.ts", TR = A + "transforms.ts", MD = A + "model.ts", DL = A + "drawingLayers.ts", E = A + "exchange.ts", CR = A + "conversionReport.ts", IP = A + "importPreview.ts";

const mutations = [
  // the B-spline
  { name: "the knots stop one short: the last interior knot is missing", file: DC, from: "for (let i = 1; i <= count - degree - 1; i++) knots.push(i);", to: "for (let i = 1; i < count - degree - 1; i++) knots.push(i);" },
  { name: "de Boor blends from the wrong side", file: DC, from: "alpha = span === 0 ? 0 : (u - knots[i]!) / span;", to: "alpha = span === 0 ? 0 : 1 - (u - knots[i]!) / span;" },
  { name: "the curve is cut into pieces forty times coarser than the tolerance says", file: DC, from: "toSegment(q, a, b) <= tolerance);", to: "toSegment(q, a, b) <= tolerance * 40);" },
  { name: "the curve is cut into pieces that are not checked at the quarter points", file: DC, from: "[at(u0 + (u1 - u0) / 4), m, at(u1 - (u1 - u0) / 4)].every((q)", to: "[m].every((q)" },
  // the polyline
  { name: "a closed polyline has no closing segment", file: DC, from: "if (poly.closed && poly.points.length > 2) out.push([poly.points.at(-1)!, poly.points[0]!]);", to: "" },
  { name: "a repeated point is kept", file: DC, from: ".filter((p, i) => i === 0 || dist(p, points[i - 1]!) > 0.001)", to: ".filter(() => true)" },
  { name: "a closed polyline of two points is made", file: DC, from: "least = closed ? 3 : MIN_POLYLINE_POINTS;", to: "least = MIN_POLYLINE_POINTS;" },
  { name: "a closed polyline can be taken down to two points", file: DC, from: "least = poly.closed ? 3 : MIN_POLYLINE_POINTS", to: "least = MIN_POLYLINE_POINTS" },
  { name: "a point added after the last point of a closed polyline is put east, not halfway back to the first", file: DC, from: "(poly.closed ? poly.points[0]! : undefined)", to: "undefined" },
  // the spline
  { name: "a spline of three control points is made", file: DC, from: "if (kept.length < MIN_SPLINE_POINTS) throw Error(", to: "if (false) throw Error(" },
  { name: "a spline can be taken down to three control points", file: DC, from: "if (spline.controlPoints.length <= MIN_SPLINE_POINTS) throw Error(", to: "if (false) throw Error(" },
  // snapping
  { name: "a spline's last end does not snap", file: DC, from: "[spline.controlPoints[0]!, spline.controlPoints.at(-1)!].entries()", to: "[spline.controlPoints[0]!].entries()" },
  { name: "a polyline's segments do not snap", file: DC, from: "polylineSegments(poly).forEach(([a, b], i)", to: "([] as [Point, Point][]).forEach(([a, b], i)" },
  { name: "what is hidden still snaps", file: DC, from: "const base = withoutHidden(p);", to: "const base = p;" },
  // the drawing
  { name: "a polyline is not drawn", file: DR, from: "for (const [a, b] of polylineSegments(e)) line(\"drawn\", a, b, e.id, 12);", to: "for (const [a, b] of polylineSegments(e)) void 0;" },
  { name: "a spline is drawn as its first piece only", file: DR, from: "i < curve.length; i++) line(\"drawn\", curve[i - 1]!", to: "i < 2; i++) line(\"drawn\", curve[i - 1]!" },
  { name: "the view does not fit a polyline", file: DR, from: "...(p.polylines ?? []).flatMap((e) => e.points),", to: "" },
  { name: "the view does not fit a spline", file: DR, from: "...(p.splines ?? []).flatMap((e) => e.controlPoints),", to: "" },
  // selection, layers and the design
  { name: "a polyline is not a kind of object that can be selected all at once", file: SE, from: "  { key: \"polylines\", kind: \"polyline\" },\n", to: "" },
  { name: "a polyline is labelled by its id", file: SE, from: "if ((p.polylines ?? []).some((e) => e.id === id)) return \"Polyline\";", to: "" },
  { name: "a polyline is never on a layer of its own", file: DL, from: "\"arcs\", \"polylines\", \"splines\", \"grids\"", to: "\"arcs\", \"splines\", \"grids\"" },
  { name: "deleting several objects leaves a polyline in the design", file: A + "batchEdit.ts", from: "if (q.polylines) q.polylines = q.polylines.filter((e) => !gone.has(e.id));", to: "" },
  { name: "deleting several objects leaves a spline in the design", file: A + "batchEdit.ts", from: "if (q.splines) q.splines = q.splines.filter((e) => !gone.has(e.id));", to: "" },
  { name: "deleting a polyline leaves it in the design", file: MD, from: "if (q.polylines) q.polylines = q.polylines.filter((e) => e.id !== id);", to: "" },
  { name: "a changed polyline or spline keeps its revision", file: MD, from: "for (const key of [\"polylines\", \"splines\"] as const)", to: "for (const key of [] as const)" },
  { name: "a closed polyline of two points is valid", file: MD, from: ".refine((e) => !e.closed || e.points.length >= 3, \"A closed polyline needs at least three points.\")", to: ".refine(() => true, \"A closed polyline needs at least three points.\")" },
  // transforms
  { name: "a move leaves a polyline where it was", file: TR, from: "for (const e of q.polylines ?? []) if (take(e.id)) e.points = e.points.map(at);", to: "" },
  { name: "a move leaves a spline where it was", file: TR, from: "for (const e of q.splines ?? []) if (take(e.id)) e.controlPoints = e.controlPoints.map(at);", to: "" },
  { name: "a copy of a polyline is put where the original is", file: TR, from: "copy.points = e.points.map(at); (q.polylines ??= []).push(copy);", to: "copy.points = e.points; (q.polylines ??= []).push(copy);" },
  { name: "the centre of a selection leaves out a polyline", file: TR, from: "for (const e of p.polylines ?? []) if (chosen.has(e.id)) points.push(...e.points);", to: "" },
  // the DXF
  { name: "a closed polyline is written as an open one", file: DX, from: "90, e.points.length, 70, e.closed ? 1 : 0,", to: "90, e.points.length, 70, 0," },
  { name: "a spline is written as degree 2", file: DX, from: "71, SPLINE_DEGREE,", to: "71, 2," },
  { name: "a spline is written without its knots", file: DX, from: "for (const k of knots) put(40, k);", to: "" },
  { name: "a spline's tolerance is not written", file: DX, from: "44, e.tolerance);", to: "44, 0);" },
  { name: "a spline's control points are written without their y flipped north", file: DX, from: "20, shift.dy - c[1], 30, shift.dz + l.elevation", to: "20, c[1], 30, shift.dz + l.elevation" },
  { name: "a rational spline is read as if it were not", file: DX, from: "if (e.rational) return", to: "if (false) return" },
  { name: "a spline whose knots do not fit its control points is read", file: DX, from: "knots.length !== control.length + degree + 1 ||", to: "" },
  { name: "a spline's control points are read without their y flipped south", file: DX, from: "[c.x * factor, -c.y * factor]", to: "[c.x * factor, c.y * factor]" },
  { name: "the pieces of a polyline and a spline are written as lines as well", file: E, from: "if (item.id && curves.has(item.id)) continue;", to: "" },
  // the reports and the preview
  { name: "the DXF report does not count the splines", file: CR, from: "entry(\"splines\", p.splines?.length ?? 0,", to: "entry(\"splines\", 0," },
  { name: "the IFC report does not count polylines and splines as drafting", file: CR, from: "p.arcs.length + curves(p);", to: "p.arcs.length;" },
  { name: "the restore preview does not count polylines", file: IP, from: "{ label: \"polylines\", count: project.polylines?.length ?? 0, one: \"polyline\" },", to: "{ label: \"polylines\", count: 0, one: \"polyline\" }," },
];

if (process.argv.includes("--check")) {
  for (const m of mutations) {
    const count = fs.readFileSync(path.join(root, m.file), "utf8").split(m.from).length - 1;
    console.log(`${count === 1 ? "ok   " : "FAIL "}${count} match(es): ${m.name}`);
    if (count !== 1) process.exitCode = 1;
  }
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
  const count = text.split(m.from).length - 1;
  if (count !== 1) throw new Error(`${m.name}: expected exactly 1 match in ${m.file}, found ${count}`);
  try {
    fs.writeFileSync(file, text.replace(m.from, () => m.to));
    const run = runSuites();
    results.push({ mutation: m.name, file: m.file, ...run });
    console.log(`${run.failed.length > 0 ? "RED  " : "GREEN (not caught!) "}${m.name}: ${run.failed.length} tests failing`);
    for (const f of run.failed) console.log(`      - ${f.slice(0, 150)}`);
    if (!run.failed.length) allRed = false;
  } finally {
    fs.writeFileSync(file, bytes);
  }
}
const after = runSuites();
console.log(`restored: pass ${after.pass}, fail ${after.fail}`);
if (after.fail !== 0) throw new Error("the suites are not green after the files were put back");
const outFile = process.argv[2];
if (outFile) fs.writeFileSync(path.join(root, outFile), JSON.stringify({ baseline, mutations: results, restored: after, allRed }, null, 2) + "\n");
console.log(allRed ? `all ${mutations.length} mutations were caught` : "SOME MUTATIONS WERE NOT CAUGHT");
process.exitCode = allRed ? 0 : 1;
