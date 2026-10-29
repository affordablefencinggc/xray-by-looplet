import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";

const root = resolve(process.cwd());
const packageRoot = resolve(root, "proof/growth/2026-10-30-electrical-n08-containment-reproof");
const current = "5be54206920077775001420885303a06a025c9ab";
const redMutationPath = "src/studio/industries/quantity-surveying/QsMeasuredGeometryScope.tsx";
const redMutationMarker = "<ElectricalContainmentPlanContext.Provider value={planRoutes}>";
const redMutationReplacement = "<ElectricalContainmentPlanContext.Provider value={{ ...planRoutes, routes: [] }}>";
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
const mode = red ? "red" : "green";
const blobCommit = current;
const git = (args) => execFileSync("git", args, { cwd: root, encoding: "utf8", timeout: 30000 }).trim();
const gitBlob = (commit, path) => execFileSync("git", ["show", `${commit}:${path}`], { cwd: root, maxBuffer: 32 * 1024 * 1024 });
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
const normalize = (bytes) => bytes.toString("utf8").replace(/\r\n/g, "\n");
const head = git(["rev-parse", "HEAD"]);
assert.equal(head, current, "proof must run from latest integration code commit");

const checkPaths = red ? [redMutationPath] : files;
const pathHashes = checkPaths.map((path) => {
  const actual = readFileSync(resolve(root, path));
  const expected = gitBlob(blobCommit, path);
  if (red && path === redMutationPath) {
    const source = normalize(expected);
    assert.equal((source.match(/ElectricalContainmentPlanContext\.Provider value=\{planRoutes\}/g) ?? []).length, 1);
    const mutated = source.replace(redMutationMarker, redMutationReplacement);
    assert.equal(normalize(actual), mutated, `${path} does not match the scoped expected-red mutation`);
    return { path, workingSha256: digest(actual), currentIntegrationBlobSha256: digest(expected), redMutationSha256: digest(actual), blobCommit };
  }
  assert.equal(normalize(actual), normalize(expected), `${path} does not match ${blobCommit}`);
  return { path, workingSha256: digest(actual), gitBlobSha256: digest(expected), blobCommit };
});
const changed = git(["diff", "--name-only", current, "--", ...files]).split(/\r?\n/).filter(Boolean).sort();
assert.deepEqual(changed, red ? [redMutationPath] : [], "unexpected electrical source delta for proof mode");

