// Codex A review findings 15, 16 and 17: deliberate breaks. Break one thing at a time in how DXF layers are told apart and named (15), how a spline's flattening is bounded (16) and how the
// issued-versus-model check treats an issue that froze objects on layers without its layer table (17), and run the suites after each; each must go red.
// Usage: node proof/growth/2026-10-30-review-findings-15-17/tests/red-mutations.mjs [out.json]   (--check only verifies that every mutation applies)
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
const A = "src/studio/architect/";
const DL = A + "dxfLayers.ts", DC = A + "draftingCurves.ts", CS = "src/studio/consistency.ts";
const suites = [A + "dxfLayers.test.ts", A + "draftingCurves.test.ts", "src/studio/consistencyIssuedLayers.test.ts", A + "issueSnapshots.test.ts"];
/** Apply one break to a file's text: a text replaced exactly once. */
function applyBreak(m, text) {
  const count = text.split(m.from).length - 1;
  if (count !== 1) throw new Error(`${m.name}: expected exactly 1 match in ${m.file}, found ${count}`);
  return text.replace(m.from, () => m.to);
}

const mutations = [
  // 15: DXF layers are told apart by their whole names
  { name: "15: the layers the objects use are told apart by their shortened names", file: DL, from: "if (!first.has(keyOf(raw))) first.set(keyOf(raw), raw.trim());", to: "if (!first.has(keyOf(shortName(raw)))) first.set(keyOf(shortName(raw)), raw.trim());" },
  { name: "15: a layer's frozen and locked states are looked up by its shortened name", file: DL, from: "const state = new Map(table.map((r) => [keyOf(r.name), r]));", to: "const state = new Map(table.map((r) => [keyOf(shortName(r.name)), r]));" },
  { name: "15: an object's layer is looked up by its layer's shortened name", file: DL, from: "byKey.get(keyOf(dxfName))", to: "byKey.get(keyOf(shortName(dxfName)))" },
  { name: "15: a short name in the file is not kept before the long ones are named", file: DL, from: "  for (const [key, raw] of order) if (raw.length <= MAX_LAYER_NAME) { given.set(key, raw); taken.add(key); }\n", to: "" },
  { name: "15: a shortened name that is taken is not numbered", file: DL, from: "for (let n = 2; taken.has(keyOf(name)); n++)", to: "for (let n = 2; false; n++)" },
  { name: "15: a shortened name is not marked as taken", file: DL, from: "    taken.add(keyOf(name));\n    shortened.push", to: "    shortened.push" },
  { name: "15: a numbered name is not cut to fit 60 characters", file: DL, from: "shortName(raw).slice(0, MAX_LAYER_NAME - `_${n}`.length).trimEnd() + `_${n}`", to: "shortName(raw) + `_${n}`" },
  { name: "15: the warning does not say what a long name became", file: DL, from: "shortened.push(`${raw} (now ${name})`);", to: "shortened.push(raw);" },
  // 16: a spline's flattening is bounded by the control points of each piece
  { name: "16: a piece is accepted on three sample points again", file: DC, from: "control.every((q) => toSegment(q, a, b) <= tolerance)", to: "[at(u0 + (u1 - u0) / 4), at((u0 + u1) / 2), at(u1 - (u1 - u0) / 4)].every((q) => toSegment(q, a, b) <= tolerance)" },
  { name: "16: a piece is accepted on its end control points only", file: DC, from: "control.every((q) => toSegment(q, a, b) <= tolerance)", to: "[control[0]!, control[control.length - 1]!].every((q) => toSegment(q, a, b) <= tolerance)" },
  { name: "16: the blossom takes u0 and u1 at the wrong levels", file: DC, from: "const u = r <= degree - i ? u0 : u1;", to: "const u = r <= i ? u0 : u1;" },
  { name: "16: a span's control points are those of the next span", file: DC, from: "bezierPiece(points, knots, degree, spanAt(u0), u0, u1)", to: "bezierPiece(points, knots, degree, Math.min(spanAt(u0) + 1, n - 1), u0, u1)" },
  { name: "16: the halves of a piece get each other's control points", file: DC, from: "      piece(u0, um, a, m, depth + 1, first);\n      piece(um, u1, m, b, depth + 1, second);", to: "      piece(u0, um, a, m, depth + 1, second);\n      piece(um, u1, m, b, depth + 1, first);" },
  { name: "16: de Casteljau halving takes thirds", file: DC, from: "row = prev.slice(1).map((p, i): Point => [(prev[i]![0] + p[0]) / 2, (prev[i]![1] + p[1]) / 2]);", to: "row = prev.slice(1).map((p, i): Point => [(2 * prev[i]![0] + p[0]) / 3, (2 * prev[i]![1] + p[1]) / 3]);" },
  // 17: an issue that froze objects on layers without its table
  { name: "17: a missing layer table is never noticed", file: CS, from: "layersUnmeasured = !then.drawingLayers && LAYERED.some(", to: "layersUnmeasured = false && LAYERED.some(" },
  { name: "17: any issue without a table is called unmeasured, even one whose objects carry no layer", file: CS, from: "layersUnmeasured = !then.drawingLayers && LAYERED.some(kind => frozen[kind]?.some(object => object.layerId));", to: "layersUnmeasured = !then.drawingLayers;" },
  { name: "17: walls are not among the kinds that carry a layer", file: CS, from: 'const LAYERED = ["walls", "openings",', to: 'const LAYERED = ["openings",' },
  { name: "17: the layer comparison is not skipped against the made-up table", file: CS, from: "    if (!layersUnmeasured) for (const layer of layersOf(design))", to: "    for (const layer of layersOf(design))" },
  { name: "17: the note is not given", file: CS, from: '...(layersUnmeasured ? [{ code: "issue-layers-not-measured"', to: '...(false ? [{ code: "issue-layers-not-measured"' },
  { name: "17: the summary does not name the layers", file: CS, from: 'layersUnmeasured ? "the drawing layers" : ""', to: '""' },
];

if (process.argv.includes("--check")) {
  for (const m of mutations) {
    try { applyBreak(m, fs.readFileSync(path.join(root, m.file), "utf8")); console.log(`ok    ${m.name}`); } catch (error) { console.log(`FAIL  ${error.message}`); process.exitCode = 1; }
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
  const broken = applyBreak(m, text);
  try {
    fs.writeFileSync(file, broken);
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
