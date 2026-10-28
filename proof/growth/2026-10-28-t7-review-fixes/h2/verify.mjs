import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = dirname(fileURLToPath(import.meta.url));
const proofDir = resolve(scriptDir, "..");
const repoRoot = resolve(proofDir, "../../..");
const pin = "7c4fd672b4738d453bdad229c18bac98f826bdd5";
const pkg = "proof/growth/2026-10-28-t7-review-fixes/";
const indexPath = resolve(scriptDir, "delivery-evidence-index.json");
const specs = [
  { file: "browser/r07-plan-view.json", dir: "", expectation: "green", screenshots: 6, exports: 4, failed: [0, 0] },
  { file: "browser/r07-plan-view-red-final-plan-validator.json", dir: "", expectation: "expected-red", screenshots: 4, exports: 2, failed: [4, 4] },
  { file: "browser/r07-high-dpi-building-viewer.json", dir: "", expectation: "green", screenshots: 8, exports: 2, failed: [0, 0] },
  { file: "browser/r07-high-dpi-red-missing-pixel-scale.json", dir: "", expectation: "expected-red", screenshots: 8, exports: 2, failed: [1, 1] },
  { file: "browser/r08-cross-project-cross-project-green-final.json", dir: "r08-cross-project/", expectation: "green", screenshots: 20, exports: 2, failed: [0, 0] },
  { file: "browser/r08-cross-project-red-current-view-baseline-red-complete.json", dir: "r08-cross-project/", expectation: "expected-red", screenshots: 20, exports: 2, failed: [2, 2] }
];
const codePaths = [
  "src/studio/SourceBuildingViewer.scope.test.ts",
  "src/studio/SourceBuildingViewer.tsx",
  "src/studio/backupRestorePreflight.test.ts",
  "src/studio/backupRestorePreflight.ts",
  "src/studio/modelViewSnapshot.test.ts",
  "src/studio/modelViewSnapshot.ts",
  "src/studio/recordedViewPng.ts",
  "src/studio/traceRecord.test.ts",
  "src/studio/workspaceRestore.test.ts",
  "src/studio/workspaceRestorePlan.ts"
];
const tests = [
  { path: pkg + "h0/t7-focused-green-final.log", label: "focused-green-83" },
  { path: pkg + "h0/model-view-camera-guard-green.log", label: "camera-guard-green-20" },
  { path: pkg + "h0/green-review-regressions.log", label: "restore-preservation-green-65" },
  { path: pkg + "h0/red-review-regressions.log", label: "restore-preservation-expected-red" },
  { path: pkg + "h0/model-view-camera-guard-red-final.log", label: "projection-matrix-expected-red" },
  { path: pkg + "h0/sourcebuilding-dpr-guard-red-final.log", label: "pixel-ratio-expected-red" }
];
const suites = [
  { row: "X-07", path: "proof/growth/2026-10-22-x07-layout-proposal-review/tests/layout-ai-suite.log", passed: 26 },
  { row: "U-05", path: "proof/growth/2026-10-22-u05-focus-contrast-labels/tests/focus-contrast-suite.log", passed: 4 },
  { row: "U-06", path: "proof/growth/2026-10-22-u06-touch-no-clipping/tests/touch-targets-suite.log", passed: 3 },
  { row: "Z-09", path: "proof/growth/2026-10-22-z09-resource-limits/tests/z09-storage-suites.log", passed: 84 },
  { row: "Z-12", path: "proof/growth/2026-10-22-z12-proof-expiry/tests/proof-expiry-suite.log", passed: 9 },
  { row: "C-12", path: "proof/growth/2026-10-22-c12-free-dimensions/tests/free-dimensions-suite.log", passed: 4 },
  { row: "T-05", path: "proof/growth/2026-10-22-t05-roof-basis/tests/roof-basis-suite.log", passed: 7 }
];
function fail(message) { throw new Error(message); }
function read(path) {
  const abs = resolve(repoRoot, path);
  if (!existsSync(abs)) fail("Missing evidence: " + path);
  return readFileSync(abs);
}
function hash(bytes) { return createHash("sha256").update(bytes).digest("hex"); }
function record(path, kind) {
  const bytes = read(path);
  return { path, kind, bytes: bytes.length, sha256: hash(bytes) };
}
function failedSteps(run) {
  return run.walks.reduce((sum, walk) => sum + walk.steps.filter((step) => !step.pass).length, 0);
}
const indexed = new Map();
function add(path, kind) {
  const item = record(path, kind);
  const prev = indexed.get(path);
  if (prev && prev.sha256 !== item.sha256) fail("Conflicting hash for " + path);
  indexed.set(path, item);
  return item;
}
const codeFiles = codePaths.map((path) => ({
  path,
  sha256: hash(execFileSync("git", ["show", pin + ":" + path], { cwd: repoRoot }))
}));
const browserRuns = [];

