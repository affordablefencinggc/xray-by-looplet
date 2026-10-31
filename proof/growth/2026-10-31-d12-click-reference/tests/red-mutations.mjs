// D-12 (3) click-to-reference: deliberate breaks of the module that makes a reference from a click on a view (the sheets a reference can be made from, the label offered, the default sheet, the refusals, the reference made),
// run against its suite; each must go red. The panel and the click on the paper are proved by the browser journey's own breaks.
// Usage: node proof/growth/2026-10-31-d12-click-reference/tests/red-mutations.mjs [out.json]   (--check only verifies that every mutation applies exactly once)
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
const MOD = "src/studio/architect/sheetViewReference.ts";
const suites = ["src/studio/architect/sheetViewReference.test.ts"];
function applyBreak(m, text) {
  const count = text.split(m.from).length - 1;
  if (count !== 1) throw new Error(`${m.name}: expected exactly 1 match in ${m.file}, found ${count}`);
  return text.replace(m.from, () => m.to);
}
const mutations = [
  { name: "an archived sheet is offered as the sheet a reference is made from", file: MOD, from: ".filter((sheet) => !sheet.archived)", to: ".filter(() => true)" },
  { name: "the label offered counts the references of every sheet", file: MOD, from: ".filter((ref) => ref.fromSheetId === fromSheetId)", to: ".filter(() => true)" },
  { name: "the label offered is always Detail 1", file: MOD, from: "while (used.has(`detail ${n}`)) n++;", to: "" },
  { name: "a label used in another case is not counted as used", file: MOD, from: ".map((ref) => ref.label.toLowerCase())", to: ".map((ref) => ref.label)" },
  { name: "the sheet offered by default may be the sheet shown", file: MOD, from: "live.find((sheet) => sheet.id !== shownSheetId)?.id ?? live.find", to: "live.find((sheet) => sheet.id === shownSheetId)?.id ?? live.find" },
  { name: "the only sheet is not offered as the default", file: MOD, from: " ?? live.find((sheet) => sheet.id === shownSheetId)?.id ?? null;", to: " ?? null;" },
  { name: "a reference can be made from a sheet that is not live or not there", file: MOD, from: 'if (!fromSheetOptions(project).some((sheet) => sheet.id === plan.fromSheetId)) throw Error("Choose the sheet the reference is made from.");', to: "" },
  { name: "a reference can be made to a view that is not on the sheet", file: MOD, from: 'if (!targetViewports(project, toSheetId, null).some((view) => view.id === viewportId)) throw Error("That view is not on this sheet.");', to: "" },
  { name: "the reference points at the whole sheet, not the view", file: MOD, from: "toIssueId: null, toViewportId: viewportId }", to: "toIssueId: null }" },
  { name: "the design returned shares its parts with the design given", file: MOD, from: "{ ...structuredClone(project), sheetReferences: list }", to: "{ ...project, sheetReferences: list }" },
  { name: "the reference returned is the first of the list, not the new one", file: MOD, from: "list[list.length - 1]!", to: "list[0]!" },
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
if (after.fail !== 0) throw new Error("the suite is not green after the file was put back");
if (process.argv[2]) fs.writeFileSync(path.join(root, process.argv[2]), JSON.stringify({ baseline, mutations: results, restored: after, allRed }, null, 2) + "\n");
console.log(allRed ? `all ${mutations.length} mutations were caught` : "SOME MUTATIONS WERE NOT CAUGHT");
process.exitCode = allRed ? 0 : 1;
