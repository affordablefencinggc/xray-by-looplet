// R-09 "Measurement in 3D": "Picked distance reports coordinates and units with known accuracy." Tick-prep runner (wk-r3d, 2026-11-11).
//   node proof/growth/2026-11-11-r09-tick/browser/r09-tick.mjs <base url>
// Runs the row's newest journeys, copied UNCHANGED into this package (cmp-identical to proof/growth/2026-11-05-r09-3d-measure/browser/), on the tip:
//   1. browser/r09-journey.mjs --tag=tick: the authored design measure against an independent camera and ray caster on four synthetic designs, and the prepared
//      reconstruction's refusal in words (stage P); 150 checks per size on 2026-11-05.
//   2. browser/r09-plan-trace-derived.mjs (a DERIVED copy of r09-plan-trace-baseline.mjs with one added click that opens the closed "Show or hide parts" row; DERIVED-2026-11-11.md): the automatic plan trace's measure with its verified scale and the printed overall dimensions; 22 checks on 2026-11-05.
// Writes browser/r09-tick.json: PASS only when both passed at desktop 1280x800 and tablet 834x1112 with 0 failed checks and a clean source record.
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { join, relative, resolve } from "node:path";

const browserDir = import.meta.dirname, packageDir = resolve(browserDir, ".."), repoRoot = resolve(packageDir, "..", "..", "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8131/";
const rel = (p) => relative(repoRoot, p).replaceAll("\\", "/");
const git = (args) => execFileSync("git", args, { cwd: repoRoot, encoding: "utf8" }).trim();
const CODE = ["src/studio/modelMeasurement.ts", "src/studio/SourceModelViewer.tsx", "engine/python/xray/dimension_strings.py", "src/studio/designMeasureFormat.ts", "src/studio/designMeasureLayer.ts",
  "src/studio/designMeasurement.ts", "src/studio/DesignMeasureControls.tsx", "src/studio/SourceBuildingViewer.tsx", "src/studio/planTraceGate.ts"];
const evidence = { schema: "xray.r09.tick/v1", row: "R-09", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), subject: git(["log", "-1", "--format=%s"]), changes: git(["status", "--porcelain", "--", ...CODE]) },
  journeys: [], runs: [], screenshots: [], browserErrors: [], result: "RUNNING" };

const JOURNEYS = [
  { id: "design-measure", script: join(browserDir, "r09-journey.mjs"), args: ["--tag=tick"], json: join(packageDir, "evidence-tick.json"),
    count: (j) => ["desktop-1280x800", "tablet-834x1112"].map((name) => { const c = j.checks.filter((x) => x.viewport === name); return { name, total: c.length, failed: c.filter((x) => !x.pass).map((x) => `${x.design}:${x.stage}:${x.id}`) }; }) },
  { id: "plan-trace", script: join(browserDir, "r09-plan-trace-derived.mjs"), args: [], json: join(packageDir, "r09-browser-green.json"),
    count: (j) => j.runs.map((r) => { const steps = r.steps ?? (r.walks ?? []).flatMap((w) => w.steps); return { name: r.name, total: steps.length, failed: steps.filter((s) => !s.pass).map((s) => s.id) }; }) },
];
// --summarise-only rebuilds r09-tick.json from the result files and logs the last run left, without running a browser (used once on 2026-11-11 after an
// aggregation fix: the design journey records pageErrors as a count per walk, which the first version listed as errors; see the README).
const summariseOnly = process.argv.includes("--summarise-only");
if (summariseOnly) evidence.summarisedFromExistingResults = true;
for (const jr of JOURNEYS) {
  const t0 = Date.now(), logPath = join(packageDir, "tests", `${jr.id}.log`);
  let res;
  if (summariseOnly) res = { status: Number(/^exit: (\d+)/m.exec(readFileSync(logPath, "utf8"))?.[1] ?? NaN) };
  else {
    rmSync(jr.json, { force: true });
    res = spawnSync("node", [jr.script, baseUrl, ...jr.args], { cwd: repoRoot, encoding: "utf8", timeout: 1_800_000, maxBuffer: 1 << 26 });
    writeFileSync(logPath, `$ node ${rel(jr.script)} ${baseUrl} ${jr.args.join(" ")}\nexit: ${res.status}\n\n${res.stdout}\n${res.stderr}`);
  }
  const j = existsSync(jr.json) ? JSON.parse(readFileSync(jr.json, "utf8")) : null;
  const perSize = j ? jr.count(j) : [];
  const walkErrors = (r) => (typeof r.pageErrors === "number" ? (r.pageErrors > 0 ? [`${r.name} ${r.design ?? ""}: ${r.pageErrors} page errors`] : []) : (r.pageErrors ?? []));
  const pageErrors = j ? [...(j.browserErrors ?? []), ...(j.runs ?? []).flatMap(walkErrors), ...(j.checks ?? []).filter((c) => /browser-errors/.test(c.id) && !c.pass).map((c) => c.detail)] : ["no result file"];
  const pass = res.status === 0 && !!j && j.result === "PASS" && !j.source?.changes && perSize.length === 2 && perSize.every((s) => s.total > 0 && s.failed.length === 0);
  evidence.journeys.push({ id: jr.id, script: rel(jr.script), json: rel(jr.json), exit: res.status, result: j?.result ?? "NO-RESULT", sourceCommit: j?.source?.commit, sourceChanges: j?.source?.changes ?? null,
    seconds: Math.round((Date.now() - t0) / 1000), perSize, pass });
  evidence.browserErrors.push(...pageErrors.map((e) => `${jr.id}: ${e}`));
  for (const s of j?.screenshots ?? []) evidence.screenshots.push({ journey: jr.id, ...s, file: rel(join(packageDir, s.file)) });
  console.log(`${jr.id}: ${pass ? "PASS" : "FAIL"} exit ${res.status}; ${perSize.map((s) => `${s.name} ${s.total - s.failed.length}/${s.total}`).join("; ")}; ${Math.round((Date.now() - t0) / 1000)} s`);
  for (const s of perSize) for (const f of s.failed) console.log("  FAIL", s.name, f);
}
for (const name of ["desktop-1280x800", "tablet-834x1112"]) {
  const parts = evidence.journeys.map((jr) => ({ journey: jr.id, ...(jr.perSize.find((s) => s.name === name) ?? { total: 0, failed: ["missing"] }) }));
  evidence.runs.push({ name, total: parts.reduce((a, p) => a + p.total, 0), failed: parts.reduce((a, p) => a + p.failed.length, 0), parts });
}
evidence.result = evidence.journeys.every((jr) => jr.pass) && evidence.browserErrors.length === 0 && !evidence.source.changes && evidence.journeys.every((jr) => jr.sourceCommit === evidence.source.commit) ? "PASS" : "FAIL";
evidence.finishedAt = new Date().toISOString();
writeFileSync(join(browserDir, "r09-tick.json"), JSON.stringify(evidence, null, 2) + "\n");
console.log(`R-09 tick: ${evidence.result}; ${evidence.runs.map((r) => `${r.name} ${r.total - r.failed}/${r.total}`).join("; ")}; ${evidence.screenshots.length} captures; source ${evidence.source.commit.slice(0, 9)} changes ${JSON.stringify(evidence.source.changes)}`);
process.exit(evidence.result === "PASS" ? 0 : 1);
