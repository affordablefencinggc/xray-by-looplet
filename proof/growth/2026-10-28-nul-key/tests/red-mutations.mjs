// NUL fix red runs: break one thing at a time, run the suite that carries the new tests, record whether the tests notice, restore the file.
// Usage: node proof/growth/2026-10-28-nul-key/tests/red-mutations.mjs [out.json]
// Every mutation must match its target text exactly once. The first four must turn a test red; the last one is a known survivor and is recorded as such (see the README).
// The file is read and restored as bytes, because the fourth mutation writes a NUL byte into it.
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
const suites = ["src/studio/takeoffMarkerDuplicates.test.ts"];
const items = "src/studio/takeoffItems.ts";
const MINE = /^(is the sheet number, a NUL character|never gives one key|takeoffItems\.ts holds no raw NUL)/;
const BS = "\\"; // one backslash, kept apart from the letter u so that no tool turns the escape into the character it names
const NUL = String.fromCharCode(0);

const mutations = [
  { name: "the separator is a colon", file: items, from: "return `${sheet}" + BS + "u0000${itemId}`;", to: "return `${sheet}:${itemId}`;", mustBeCaught: true },
  { name: "the separator is left out", file: items, from: "return `${sheet}" + BS + "u0000${itemId}`;", to: "return `${sheet}${itemId}`;", mustBeCaught: true },
  { name: "the separator is the character for code point 1", file: items, from: BS + "u0000${itemId}`;", to: BS + "u0001${itemId}`;", mustBeCaught: true },
  { name: "a raw NUL byte is put back into the source (in the comment above the helper)", file: items, from: "a NUL character, the item id.", to: "a NUL" + NUL + " character, the item id.", mustBeCaught: true },
  { name: "the grouping goes back to a space key instead of calling the helper (survives: every unambiguous separator groups the same)", file: items,
    from: "const key = markerGroupKey(measurement.sheet, measurement.itemId);", to: "const key = `${measurement.sheet} ${measurement.itemId}`;", mustBeCaught: false },
];

function runSuites() {
  // The TAP reporter is plain ASCII: "not ok N - name" for a failing test or a test file that cannot be loaded, "# pass N" and "# fail N" for the totals.
  const r = spawnSync(process.execPath, ["--experimental-strip-types", "--test", "--test-reporter=tap", ...suites], { cwd: root, encoding: "utf8" });
  const out = `${r.stdout}\n${r.stderr}`;
  const notOk = [...out.matchAll(/^\s*not ok \d+ - (.+)$/gm)].map((m) => m[1]);
  const failed = [...new Set(notOk.filter((name) => MINE.test(name)))];
  const fileFailed = notOk.some((name) => /\.test\.ts$/.test(name));
  const pass = Number((out.match(/^# pass (\d+)/m) ?? [])[1] ?? NaN);
  const fail = Number((out.match(/^# fail (\d+)/m) ?? [])[1] ?? NaN);
  return { pass, fail, failed, fileFailed };
}

const baseline = runSuites();
console.log(`baseline: pass ${baseline.pass}, fail ${baseline.fail}`);
if (baseline.fail !== 0) throw new Error("the suite must be green before the red runs");
const results = [];
let ok = true;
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
    const caught = run.failed.length > 0 || run.fileFailed;
    results.push({ mutation: m.name, file: m.file, mustBeCaught: m.mustBeCaught, caught, ...run });
    console.log(`${caught ? "RED  " : "GREEN"} ${m.name}: ${run.failed.length} named tests failing${run.fileFailed ? ", the test file failed to load" : ""}`);
    for (const f of run.failed) console.log(`      - ${f.slice(0, 150)}`);
    if (m.mustBeCaught && !caught) ok = false;
    if (!m.mustBeCaught && caught) ok = false; // a survivor that is caught means the README is out of date
  } finally {
    fs.writeFileSync(file, original);
  }
}
const after = runSuites();
console.log(`restored: pass ${after.pass}, fail ${after.fail}`);
const summary = { suites, baseline, mutations: results, restored: after, everyExpectedMutationBehaved: ok && after.fail === 0 };
if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify(summary, null, 2) + "\n");
if (!summary.everyExpectedMutationBehaved) process.exit(1);
