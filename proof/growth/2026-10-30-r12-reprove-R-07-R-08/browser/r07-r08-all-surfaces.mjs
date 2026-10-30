// R-07 and R-08 on every surface that records a view (the chief, wave 27, 2026-10-30). The package runs one harness per row, and R-07
// and R-08 share this package, so this one runs the three walks in turn and passes only when all three pass:
//   1. r08-record-restore.mjs: the bundled Ruffles reconstruction (camera, selection, display options, Visual settings, note, pixels, PNG).
//   2. design-views-button.mjs: an authored design shown with Visualise > 3D viewer > "Show my design" (w-field, copied unchanged).
//   3. components-views.mjs: the source-linked components of the engine's synthetic demo-house.dxf (w-field, copied unchanged).
// Each walk writes its own evidence beside this file and its captures under runs/; this file merges them into
// r07-r08-all-surfaces.json in the shape the package verifier reads (two runs, every capture, every fixture, one source commit).
//   node r07-r08-all-surfaces.mjs <base url>
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const here = import.meta.dirname;
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8140/";
const walks = [
  { surface: "Ruffles reconstruction", script: "r08-record-restore.mjs", result: "r08-record-restore.json" },
  { surface: "authored design shown with Show my design", script: "design-views-button.mjs", result: "design-views-green.json" },
  { surface: "source-linked components of demo-house.dxf", script: "components-views.mjs", result: "components-views-green.json" },
];
const startedAt = new Date().toISOString();
const done = [];
for (const walk of walks) {
  const run = spawnSync(process.execPath, [join(here, walk.script), baseUrl], { stdio: "inherit", timeout: 900_000 });
  const evidence = JSON.parse(readFileSync(join(here, walk.result), "utf8"));
  done.push({ ...walk, exit: run.status, evidence });
  console.log(`${walk.surface}: exit ${run.status}, ${evidence.result}, ${evidence.screenshots.length} captures, ${evidence.browserErrors.length} browser errors`);
}

const commits = new Set(done.map((w) => w.evidence.source?.commit));
const changes = done.map((w) => w.evidence.source?.changes).filter(Boolean).join("\n");
const failures = done.filter((w) => w.exit !== 0 || w.evidence.result !== "PASS").map((w) => w.surface);
if (commits.size !== 1) failures.push(`the walks ran on different commits: ${[...commits].join(", ")}`);
const runs = ["desktop-1280x800", "tablet-834x1112"].map((name) => {
  const parts = done.map((w) => ({ surface: w.surface, run: w.evidence.runs.find((r) => r.name === name) ?? null }));
  if (parts.some((p) => !p.run)) failures.push(`a walk has no ${name} run`);
  return { name, viewport: parts.find((p) => p.run)?.run.viewport, walks: parts };
});
const fixtures = {};
for (const w of done) for (const [key, f] of Object.entries(w.evidence.fixtures ?? (w.evidence.fixture ? { fixture: w.evidence.fixture } : {}))) fixtures[`${w.script}: ${key}`] = f;

const merged = {
  schema: "xray.r07-r08.all-surfaces/v1",
  baseUrl,
  startedAt,
  source: { ...done[0].evidence.source, changes },
  fixtures,
  walks: done.map((w) => ({ surface: w.surface, script: w.script, evidence: w.result, exit: w.exit, result: w.evidence.result, checks: (w.evidence.checks ?? []).length, captures: w.evidence.screenshots.length })),
  runs,
  screenshots: done.flatMap((w) => w.evidence.screenshots),
  exports: done.flatMap((w) => w.evidence.exports ?? []),
  browserErrors: done.flatMap((w) => w.evidence.browserErrors.map((e) => `${w.surface}: ${typeof e === "string" ? e : JSON.stringify(e)}`)),
  failures,
  result: failures.length === 0 && done.every((w) => w.evidence.browserErrors.length === 0) ? "PASS" : "FAIL",
  finishedAt: new Date().toISOString(),
};
writeFileSync(join(here, "r07-r08-all-surfaces.json"), JSON.stringify(merged, null, 2) + "\n");
console.log(`r07-r08-all-surfaces: ${merged.result} (${merged.screenshots.length} captures${failures.length ? "; " + failures.join("; ") : ""})`);
process.exit(merged.result === "PASS" ? 0 : 1);
