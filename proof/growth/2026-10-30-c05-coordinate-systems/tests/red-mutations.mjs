// C-05 coordinate systems, deliberate breaks: break one thing at a time in the conversions, the rules for the origins, the DXF world coordinates and UCS, and the places that use them; run the suites that carry the tests, record which tests go red, restore the file.
// Usage: node proof/growth/2026-10-30-c05-coordinate-systems/tests/red-mutations.mjs [out.json]      (--check only verifies that every mutation matches exactly once)
// Every mutation must match its target text exactly once and turn at least one test red. The files are put back from their own bytes afterwards.
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
const suites = ["src/studio/architect/coordinateSystems.test.ts", "src/studio/architect/dxfLayers.test.ts"];
const A = "src/studio/architect/";
const CS = A + "coordinateSystems.ts", DO = A + "dxfOrigins.ts", E = A + "exchange.ts", R = A + "conversionReport.ts", F = A + "editingFeedback.ts";

const mutations = [
  // the conversions
  { name: "the world easting runs west", file: CS, from: "easting: origin.easting + x / 1000", to: "easting: origin.easting - x / 1000" },
  { name: "the world northing runs south", file: CS, from: "northing: origin.northing - y / 1000", to: "northing: origin.northing + y / 1000" },
  { name: "the design point at a world position has the northing the wrong way", file: CS, from: "(origin.northing - northing) * 1000]", to: "(northing - origin.northing) * 1000]" },
  { name: "a local origin's u axis is turned the wrong way", file: CS, from: "u: dx * c + dy * s + 0", to: "u: dx * c - dy * s + 0" },
  { name: "a local origin's v axis is turned the wrong way", file: CS, from: "v: -dx * s + dy * c + 0", to: "v: dx * s + dy * c + 0" },
  { name: "the design point at local coordinates has u turned the wrong way", file: CS, from: "o.x + (u * c - v * s) + 0", to: "o.x + (u * c + v * s) + 0" },
  { name: "the design point at local coordinates has v pointing south", file: CS, from: "o.y - (u * s + v * c) + 0", to: "o.y + (u * s + v * c) + 0" },
  { name: "a quarter turn of 90 degrees is turned the other way", file: CS, from: "if (turns === 90) return { c: 0, s: 1 };", to: "if (turns === 90) return { c: 0, s: -1 };" },
  { name: "a negative angle is not wrapped to a quarter turn, so -90 degrees is not exact", file: CS, from: "const turns = ((degrees % 360) + 360) % 360;", to: "const turns = degrees;" },
  // the rules
  { name: "an Easting of any size is accepted", file: CS, from: "number(\"Easting\", origin.easting, -1e8, 1e8, \"metres\")", to: "number(\"Easting\", origin.easting, -1e18, 1e18, \"metres\")" },
  { name: "a value that is not a number is accepted", file: CS, from: "if (typeof value !== \"number\" || !Number.isFinite(value)) throw Error(", to: "if (false) throw Error(" },
  { name: "two local origins may have the same name", file: CS, from: "if (localOriginsOf(p).some((o) => o.id !== except && sameName(o.name, clean)))", to: "if (false)" },
  { name: "a design may have any number of local origins", file: CS, from: "if (localOriginsOf(p).length >= MAX_LOCAL_ORIGINS) throw Error(", to: "if (false) throw Error(" },
  { name: "the table is kept when it holds nothing", file: CS, from: "delete p.coordinateSystems;", to: "void 0;" },
  // the readout
  { name: "the cursor readout leaves out the world", file: CS, from: "if (origin) {", to: "if (false) {" },
  { name: "the cursor readout leaves out the local origin", file: CS, from: "if (local) {", to: "if (false) {" },
  { name: "a point on an axis reads -0.0", file: CS, from: "return /^-0(\\.0+)?$/.test(text) ? text.slice(1) : text;", to: "return text;" },
  // the DXF
  { name: "the file's X is not moved by the project easting", file: DO, from: "dx: origin.easting * 1000", to: "dx: origin.easting" },
  { name: "the file's Y is not moved by the project northing", file: DO, from: "dy: origin.northing * 1000", to: "dy: origin.northing" },
  { name: "the file's Z is not moved by the project height", file: DO, from: "dz: origin.height * 1000", to: "dz: 0" },
  { name: "a UCS's axes are swapped", file: DO, from: "\"11\", String(c), \"21\", String(s),", to: "\"11\", String(s), \"21\", String(c)," },
  { name: "a UCS's origin is moved north instead of south in y", file: DO, from: "\"20\", String(shift.dy - o.y)", to: "\"20\", String(shift.dy + o.y)" },
  { name: "a UCS's origin leaves out the project easting", file: DO, from: "\"10\", String(shift.dx + o.x)", to: "\"10\", String(o.x)" },
  { name: "the table of UCS is not written", file: E, from: "...ucsTable(p, shift),", to: "" },
  { name: "a line's end is written without the project easting", file: E, from: "shift.dx + item.points![1][0],", to: "item.points![1][0]," },
  { name: "a line's end is written without the project northing", file: E, from: "shift.dy - item.points![1][1],", to: "-item.points![1][1]," },
  { name: "a polyline's vertices are written without the project origin", file: E, from: "put(10, shift.dx + pt[0], 20, shift.dy - pt[1]);", to: "put(10, pt[0], 20, -pt[1]);" },
  { name: "the height is left out of every written point", file: E, from: "30, shift.dz + l.elevation];", to: "30, l.elevation];" },
  // the import
  { name: "a drawing beyond the design's reach is never brought back", file: DO, from: "Math.abs(x) <= DESIGN_REACH && Math.abs(y) <= DESIGN_REACH", to: "true" },
  { name: "the project origin's northing is rounded the wrong way", file: DO, from: "Math.ceil(-minY / 1000)", to: "Math.floor(-minY / 1000)" },
  { name: "the project origin's easting is rounded the wrong way", file: DO, from: "Math.floor(minX / 1000)", to: "Math.ceil(minX / 1000)" },
  { name: "a drawing is moved the wrong way in y when it is brought back", file: DO, from: "moveY: northing * 1000", to: "moveY: -northing * 1000" },
  { name: "a drawing is moved the wrong way in x when it is brought back", file: DO, from: "moveX: -easting * 1000", to: "moveX: easting * 1000" },
  { name: "a UCS's y is not flipped to run south", file: DO, from: "-record.origin[1] * factor + move.moveY", to: "record.origin[1] * factor + move.moveY" },
  { name: "a UCS's x axis is read as an angle from the wrong axis", file: DO, from: "Math.atan2(record.xaxis[1], record.xaxis[0])", to: "Math.atan2(record.xaxis[0], record.xaxis[1])" },
  { name: "a UCS's x is not scaled by the file's unit", file: DO, from: "record.origin[0] * factor + move.moveX", to: "record.origin[0] + move.moveX" },
  { name: "CAD's own UCS names are read as local origins", file: DO, from: "name.startsWith(\"*\") ||", to: "" },
  { name: "a repeated UCS name is read twice", file: DO, from: "|| taken.has(name.toLowerCase())", to: "" },
  { name: "more than 50 UCS are read", file: DO, from: "|| origins.length >= MAX_LOCAL_ORIGINS", to: "" },
  { name: "a UCS's x axis is read without its x", file: DO, from: "else if (code === \"11\" && Number.isFinite(number)) current.xaxis[0] = number;", to: "else if (code === \"11\" && Number.isFinite(number)) current.xaxis[0] = 1;" },
  { name: "a far drawing is read where it lies, beyond the design's reach", file: E, from: "if (far) {", to: "if (false) {" },
  { name: "the project origin is not recorded when a drawing is brought back", file: E, from: "project: { easting: far.easting, northing: far.northing, height: 0 }, ", to: "" },
  { name: "the UCS of a file are not read", file: E, from: "p.coordinateSystems = { ...p.coordinateSystems, local: ucs.origins };", to: "" },
  // the places that use them
  { name: "a step that changes only the origins is named as a settings change", file: F, from: "return \"change coordinate systems\";", to: "return \"change design settings\";" },
  { name: "the DXF report does not say the file is in world coordinates", file: R, from: "origin !== undefined && entry(\"coordinates\"", to: "false && entry(\"coordinates\"" },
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
