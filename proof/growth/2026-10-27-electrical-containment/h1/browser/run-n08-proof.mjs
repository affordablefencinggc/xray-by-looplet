import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../../../../");
const packageRoot = resolve(root, "proof/growth/2026-10-27-electrical-containment");
const h0 = "2b30fa6acd9508316274839f228ce84ea260fbbe";
const baseline = "0d0c15afec66e5611d6c33658c6802325477475b";
const files = [
  "src/studio/industries/IndustryDraftHost.tsx",
  "src/studio/industries/IndustryDraftWorkbench.tsx",
  "src/studio/industries/draftPanel.ts",
  "src/studio/industries/electrical/ElectricalDraftPanel.tsx",
  "src/studio/industries/electrical/ElectricalDraftResult.tsx",
  "src/studio/industries/electrical/containmentRoute.ts",
  "src/studio/industries/electrical/electricalForm.ts",
  "src/studio/industries/quantity-surveying/QsMeasuredGeometryScope.tsx",
];
const red = process.argv.includes("--expect-red");
const mode = red ? "expect-red" : "green";
const blobCommit = red ? baseline : h0;
const outputName = red ? "N-08-red-r8.json" : "N-08-green-r8.json";
const outputPath = resolve(packageRoot, "h1/browser", outputName);
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
const git = (args) => execFileSync("git", args, { cwd: root, encoding: "utf8", timeout: 30000 }).trim();
const gitBlob = (commit, path) => execFileSync("git", ["show", commit + ":" + path], { cwd: root, maxBuffer: 32 * 1024 * 1024 });
const head = git(["rev-parse", "HEAD"]);
assert.equal(head, h0, "browser proof must run from pinned H0");
const pathHashes = files.map((path) => {
  const actual = readFileSync(resolve(root, path));
  const expected = gitBlob(blobCommit, path);
  assert.equal(actual.toString("utf8").replace(/\r\n/g, "\n"), expected.toString("utf8").replace(/\r\n/g, "\n"), path + " does not match the expected source state " + blobCommit);
  return { path, workingSha256: digest(actual), gitBlobSha256: digest(gitBlob(blobCommit, path)), blobCommit };
});
const changedSourcePaths = git(["diff", "--name-only", h0, "--", ...files]).split(/\r?\n/).filter(Boolean);
assert.deepEqual(red ? changedSourcePaths.sort() : changedSourcePaths, red ? files.slice().sort() : [], "unexpected source-file diff for proof mode");

const specs = [
  { name: "desktop-1280x800", file: "desktop-1280x800-" + (red ? "red" : "green") + "-r8.scenario.json", width: 1280, height: 800 },
  { name: "tablet-834x1112", file: "tablet-834x1112-" + (red ? "red" : "green") + "-r8.scenario.json", width: 834, height: 1112 },
];
const runResults = [];
for (const spec of specs) {
  const runDir = resolve(packageRoot, "h1", red ? "runs-red-r8" : "runs-r8", spec.name);
  mkdirSync(dirname(runDir), { recursive: true });
  const scenario = resolve(packageRoot, "h1/scenarios", spec.file);
  const runner = resolve(root, "scripts/run-fast-cdp.ps1");
  const args = [
    "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", runner,
    "-Scenario", scenario,
    "-Output", runDir,
    "-Workspace", root,
    "-PreviewPort", "8101",
    "-CdpPort", "9337",
    "-RunId", "n08-r8-" + (red ? "red" : "green") + "-" + (spec.width === 1280 ? "desktop" : "tablet"),
    "-AllowLocalExecution",
  ];
  const proc = spawnSync("pwsh.exe", args, { cwd: root, encoding: "utf8", windowsHide: true, timeout: 240000, maxBuffer: 16 * 1024 * 1024 });
  const runLog = {
    viewport: spec.name,
    command: ["pwsh.exe", ...args],
    status: proc.status,
    signal: proc.signal,
    stdout: proc.stdout ?? "",
    stderr: proc.stderr ?? "",
  };
  writeFileSync(join(runDir, "harness-process.json"), JSON.stringify(runLog, null, 2) + "\n", "utf8");
  if (proc.error) throw proc.error;
  assert.equal(proc.status, 0, "raw CDP runner failed for " + spec.name + ": " + (proc.stderr || proc.stdout));
  const browser = JSON.parse(readFileSync(join(runDir, "browser-results.json"), "utf8"));
  const launcher = JSON.parse(readFileSync(join(runDir, "launcher-results.json"), "utf8"));
  assert.equal(browser.verdict, "PASS", spec.name + " browser result");
  assert.equal(launcher.verdict, "PASS", spec.name + " launcher result");
  assert.deepEqual(browser.browserErrors, [], spec.name + " browser errors");
  assert.equal(browser.sourceCommitSha, h0);
  assert.equal(browser.plannedOperations, browser.completedOperations);
  assert.ok(browser.screenshots.length >= (red ? 2 : 3), spec.name + " expected screenshots");
  runResults.push({
    name: spec.name,
    viewport: { width: spec.width, height: spec.height },
    runDir: "h1/" + (red ? "runs-red-r8" : "runs-r8") + "/" + spec.name,
    runner: { verdict: browser.verdict, launcherVerdict: launcher.verdict, sourceCommitSha: browser.sourceCommitSha, sourceTreeClean: browser.sourceTreeClean, completedOperations: browser.completedOperations, elapsedMs: browser.elapsedMs, browserErrors: browser.browserErrors },
    screenshots: browser.screenshots.map((shot) => ({ file: shot.file, bytes: shot.bytes, sha256: shot.sha256 })),
    sourceHashes: browser.sourceHashes,
  });
}
const result = {
  schema: "xray.electrical.n08-containment-browser/v1",
  mode,
  result: red ? "EXPECTED RED: review baseline has no measured route link, segment lengths, supplied fill or typed clearances" : "PASS",
  startedAt: new Date().toISOString(),
  host: hostname(),
  node: process.version,
  source: { branch: git(["branch", "--show-current"]), headCommit: head, sourceBlobCommit: blobCommit, sourceFilesMatchPinnedBlobs: true, files: pathHashes },
  input: "Synthetic plan PDF, tray area, maximum fill, cable diameter and clearance entries only. No licensed standard values or customer data.",
  runs: runResults,
  browserErrors: [],
  screenshots: runResults.flatMap((run) => run.screenshots.map((shot) => ({ run: run.name, viewport: run.viewport, ...shot }))),
  limits: ["This proves a synthetic browser journey and arithmetic against supplied inputs only.", "It does not check support spacing, bend radius, installed obstructions, code or standards, safe design, or qualified review."],
};
mkdirSync(dirname(outputPath), { recursive: true });
writeFileSync(outputPath, JSON.stringify(result, null, 2) + "\n", "utf8");
console.log(JSON.stringify({ result: result.result, sourceBlobCommit: blobCommit, runs: runResults.map((run) => ({ name: run.name, screenshots: run.screenshots.length, operations: run.runner.completedOperations, browserErrors: run.runner.browserErrors.length })), output: outputPath }, null, 2));
