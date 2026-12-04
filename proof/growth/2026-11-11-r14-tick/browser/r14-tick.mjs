// R-14 "Image/video export and accessibility": "Output is legible and controls support keyboard operation." Tick-prep harness (wk-r3d, 2026-11-11).
// The package route runs this file: node proof/growth/2026-11-11-r14-tick/browser/r14-tick.mjs <base url>
// It runs the row's newest journeys, copied UNCHANGED into this package (cmp-identical to the 2026-11-06, 2026-11-07 and 2026-11-08 originals),
// one after the other at desktop 1280x800 and tablet 834x1112 with real key presses, and writes r14-tick.json: result PASS only when every
// journey passed with 0 failed checks and 0 browser errors, source.commit the tip it ran on, source.changes the git status of the row's
// code paths (must be empty), and the captures of all four journeys.
//   1. browser/r14-export-a11y.mjs (2026-11-06): the AI render download, the three 3D PNGs, the sheet PNG, the site visualisation; 213 checks per size then.
//   2. browser/r14-keyboard-walk.mjs (2026-10-28 / 2026-11-06): the three 3D canvases by keyboard; 63 checks per size then.
//   3. browser/discard-journey.mjs (2026-11-07): Discard on the Render page by keyboard; 12 checks per size then.
//   4. browser-new/r14-recorded-exports-journey.mjs (2026-11-08): the Prepared reconstruction PNG, the recorded-view PNG after a reload, the brief JSON; 55 checks per size then.
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { join, relative, resolve } from "node:path";

const browserDir = import.meta.dirname, packageDir = resolve(browserDir, ".."), repoRoot = resolve(packageDir, "..", "..", "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8131/";
const rel = (p) => relative(repoRoot, p).replaceAll("\\", "/");
const git = (args) => execFileSync("git", args, { cwd: repoRoot, encoding: "utf8" }).trim();
const CODE = ["src/studio/RenderStudio.tsx", "src/studio/SiteImport.tsx", "src/studio/siteVisualisationFile.ts", "src/studio/siteVisualisationFile.test.ts", "src/studio/SourceBuildingViewer.tsx",
  "src/studio/SourceModelViewer.tsx", "src/studio/architect/Architect3D.tsx", "src/studio/architect/designImage.ts", "src/studio/architect/ArchitectSheets.tsx", "src/studio/architect/sheetImageExport.ts",
  "src/studio/orbitKeyboard.ts", "src/studio/assistant/renderTool.ts", "src/studio/canvasBlank.ts", "src/studio/modelExportFooter.ts", "src/studio/modelViewSnapshot.ts", "src/studio/recordedViewPng.ts"];

const evidence = { schema: "xray.r14.tick/v1", row: "R-14", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), subject: git(["log", "-1", "--format=%s"]), changes: git(["status", "--porcelain", "--", ...CODE]) },
  journeys: [], runs: [], screenshots: [], browserErrors: [], result: "RUNNING" };

// The 6.7 MB noise fixture of the large-image case is generated, not committed (the 2026-11-06 README says so); its SHA-256 is checked.
if (!existsSync(join(packageDir, "fixtures", "render-noise-large.png"))) execFileSync("node", [join(browserDir, "make-png-fixture.mjs")], { stdio: "inherit" });
const noise = createHash("sha256").update(readFileSync(join(packageDir, "fixtures", "render-noise-large.png"))).digest("hex");
evidence.fixtures = { "render-noise-large.png": { sha256: noise, expected: "deb5abb2cf760638f9c8f091a1faa0a9d4d6a8af9afcbfa7bebde9d8615f6545", generatedNotCommitted: true } };

const JOURNEYS = [
  { id: "export-a11y", script: join(browserDir, "r14-export-a11y.mjs"), args: [], json: join(browserDir, "r14-green.json"),
    count: (j) => j.runs.map((r) => ({ name: r.name, total: r.checks.length, failed: r.checks.filter((c) => !c.pass).map((c) => c.id) })) },
  { id: "keyboard-walk", script: join(browserDir, "r14-keyboard-walk.mjs"), args: [], json: join(browserDir, "r14-keyboard-walk-green.json"),
    count: (j) => j.runs.map((r) => { const steps = (r.walks ?? []).flatMap((w) => w.steps); return { name: r.name, total: steps.length, failed: steps.filter((s) => !s.pass).map((s) => s.id) }; }) },
  { id: "discard", script: join(browserDir, "discard-journey.mjs"), args: ["--tag=tick"], json: join(browserDir, "discard-tick.json"),
    count: (j) => j.runs.map((r) => ({ name: r.name, total: r.checks, failed: j.failedIds?.[r.name] ?? [] })) },
  { id: "recorded-exports", script: join(packageDir, "browser-new", "r14-recorded-exports-journey.mjs"), args: ["--tag=tick"], json: join(packageDir, "browser-new", "r14-recorded-exports-tick.json"),
    count: (j) => j.runs.map((r) => ({ name: r.name, total: r.checks.length, failed: r.checks.filter((c) => !c.pass).map((c) => `${c.stage}:${c.id}`) })) },
];