const specs = [
  { name: "desktop-1280x800", file: `desktop-1280x800-${mode}-r5.scenario.json`, width: 1280, height: 800, mva: red ? 4 : 5 },
  { name: "tablet-834x1112", file: `tablet-834x1112-${mode}-r5.scenario.json`, width: 834, height: 1112, mva: red ? 2 : 3 },
];
const runs = [];
for (const spec of specs) {
  const runDir = resolve(packageRoot, "h1", red ? "runs-red-r5" : "runs-green-r5", spec.name);
  mkdirSync(dirname(runDir), { recursive: true });
  const scenario = resolve(packageRoot, "h1/scenarios", spec.file);
  const runner = resolve(root, "scripts/run-fast-cdp.ps1");
  const args = [
    "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", runner,
    "-Scenario", scenario,
    "-Output", runDir,
    "-Workspace", root,
    "-PreviewPort", "8129",
    "-CdpPort", "9340",
    "-RunId", `n08-reproof-r5-${mode}-${spec.width}`,
    "-AllowLocalExecution",
  ];
  const proc = spawnSync("pwsh.exe", args, { cwd: root, encoding: "utf8", windowsHide: true, timeout: 240000, maxBuffer: 16 * 1024 * 1024 });
  const runLog = { viewport: spec.name, command: ["pwsh.exe", ...args], status: proc.status, signal: proc.signal, stdout: proc.stdout ?? "", stderr: proc.stderr ?? "" };
  writeFileSync(join(runDir, "harness-process.json"), JSON.stringify(runLog, null, 2) + "\n", "utf8");
  if (proc.error) throw proc.error;
  assert.equal(proc.status, 0, `Fast CDP runner failed for ${spec.name}: ${proc.stderr || proc.stdout}`);
  const browser = JSON.parse(readFileSync(join(runDir, "browser-results.json"), "utf8"));
  const launcher = JSON.parse(readFileSync(join(runDir, "launcher-results.json"), "utf8"));
  assert.equal(browser.verdict, "PASS", `${spec.name} browser result`);
  assert.equal(launcher.verdict, "PASS", `${spec.name} runner result`);
  assert.deepEqual(browser.browserErrors, [], `${spec.name} browser errors`);
  assert.equal(browser.sourceCommitSha, current);
  assert.equal(browser.plannedOperations, browser.completedOperations);
  assert.equal(browser.screenshots.length, spec.mva);
  const mvaMetrics = browser.receipts
    .filter((receipt) => receipt.opcode === "eval" && receipt.value && typeof receipt.value === "object" && receipt.value.device)
    .map((receipt) => receipt.value);
  if (spec.width === 1280) {
    assert.ok(browser.screenshots.some((s) => s.file === "04-mva-phone-390x844.png"));
    assert.ok(browser.screenshots.some((s) => s.file === "05-mva-tablet-820x1180.png"));
    assert.deepEqual(mvaMetrics.map((view) => [view.device, view.viewportWidth, view.workspaceAccess]), [["phone", 390, "read-only"], ["tablet", 820, "read-only"]]);
  }
  runs.push({
    name: spec.name,
    viewport: { width: spec.width, height: spec.height },
    runDir: `h1/${red ? "runs-red-r5" : "runs-green-r5"}/${spec.name}`,
    runner: { verdict: browser.verdict, launcherVerdict: launcher.verdict, sourceCommitSha: browser.sourceCommitSha, sourceTreeClean: browser.sourceTreeClean, plannedOperations: browser.plannedOperations, completedOperations: browser.completedOperations, elapsedMs: browser.elapsedMs, browserErrors: browser.browserErrors },
    mva: mvaMetrics,
    screenshots: browser.screenshots.map((shot) => ({ file: shot.file, bytes: shot.bytes, sha256: shot.sha256 })),
    sourceHashes: browser.sourceHashes,
  });
}

const result = {
  schema: "xray.electrical.n08-containment-browser/v2",
  mode,
  result: red ? "EXPECTED RED: the current integration route provider is scoped to an empty route list" : "PASS",
  startedAt: new Date().toISOString(),
  host: hostname(),
  node: process.version,
  source: { branch: git(["branch", "--show-current"]), headCommit: head, sourceBlobCommit: blobCommit, sourceFilesMatchPinnedBlobs: !red, redMutation: red ? "The measured-plan-route context receives routes: [] in one source file; all other current integration blobs remain unchanged." : null, files: pathHashes },
  input: "Synthetic calibrated plan PDF, route points, cable diameter, usable tray area, fill maximum, and clearance values only.",
  runs,
  browserErrors: [],
  screenshots: runs.flatMap((run) => run.screenshots.map((shot) => ({ run: run.name, viewport: run.viewport, ...shot }))),
  limits: ["This proves a synthetic browser journey and arithmetic against supplied inputs only.", "It does not check installed obstructions, supports, bend radius, licensed standards, safe design, or qualified review."],
};
const output = resolve(packageRoot, `h1/browser/N-08-${mode}-r5.json`);
mkdirSync(dirname(output), { recursive: true });
writeFileSync(output, JSON.stringify(result, null, 2) + "\n", "utf8");
console.log(JSON.stringify({ result: result.result, sourceBlobCommit: blobCommit, runs: runs.map((run) => ({ name: run.name, screenshots: run.screenshots.length, operations: run.runner.completedOperations, browserErrors: run.runner.browserErrors.length })), output }, null, 2));
