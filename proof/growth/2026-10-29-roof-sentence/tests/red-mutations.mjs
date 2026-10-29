// Roof sentence red runs: break one thing at a time, run the suite that carries the new test, record which tests go red, restore the file.
// Usage: node proof/growth/2026-10-29-roof-sentence/tests/red-mutations.mjs [out.json]
// Every mutation must match its target text exactly once and turn the new test red. The file is restored afterwards. (The editor's own use of the function is a JSX line that no unit test reaches: the browser
// journey's red run, with the previous SourceAreaEditor.tsx put back, is what shows it.)
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
const suites = ["src/studio/sourceAreaMeasurement.test.ts"];
const file = "src/studio/sourceAreaMeasurement.ts";
const MINE = /^the area editor says the true roof surface is unverified only for a roof plane/;

const mutations = [
  { name: "the notice is given for every roof plane, also one with pitch evidence (the behaviour before the fix)",
    from: "(measurement?.roofSlope ? null : UNKNOWN_SLOPE_NOTICE)", to: "UNKNOWN_SLOPE_NOTICE" },
  { name: "the notice is given only for a roof plane that has pitch evidence (inverted)",
    from: "(measurement?.roofSlope ? null : UNKNOWN_SLOPE_NOTICE)", to: "(measurement?.roofSlope ? UNKNOWN_SLOPE_NOTICE : null)" },
  { name: "the notice is never given",
    from: "(measurement?.roofSlope ? null : UNKNOWN_SLOPE_NOTICE)", to: "(measurement?.roofSlope ? null : null)" },
  { name: "the sentence is changed",
    from: "Unknown slope permits a projected footprint only. The true roof surface remains unverified.", to: "Unknown slope permits a projected footprint only. The true roof surface is unverified." },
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
  const target = path.join(root, file);
  const original = fs.readFileSync(target);
  const text = original.toString("utf8");
  if (!Buffer.from(text, "utf8").equals(original)) throw new Error(`${file} does not round-trip as UTF-8`);
  // The sentence is in the file twice over (the constant and, once changed, nothing else): the match must be exact once.
  const count = text.split(m.from).length - 1;
  if (count !== 1) throw new Error(`${m.name}: expected exactly 1 match in ${file}, found ${count}`);
  try {
    fs.writeFileSync(target, text.replace(m.from, () => m.to));
    const run = runSuites();
    results.push({ mutation: m.name, file, ...run });
    console.log(`${run.failed.length > 0 ? "RED  " : "GREEN (not caught!) "}${m.name}: ${run.failed.length} tests failing`);
    for (const f of run.failed) console.log(`      - ${f.slice(0, 150)}`);
    if (run.failed.length === 0) allRed = false;
  } finally {
    fs.writeFileSync(target, original);
  }
}
const after = runSuites();
console.log(`restored: pass ${after.pass}, fail ${after.fail}`);
const summary = { suites, baseline, mutations: results, restored: after, everyMutationCaught: allRed && after.fail === 0 };
if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify(summary, null, 2) + "\n");
if (!summary.everyMutationCaught) process.exit(1);
