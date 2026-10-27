import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../../../../");
const packageRoot = resolve(root, "proof/growth/2026-10-27-electrical-controls-io");
const h0 = execFileSync("git", ["rev-parse", "7e0ec834"], { cwd: root, encoding: "utf8" }).trim();
const baseline = execFileSync("git", ["rev-parse", h0 + "^"], { cwd: root, encoding: "utf8" }).trim();
const files = [
  "src/studio/industries/electrical/ElectricalDraftPanel.tsx",
  "src/studio/industries/electrical/ElectricalDraftResult.tsx",
  "src/studio/industries/electrical/electricalForm.ts",
  "src/studio/industries/electrical/electricalIssueText.ts",
];
const red = process.argv.includes("--expect-red");
const suffixIndex = process.argv.indexOf("--suffix");
const suffix = suffixIndex < 0 ? "r5" : process.argv[suffixIndex + 1];
assert.match(suffix ?? "", /^[a-z0-9-]+$/, "a lowercase run suffix is required");
const mode = red ? "expect-red" : "green";
const blobCommit = red ? baseline : h0;
const outputPath = resolve(packageRoot, "h1/browser/N-09-" + (red ? "red" : "green") + ".json");
const head = execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim();
assert.equal(head, h0, "N-09 browser proof must run from pinned H0");
const digest = bytes => import("node:crypto").then(({ createHash }) => createHash("sha256").update(bytes).digest("hex"));
const blob = (commit, path) => execFileSync("git", ["show", commit + ":" + path], { cwd: root, maxBuffer: 32 * 1024 * 1024 });
const filesWithHashes = [];
for (const path of files) {
  const actual = readFileSync(resolve(root, path));
  const expected = blob(blobCommit, path);
  assert.equal(actual.toString("utf8").replace(/\r\n/g, "\n"), expected.toString("utf8").replace(/\r\n/g, "\n"), `${path} does not match proof mode ${blobCommit}`);
  filesWithHashes.push({ path, workingSha256: await digest(actual), gitBlobSha256: await digest(expected), blobCommit });
}
const changed = execFileSync("git", ["diff", "--name-only", h0, "--", ...files], { cwd: root, encoding: "utf8" }).trim().split(/\r?\n/).filter(Boolean).sort();
assert.deepEqual(changed, (red ? files : []).slice().sort(), "unexpected source delta for browser proof mode");
const specs = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const runs = [];
for (const spec of specs) {
  const runName = `runs-${red ? "red" : "green"}-${suffix}`;
  const runDir = resolve(packageRoot, `h1/${runName}/${spec.name}`);
  mkdirSync(dirname(runDir), { recursive: true });
  assert.equal(existsSync(runDir), false, `Refusing to overwrite browser run ${runDir}`);
  const scenario = resolve(packageRoot, `h1/scenarios/${spec.name}-${red ? "red" : "green"}-${suffix}.scenario.json`);
  const args = [
    "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", resolve(root, "scripts/run-fast-cdp.ps1"),
    "-Scenario", scenario, "-Output", runDir, "-Workspace", root,
    "-PreviewPort", "8101", "-CdpPort", "9337", "-RunId", `n09-${red ? "red" : "green"}-${suffix}-${spec.width}`,
    "-AllowLocalExecution",
  ];
  const proc = spawnSync("pwsh.exe", args, { cwd: root, encoding: "utf8", windowsHide: true, timeout: 240000, maxBuffer: 16 * 1024 * 1024 });
  writeFileSync(join(runDir, "harness-process.json"), JSON.stringify({ viewport: spec.name, command: ["pwsh.exe", ...args], status: proc.status, signal: proc.signal, stdout: proc.stdout ?? "", stderr: proc.stderr ?? "" }, null, 2) + "\n", "utf8");
  if (proc.error) throw proc.error;
  assert.equal(proc.status, 0, `Raw CDP runner failed for ${spec.name}: ${proc.stderr || proc.stdout}`);
  const browser = JSON.parse(readFileSync(join(runDir, "browser-results.json"), "utf8"));
  const launcher = JSON.parse(readFileSync(join(runDir, "launcher-results.json"), "utf8"));
  assert.equal(browser.verdict, "PASS", `${spec.name} browser result`);
  assert.equal(launcher.verdict, "PASS", `${spec.name} launcher result`);
  assert.deepEqual(browser.browserErrors, [], `${spec.name} browser errors`);
  assert.equal(browser.sourceCommitSha, h0);
  assert.equal(browser.plannedOperations, browser.completedOperations);
  assert.ok(browser.screenshots.length >= (red ? 1 : 3), `${spec.name} screenshot count`);
  runs.push({
    name: spec.name,
    viewport: { width: spec.width, height: spec.height },
    runDir: `h1/${runName}/${spec.name}`,
    runner: { verdict: browser.verdict, launcherVerdict: launcher.verdict, sourceCommitSha: browser.sourceCommitSha, sourceTreeClean: browser.sourceTreeClean, completedOperations: browser.completedOperations, elapsedMs: browser.elapsedMs, browserErrors: browser.browserErrors },
    screenshots: browser.screenshots.map(shot => ({ file: shot.file, bytes: shot.bytes, sha256: shot.sha256 })),
    sourceHashes: browser.sourceHashes,
  });
}
const result = {
  schema: "xray.electrical.n09-controls-io-browser/v1",
  mode,
  result: red ? "EXPECTED RED: parent source has no controls I/O schedule UI" : "PASS",
  startedAt: new Date().toISOString(),
  host: hostname(),
  node: process.version,
  source: { branch: execFileSync("git", ["branch", "--show-current"], { cwd: root, encoding: "utf8" }).trim(), headCommit: head, sourceBlobCommit: blobCommit, sourceFilesMatchPinnedBlobs: true, files: filesWithHashes },
  input: "Synthetic identifiers and synthetic CSV records only; no PLC project, customer data, licensed standards or hardware.",
  runs,
  browserErrors: [],
  screenshots: runs.flatMap(run => run.screenshots.map(shot => ({ run: run.name, viewport: run.viewport, ...shot }))),
  limits: ["This proves the browser workflow for supplied identifiers only.", "It does not open or validate a PLC project, confirm equipment or wiring, test control logic, apply a protocol or standard, or provide qualified review."],
};
assert.equal(existsSync(outputPath), false, "Refusing to overwrite an N-09 browser result");
mkdirSync(dirname(outputPath), { recursive: true });
writeFileSync(outputPath, JSON.stringify(result, null, 2) + "\n", "utf8");
console.log(JSON.stringify({ result: result.result, sourceBlobCommit: blobCommit, runs: runs.map(run => ({ name: run.name, screenshots: run.screenshots.length, operations: run.runner.completedOperations, browserErrors: run.runner.browserErrors.length })), output: outputPath }, null, 2));
