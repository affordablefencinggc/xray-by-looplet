// D-12 default viewports: deliberate breaks of how a sheet with no viewport of its own offers the plan it draws as a detail (live and in an issue's frozen layout), run against the detail-target suite; each must go red.
// Usage: node proof/growth/2026-10-31-d12-default-viewports/tests/red-mutations.mjs [out.json]   (--check only verifies that every mutation applies)
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
const DT = "src/studio/architect/sheetDetailTargets.ts";
const suites = ["src/studio/architect/sheetDetailTargets.test.ts", "src/studio/architect/sheetReferencesInDesign.test.ts"];
function applyBreak(m, text) {
  const count = text.split(m.from).length - 1;
  if (count !== 1) throw new Error(`${m.name}: expected exactly 1 match in ${m.file}, found ${count}`);
  return text.replace(m.from, () => m.to);
}
const mutations = [
  { name: "a live sheet with no viewport offers nothing (the old rule)", file: DT, from: "drawnViewports(live.layout, project.levels).map(", to: "live.layout.viewports.map(" },
  { name: "an issue's frozen layout with no viewport offers nothing", file: DT, from: "return drawnViewports(frozen.layout, levels).map(", to: "return frozen.layout.viewports.map(" },
  { name: "the default plan has another id than the paper's", file: DT, from: 'export const DEFAULT_VIEWPORT_ID = "default-plan";', to: 'export const DEFAULT_VIEWPORT_ID = "default";' },
  { name: "the default plan is offered even when the sheet has viewports of its own", file: DT, from: "layout.viewports.length ? [...layout.viewports] : levels[0] ?", to: "levels[0] ? [...layout.viewports]," },
  { name: "the default plan is named with another scale than the sheet's", file: DT, from: 'view: "plan", levelId: levels[0].id, scale: layout.scale }] : [];', to: 'view: "plan", levelId: levels[0].id, scale: "50" }] : [];' },
  { name: "the default plan is named as another view", file: DT, from: 'view: "plan", levelId: levels[0].id, scale: layout.scale }] : [];', to: 'view: "north", levelId: levels[0].id, scale: layout.scale }] : [];' },
  { name: "the default plan is not on the first level", file: DT, from: 'view: "plan", levelId: levels[0].id, scale: layout.scale }] : [];', to: 'view: "plan", levelId: "no-such-level", scale: layout.scale }] : [];' },
  { name: "a viewport of the sheet's own is dropped when there is only one", file: DT, from: "layout.viewports.length ? [...layout.viewports] :", to: "layout.viewports.length > 1 ? [...layout.viewports] :" },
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