for (const spec of specs) {
  const resultPath = pkg + spec.file;
  const data = JSON.parse(read(resultPath).toString("utf8"));
  if (data.source.commit !== pin) fail("Wrong source pin in " + spec.file);
  if (data.expectation !== spec.expectation) fail("Wrong expectation in " + spec.file);
  if (data.result !== (spec.expectation === "green" ? "PASS" : "FAIL")) fail("Wrong result in " + spec.file);
  if (data.runs.length !== 2) fail("Expected two viewports in " + spec.file);
  assert.deepEqual(data.runs.map((run) => run.name), ["desktop-1280x800", "tablet-834x1112"]);
  assert.deepEqual(data.runs.map(failedSteps), spec.failed);
  if (data.screenshots.length !== spec.screenshots || data.exports.length !== spec.exports) fail("Artifact count mismatch in " + spec.file);
  const result = add(resultPath, "browser-result");
  const captures = [];
  for (const shot of data.screenshots) {
    const path = pkg + spec.dir + shot.file;
    const item = add(path, "capture");
    if (item.sha256 !== shot.sha256 || item.bytes !== shot.bytes) fail("Capture hash mismatch: " + path);
    captures.push(path);
  }
  const exports = [];
  for (const output of data.exports) {
    const path = pkg + spec.dir + output.path;
    const item = add(path, "export");
    if (item.sha256 !== output.sha256) fail("Export hash mismatch: " + path);
    if (spec.expectation === "expected-red" && !output.path.toLowerCase().includes("red")) fail("Red result points to a non-red export: " + path);
    exports.push(path);
  }
  browserRuns.push({
    resultPath,
    resultSha256: result.sha256,
    expectation: data.expectation,
    result: data.result,
    sourceCommit: data.source.commit,
    viewports: data.runs.map((run) => ({
      name: run.name,
      width: run.viewport.width,
      height: run.viewport.height,
      steps: run.walks.reduce((sum, walk) => sum + walk.steps.length, 0),
      failedSteps: failedSteps(run)
    })),
    screenshots: captures,
    exports
  });
}
const testResults = tests.map((item) => {
  const log = read(item.path).toString("utf8");
  for (const char of log) if (char.charCodeAt(0) > 127) fail("Non-ASCII test log: " + item.path);
  return { label: item.label, ...add(item.path, "unit-log") };
});
const suiteResults = suites.map((item) => ({ ...item, ...add(item.path, "corrected-suite-log") }));
const suiteTotal = suiteResults.reduce((sum, item) => sum + item.passed, 0);
if (suiteTotal !== 137) fail("Corrected suite total is not 137");
const readme = read(pkg + "README.md").toString("utf8");
for (const char of readme) if (char.charCodeAt(0) > 127) fail("README must be ASCII");
const script = readFileSync(fileURLToPath(import.meta.url), "utf8");
for (const char of script) if (char.charCodeAt(0) > 127) fail("Verifier must be ASCII");
const index = {
  schema: "xray-t7-review-fixes-evidence/v1",
  codePin: pin,
  codeFiles,
  browserRuns,
  unitLogs: testResults,
  correctedSuites: suiteResults,
  correctedSuiteTotal: suiteTotal,
  evidenceFileCount: indexed.size,
  evidenceFiles: [...indexed.values()].sort((a, b) => a.path.localeCompare(b.path)),
  disclosure: {
    priorCommit: "7ac80865",
    chiefOwnedPath: "proof/growth/2026-10-22-az-pricing-rows/rows.mjs",
    addedSourceListEntries: {
      R08: [
        "src/studio/SourceModelViewer.tsx",
        "src/studio/BackupRestoreReview.tsx",
        "src/studio/ProjectBackups.tsx",
        "src/studio/backupRestorePreflight.ts",
        "src/studio/backupRestorePreflight.test.ts",
        "src/studio/persistence/portableArchive.ts",
        "src/studio/persistence/portableArchive.test.ts",
        "src/studio/persistence/projectArchive.ts",
        "src/studio/persistence/projectArchive.test.ts",
        "src/studio/projectBackup.test.ts",
        "src/studio/projectBackup.ts",
        "src/studio/projectBackupStorage.ts",
        "src/studio/workspaceRestore.test.ts",
        "src/studio/workspaceRestorePlan.ts"
      ],
      R07: ["src/studio/SourceModelViewer.tsx", "src/studio/recordedViewPng.ts"]
    },
    otherEdits: [
      "Changed the viewpoint-record suite note on both rows from modelViewSnapshot.test.ts, renderTool.test.ts and the adversarial stores suite to recorded view, render tool, adversarial stores, backup validation, portable archive and workspace restore suites.",
      "Replaced two R-08 limits with three entries covering record contents, v2/v3 backup behavior and tested browser limits; replaced the unreadable-record and automatic-plan-trace wording.",
      "Added an R-07 limit for the synthetic plan-trace PNG note, its source/camera/selection/options match, tested viewports and lack of a pixel-equality claim."
    ],
    pathCount: 16,
    uniquePathCount: 15
  }
};
if (process.argv.includes("--write-index")) writeFileSync(indexPath, JSON.stringify(index, null, 2) + "\n", "utf8");
if (!existsSync(indexPath)) fail("Missing evidence index; run with --write-index first");
assert.deepEqual(JSON.parse(readFileSync(indexPath, "utf8")), index, "Evidence index is stale");
console.log("PASS source pin " + pin);
console.log("PASS browser runs " + browserRuns.length + ", captures " + browserRuns.reduce((sum, run) => sum + run.screenshots.length, 0) + ", exports " + browserRuns.reduce((sum, run) => sum + run.exports.length, 0));
console.log("PASS unit logs " + testResults.length + ", corrected suite logs " + suiteResults.length + " (" + suiteTotal + " passed)");
console.log("PASS indexed evidence files " + indexed.size);
