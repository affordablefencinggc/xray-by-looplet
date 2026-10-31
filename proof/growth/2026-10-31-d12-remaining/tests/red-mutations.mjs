// D-12 remaining (the one-time move-in of older references is remembered): deliberate breaks of sheetReferenceRules.ts, the suite run after each; each must go red.
// Usage: node proof/growth/2026-10-31-d12-remaining/tests/red-mutations.mjs [out.json]   (--check only verifies that every mutation applies)
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
const SR = "src/studio/architect/sheetReferenceRules.ts";
const suites = ["src/studio/architect/sheetReferencesInDesign.test.ts"];
function applyBreak(m, text) {
  const count = text.split(m.from).length - 1;
  if (count !== 1) throw new Error(`${m.name}: expected exactly 1 match in ${m.file}, found ${count}`);
  return text.replace(m.from, () => m.to);
}
const mutations = [
  { name: "the move is not remembered", file: SR, from: '  try { storage.setItem(movedReferencesKey(project.id), "1"); }', to: "  try { /* no mark */ }" },
  { name: "the mark is never read", file: SR, from: "if (storage.getItem(movedReferencesKey(project.id)) !== null) return", to: "if (false) return" },
  { name: "the mark is not per project", file: SR, from: "xray:sheet-references:moved:v1:${encodeURIComponent(projectId)}", to: "xray:sheet-references:moved:v1" },
  { name: "a mark is left before a refused or empty reading is known", file: SR, from: "  if (saved.value.length === 0) return { project, moved: 0, problem: null };", to: '  try { storage.setItem(movedReferencesKey(project.id), "1"); } catch {}\n  if (saved.value.length === 0) return { project, moved: 0, problem: null };' },
  { name: "the old record is deleted when it is moved", file: SR, from: '  try { storage.setItem(movedReferencesKey(project.id), "1"); }', to: '  try { storage.setItem(sheetReferencesKey(project.id), "{}"); storage.setItem(movedReferencesKey(project.id), "1"); }' },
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
if (baseline.fail !== 0) throw new Error("the suite must be green before the red runs");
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
if (after.fail !== 0) throw new Error("the suite is not green after the files were put back");
if (process.argv[2]) fs.writeFileSync(path.join(root, process.argv[2]), JSON.stringify({ baseline, mutations: results, restored: after, allRed }, null, 2) + "\n");
console.log(allRed ? `all ${mutations.length} mutations were caught` : "SOME MUTATIONS WERE NOT CAUGHT");
process.exitCode = allRed ? 0 : 1;