for (const jr of JOURNEYS) {
  rmSync(jr.json, { force: true });
  const t0 = Date.now();
  const res = spawnSync("node", [jr.script, baseUrl, ...jr.args], { cwd: repoRoot, encoding: "utf8", timeout: 1_200_000, maxBuffer: 1 << 26 });
  writeFileSync(join(packageDir, "tests", `${jr.id}.log`), `$ node ${rel(jr.script)} ${baseUrl} ${jr.args.join(" ")}\nexit: ${res.status}\n\n${res.stdout}\n${res.stderr}`);
  const j = existsSync(jr.json) ? JSON.parse(readFileSync(jr.json, "utf8")) : null;
  const perSize = j ? jr.count(j) : [];
  const errs = j ? [...(j.browserErrors ?? []), ...(j.checks ?? []).filter((c) => /browser-error/.test(c.id) && !c.pass).map((c) => c.text ?? c.detail)] : ["no result file"];
  const pass = res.status === 0 && !!j && j.result === "PASS" && !j.source?.changes && perSize.length === 2 && perSize.every((s) => s.total > 0 && s.failed.length === 0);
  evidence.journeys.push({ id: jr.id, script: rel(jr.script), json: rel(jr.json), exit: res.status, result: j?.result ?? "NO-RESULT", sourceCommit: j?.source?.commit, sourceChanges: j?.source?.changes ?? null,
    seconds: Math.round((Date.now() - t0) / 1000), perSize, pass });
  evidence.browserErrors.push(...errs.map((e) => `${jr.id}: ${e}`));
  for (const s of j?.screenshots ?? []) evidence.screenshots.push({ journey: jr.id, ...s, file: rel(join(packageDir, s.file)) });
  console.log(`${jr.id}: ${pass ? "PASS" : "FAIL"} exit ${res.status}; ${perSize.map((s) => `${s.name} ${s.total - s.failed.length}/${s.total}`).join("; ")}; ${Math.round((Date.now() - t0) / 1000)} s`);
  for (const s of perSize) for (const f of s.failed) console.log("  FAIL", s.name, f);
}
for (const name of ["desktop-1280x800", "tablet-834x1112"]) {
  const parts = evidence.journeys.map((jr) => ({ journey: jr.id, ...(jr.perSize.find((s) => s.name === name) ?? { total: 0, failed: ["missing"] }) }));
  evidence.runs.push({ name, total: parts.reduce((a, p) => a + p.total, 0), failed: parts.reduce((a, p) => a + p.failed.length, 0), parts });
}
evidence.result = evidence.journeys.length === JOURNEYS.length && evidence.journeys.every((jr) => jr.pass) && evidence.browserErrors.length === 0 && !evidence.source.changes
  && evidence.journeys.every((jr) => jr.sourceCommit === evidence.source.commit) && noise === evidence.fixtures["render-noise-large.png"].expected ? "PASS" : "FAIL";
// The large-image downloads (about 6.7 MB each) are not kept, as in the 2026-11-06 package.
// The small PNG download shares its name with the large one, which overwrites it; any download over 5 MB is removed and listed.
evidence.removedLargeDownloads = [];
const sweep = (dir) => { if (!existsSync(dir)) return; for (const e of readdirSync(dir, { withFileTypes: true })) { const p = join(dir, e.name); if (e.isDirectory()) sweep(p); else if (statSync(p).size > 5_000_000) { evidence.removedLargeDownloads.push({ file: rel(p), bytes: statSync(p).size, sha256: createHash("sha256").update(readFileSync(p)).digest("hex") }); rmSync(p); } } };
sweep(join(packageDir, "exports"));
evidence.finishedAt = new Date().toISOString();
writeFileSync(join(browserDir, "r14-tick.json"), JSON.stringify(evidence, null, 2) + "\n");
console.log(`R-14 tick: ${evidence.result}; ${evidence.runs.map((r) => `${r.name} ${r.total - r.failed}/${r.total}`).join("; ")}; ${evidence.screenshots.length} captures; source ${evidence.source.commit.slice(0, 9)} changes ${JSON.stringify(evidence.source.changes)}`);
process.exit(evidence.result === "PASS" ? 0 : 1);
