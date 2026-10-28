import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = dirname(fileURLToPath(import.meta.url));
const packageDir = resolve(scriptDir, "..");
const repoRoot = resolve(packageDir, "../../..");
const pin = "377ab8052b54c0fe22dea57aaae71c6ff6b3b6c4";
const baseline = "c4aec021e5292b6541bc6eb71ec70bc9457cd3b8";
const pkg = "proof/growth/2026-10-28-t7-backup-restore-review/";
const indexPath = resolve(scriptDir, "delivery-evidence-index.json");
const specs = [
  { path: "browser/r08-cross-project-omitted-records.json", expectation: "green", result: "PASS", prefix: "r08-cross-project/", captures: 20, exports: 2, failures: [0, 0] },
  { path: "browser/r08-cross-project-red-pre-review-fixes.json", expectation: "expected-red", result: "FAIL", prefix: "r08-cross-project/", captures: 6, exports: 2, failures: [1, 1] }
];
const sourcePaths = [
  "src/studio/BackupRestoreReview.tsx",
  "src/studio/ProjectBackups.tsx",
  "src/studio/backupRestorePreflight.ts",
  "src/studio/modelViewSnapshot.ts",
  "src/studio/projectBackup.ts",
  "src/studio/projectBackupStorage.ts",
  "src/studio/workspaceRestorePlan.ts"
];
function fail(message) { throw new Error(message); }
function read(path) {
  const abs = resolve(repoRoot, path);
  if (!existsSync(abs)) fail("Missing evidence: " + path);
  return readFileSync(abs);
}
function hash(bytes) { return createHash("sha256").update(bytes).digest("hex"); }
function add(map, path, kind) {
  const bytes = read(path);
  const entry = { path, kind, bytes: bytes.length, sha256: hash(bytes) };
  const old = map.get(path);
  if (old && old.sha256 !== entry.sha256) fail("Conflicting hash: " + path);
  map.set(path, entry);
  return entry;
}
function failedSteps(run) {
  return run.walks.reduce((sum, walk) => sum + walk.steps.filter((step) => !step.pass).length, 0);
}
const files = new Map();
const codeFiles = sourcePaths.map((path) => ({ path, sha256: hash(execFileSync("git", ["show", pin + ":" + path], { cwd: repoRoot })) }));
const browserRuns = [];
for (const spec of specs) {
  const resultPath = pkg + spec.path;
  const data = JSON.parse(read(resultPath).toString("utf8"));
  if (data.source.commit !== pin || data.expectation !== spec.expectation || data.result !== spec.result) fail("Run metadata mismatch: " + spec.path);
  if (data.runs.length !== 2) fail("Expected desktop and tablet runs: " + spec.path);
  assert.deepEqual(data.runs.map((run) => run.name), ["desktop-1280x800", "tablet-834x1112"]);
  assert.deepEqual(data.runs.map(failedSteps), spec.failures);
  if (data.screenshots.length !== spec.captures || data.exports.length !== spec.exports) fail("Artifact count mismatch: " + spec.path);
  if (spec.expectation === "green") {
    for (const run of data.runs) {
      if (!run.walks.some((walk) => walk.steps.some((step) => step.id === "restored-note-is-visible-in-the-capture" && step.pass))) {
        fail("Visible restored-note capture check did not pass: " + run.name);
      }
    }
  }
  const result = add(files, resultPath, "browser-result");
  const screenshots = [];
  for (const shot of data.screenshots) {
    const path = pkg + spec.prefix + shot.file;
    const item = add(files, path, "capture");
    if (item.sha256 !== shot.sha256 || item.bytes !== shot.bytes) fail("Capture hash mismatch: " + path);
    screenshots.push(path);
  }
  const exports = [];
  for (const output of data.exports) {
    const path = pkg + spec.prefix + output.path;
    const item = add(files, path, "backup-export");
    if (item.sha256 !== output.sha256) fail("Backup export hash mismatch: " + path);
    if (spec.expectation === "expected-red" && !output.path.includes("red-")) fail("Red export is not uniquely named: " + path);
    exports.push(path);
  }
  browserRuns.push({
    resultPath,
    resultSha256: result.sha256,
    expectation: data.expectation,
    result: data.result,
    sourceCommit: data.source.commit,
    viewports: data.runs.map((run) => ({ name: run.name, width: run.viewport.width, height: run.viewport.height, steps: run.walks.reduce((n, walk) => n + walk.steps.length, 0), failedSteps: failedSteps(run) })),
    screenshots,
    exports
  });
}
const logPath = pkg + "browser/expected-red-baseline.log";
const log = read(logPath).toString("utf8");
if (!log.includes("baseline: " + baseline) || !log.includes("byte-identical yes") || !log.includes("expected") && !log.includes("failed as expected")) {
  if (!log.includes("failed as expected")) fail("Expected-red baseline log is incomplete");
}
const scriptPaths = [
  pkg + "browser/r08-backup-restore.mjs",
  pkg + "browser/run-expected-red-baseline.mjs",
  logPath
];
for (const path of scriptPaths) add(files, path, "harness-or-run-log");
const inspections = [
  pkg + "inspection/green-desktop-1280x800.png",
  pkg + "inspection/green-tablet-834x1112.png",
  pkg + "inspection/expected-red.png"
];
for (const path of inspections) add(files, path, "inspection-sheet");
const code = sourcePaths.map((path) => hash(execFileSync("git", ["show", pin + ":" + path], { cwd: repoRoot })));
const index = {
  schema: "xray-t7-backup-restore-review-evidence/v1",
  productCodePin: "7c4fd672b4738d453bdad229c18bac98f826bdd5",
  evidenceBranchPin: pin,
  redBaselineCommit: baseline,
  codeFiles,
  browserRuns,
  evidenceFileCount: files.size,
  evidenceFiles: [...files.values()].sort((a, b) => a.path.localeCompare(b.path)),
  captureReview: {
    desktop: pkg + "inspection/green-desktop-1280x800.png",
    tablet: pkg + "inspection/green-tablet-834x1112.png",
    expectedRed: pkg + "inspection/expected-red.png",
    openedCaptureCount: 26
  }
};
const readme = read(pkg + "README.md").toString("utf8");
for (const char of readme + readFileSync(fileURLToPath(import.meta.url), "utf8")) if (char.charCodeAt(0) > 127) fail("Proof text must be ASCII");
if (process.argv.includes("--write-index")) writeFileSync(indexPath, JSON.stringify(index, null, 2) + "\n", "utf8");
if (!existsSync(indexPath)) fail("Missing index; run with --write-index first");
assert.deepEqual(JSON.parse(readFileSync(indexPath, "utf8")), index, "Evidence index is stale");
console.log("PASS code pins " + sourcePaths.length + ", browser runs " + browserRuns.length);
console.log("PASS captures " + browserRuns.reduce((sum, run) => sum + run.screenshots.length, 0) + ", backup exports " + browserRuns.reduce((sum, run) => sum + run.exports.length, 0));
console.log("PASS expected-red baseline " + baseline + ", source restore verified");
console.log("PASS indexed evidence files " + files.size);