// T-05 red runs: break one thing at a time, run the suite that carries the T-05 tests, record which tests go red, restore the file.
// Usage: node proof/growth/2026-10-27-t05-area-basis-csv/tests/red-mutations.mjs [out.json]
// Every mutation must match its target text exactly once and turn at least one T-05 test (or the column-count test it changed) red. The files are restored afterwards.
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
const suites = ["src/studio/takeoffItems.test.ts"];
const area = "src/studio/sourceAreaMeasurement.ts", items = "src/studio/takeoffItems.ts";
const MINE = /^(T-05:|holds reversed, fully overlapping source lines)/; // the T-05 tests, and the existing test whose column count this change moved from 32 to 36

const mutations = [
  { name: "a roof plane with pitch evidence is labelled as a plan area", file: area,
    from: 'basis: "sloped-surface", pitchDegrees: slope.pitchDegrees };', to: 'basis: "plan", pitchDegrees: slope.pitchDegrees };' },
  { name: "a room is labelled as a sloped surface", file: area,
    from: 'reason: null, basis: "plan", pitchDegrees: null };', to: 'reason: null, basis: "sloped-surface", pitchDegrees: null };' },
  { name: "an area that cannot be measured is labelled as a plan area", file: area,
    from: 'formula: "", reason, basis: "not-established", pitchDegrees: null });', to: 'formula: "", reason, basis: "plan", pitchDegrees: null });' },
  { name: "the pitch is dropped from a sloped roof", file: area,
    from: 'basis: "sloped-surface", pitchDegrees: slope.pitchDegrees };', to: 'basis: "sloped-surface", pitchDegrees: null };' },
  { name: "the basis is not passed on to the takeoff (every area reads as a plan area)", file: items,
    from: "areaBasis: { basis: result.basis,", to: 'areaBasis: { basis: "plan" as const,' },
  { name: "the plan area is not passed on to the takeoff", file: items,
    from: "projectedAreaM2: result.projectedAreaM2, pitchDegrees: result.pitchDegrees,", to: "projectedAreaM2: null, pitchDegrees: result.pitchDegrees," },
  { name: "the pitch is not passed on to the takeoff", file: items,
    from: "pitchDegrees: result.pitchDegrees, formula: result.formula },", to: "pitchDegrees: null, formula: result.formula }," },
  { name: "the formula is not passed on to the takeoff", file: items,
    from: "formula: result.formula },", to: 'formula: "" },' },
  { name: "a sloped surface is described as a plan area in the export", file: items,
    from: 'if (areaBasis.basis === "sloped-surface") return "sloped roof surface (this is the quantity)";', to: 'if (areaBasis.basis === "sloped-surface") return "plan area (this is the quantity)";' },
  { name: "a roof without pitch evidence is not warned about in the export", file: items,
    from: '"roof surface not established (the plan area is not the quantity)"', to: '"plan area (this is the quantity)"' },
  { name: "the four columns are added without the pack padding, so they land under the pack columns", file: items,
    from: '      "", "", "", "", // the four pack columns do not apply to one measurement\n', to: "" },
  { name: "the header does not name the new columns", file: items,
    from: '    "Area basis", "Plan (projected) area m2", "Roof pitch degrees", "Area formula",\n', to: "" },
  { name: "the pitch is exported in the plan area column", file: items,
    from: 'return basis ? [areaBasisLabel(basis), basis.projectedAreaM2 ?? "", basis.pitchDegrees ?? "", basis.formula]', to: 'return basis ? [areaBasisLabel(basis), basis.pitchDegrees ?? "", basis.projectedAreaM2 ?? "", basis.formula]' },
  // The three below were added with the review fixes of 2026-10-29 (proof/growth/2026-10-28-t05-fixes): the original 13 above are unchanged.
  { name: "an area on a sample drawing, or with no single active drawing, states no basis (finding 40)", file: items,
    from: '      ...(entityType === "area" ? { areaBasis: { basis: "not-established" as const, projectedAreaM2: null, pitchDegrees: null, formula: "" } } : {}),\n', to: "" },
  { name: "a run or a marker on a sample drawing is given an area basis too (finding 40)", file: items,
    from: '...(entityType === "area" ? { areaBasis: { basis: "not-established" as const,', to: '...(true ? { areaBasis: { basis: "not-established" as const,' },
  { name: "an area that could not be measured at all is described with the long roof wording, so a room reads as a roof (finding 41)", file: items,
    from: 'return areaBasis.projectedAreaM2 === null ? "not established" : "roof surface not established (the plan area is not the quantity)";', to: 'return "roof surface not established (the plan area is not the quantity)";' },
];

function runSuites() {
  // The TAP reporter is plain ASCII: "not ok N - name" for a failing test, "# pass N" and "# fail N" for the totals.
  const r = spawnSync(process.execPath, ["--experimental-strip-types", "--test", "--test-reporter=tap", ...suites], { cwd: root, encoding: "utf8" });
  const out = `${r.stdout}\n${r.stderr}`;
  const failed = [...out.matchAll(/^\s*not ok \d+ - (.+)$/gm)].map((m) => m[1]).filter((name) => MINE.test(name));
  const pass = Number((out.match(/^# pass (\d+)/m) ?? [])[1] ?? NaN);
  const fail = Number((out.match(/^# fail (\d+)/m) ?? [])[1] ?? NaN);
  return { pass, fail, failed: [...new Set(failed)] };
}

const baseline = runSuites();
console.log(`baseline: pass ${baseline.pass}, fail ${baseline.fail}`);
if (baseline.fail !== 0) throw new Error("the suite must be green before the red runs");
const results = [];
let allRed = true;
for (const m of mutations) {
  const file = path.join(root, m.file);
  const original = fs.readFileSync(file);
  const text = original.toString("utf8");
  if (!Buffer.from(text, "utf8").equals(original)) throw new Error(`${m.file} does not round-trip as UTF-8`);
  const count = text.split(m.from).length - 1;
  if (count !== 1) throw new Error(`${m.name}: expected exactly 1 match in ${m.file}, found ${count}`);
  try {
    fs.writeFileSync(file, text.replace(m.from, () => m.to));
    const run = runSuites();
    results.push({ mutation: m.name, file: m.file, ...run });
    console.log(`${run.failed.length > 0 ? "RED  " : "GREEN (not caught!) "}${m.name}: ${run.failed.length} tests failing`);
    for (const f of run.failed) console.log(`      - ${f.slice(0, 150)}`);
    if (run.failed.length === 0) allRed = false;
  } finally {
    fs.writeFileSync(file, original);
  }
}
const after = runSuites();
console.log(`restored: pass ${after.pass}, fail ${after.fail}`);
const summary = { suites, baseline, mutations: results, restored: after, everyMutationCaught: allRed && after.fail === 0 };
if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify(summary, null, 2) + "\n");
if (!summary.everyMutationCaught) process.exit(1);
