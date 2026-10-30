import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const h2Dir = dirname(fileURLToPath(import.meta.url));
const proofDir = resolve(h2Dir, "..");
const h1Dir = join(proofDir, "h1");
const repoRoot = resolve(h2Dir, "../../../../");
const sourcePin = "b614b730c6094de2b12fa9868b89c87b63eecc19";
const readJson = (path) => JSON.parse(readFileSync(path, "utf8"));
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const normalized = (path) => path.split(sep).join("/");

const red = readJson(join(h1Dir, "red-harness.json"));
const greenWording = readJson(join(h1Dir, "green-harness.json"));
const greenSchedule = readJson(join(h1Dir, "browser", "green.json"));
const initialMva = readJson(join(h1Dir, "mva-loading-attempt.json"));
const redFirst = readJson(join(proofDir, "h0", "red-first-results.json"));
const captures = [
  ...red.screenshots,
  ...greenWording.screenshots,
  ...greenSchedule.screenshots,
  ...initialMva.screenshots,
];
const capturePaths = captures.map((capture) => capture.file);
assert.equal(new Set(capturePaths).size, captures.length, "capture manifests must not duplicate paths");

const captureReview = readFileSync(join(h2Dir, "capture-review.md"), "utf8");
const reviewPaths = new Set(captureReview.split(/\r?\n/)
  .filter((line) => line.startsWith("| h1/"))
  .map((line) => line.split("|")[1].trim()));
const indexedPaths = new Set();
for (const capture of captures) {
  const displayPath = normalized(join("h1", capture.file));
  const absolutePath = resolve(h1Dir, capture.file);
  const relPath = relative(h1Dir, absolutePath);
  assert.ok(!relPath.startsWith("..") && !resolve(absolutePath).startsWith("\\\\"), `capture must stay inside H1: ${displayPath}`);
  assert.ok(statSync(absolutePath).isFile(), `capture is present: ${displayPath}`);
  const bytes = readFileSync(absolutePath);
  assert.equal(bytes.toString("hex", 0, 8), "89504e470d0a1a0a", `capture is PNG: ${displayPath}`);
  assert.equal(bytes.readUInt32BE(16), capture.width, `capture width matches: ${displayPath}`);
  assert.equal(bytes.readUInt32BE(20), capture.height, `capture height matches: ${displayPath}`);
  assert.equal(bytes.length, capture.bytes, `capture byte count matches: ${displayPath}`);
  assert.equal(sha256(bytes), capture.sha256, `capture hash matches: ${displayPath}`);
  assert.ok(reviewPaths.has(displayPath), `capture has a visual review entry: ${displayPath}`);
  indexedPaths.add(displayPath);
}
assert.equal(reviewPaths.size, captures.length, "visual review must contain one row per manifest capture");

const pngFiles = [];
function walk(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) walk(path);
    else if (entry.isFile() && entry.name.toLowerCase().endsWith(".png")) pngFiles.push(normalized(relative(h1Dir, path)));
  }
}
walk(h1Dir);
const expectedPngFiles = new Set(capturePaths);
assert.deepEqual(pngFiles.sort(), [...expectedPngFiles].sort(), "every saved H1 PNG must be manifested and visually reviewed");

assert.equal(red.result, "EXPECTED RED: baseline has no arrangement guidance");
assert.equal(red.browserErrors.length, 0);
assert.equal(greenWording.result, "PASS");
assert.equal(greenWording.browserErrors.length, 0);
assert.equal(greenSchedule.result, "PASS");
assert.equal(greenSchedule.browserErrors.length, 0);
assert.equal(greenSchedule.source.testedCodeCommit, sourcePin);
assert.deepEqual(greenSchedule.runs.map((run) => run.name), ["desktop-1280x800", "tablet-834x1112"]);
assert.deepEqual(greenSchedule.runs.map((run) => run.checks.length), [8, 8]);
assert.deepEqual(greenSchedule.runs.map((run) => run.screenshots.length), [6, 4]);
assert.equal(redFirst.unitExitCode, 1, "the scoped removal must fail the phase-guidance unit assertion");
assert.equal(redFirst.browserExitCode, 0, "expected-red browser assertions must pass");
assert.equal(redFirst.sourceRestored, true);
assert.equal(redFirst.originalSha256, redFirst.restoredSha256);
assert.equal(sha256(readFileSync(join(repoRoot, redFirst.sourcePath))), redFirst.originalSha256);
assert.equal(redFirst.testedCodeCommit, sourcePin);
assert.equal(greenSchedule.mvaAudit.length, 2);
assert.ok(greenSchedule.mvaAudit.every((entry) => entry.readOnlyLease && entry.status.includes("takeover was not attempted")));
assert.ok(greenSchedule.mvaAudit.every((entry) => !entry.textExcerpt.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i)));

const sourceFiles = [
  "src/studio/industries/electrical/boardSchedule.ts",
  "src/studio/industries/electrical/circuitBoardJoin.ts",
  "src/studio/industries/electrical/loadScheduleImport.ts",
  "src/studio/industries/electrical/ElectricalDraftResult.tsx",
  "src/studio/industries/electrical/LoadScheduleImportBox.tsx",
  "src/studio/industries/electrical/csvTable.ts",
  "src/studio/industries/industryDrafts.css",
  "src/studio/industries/electrical/ElectricalDraftPanel.tsx",
];
const unchangedFromPin = spawnSync("git", ["diff", "--quiet", sourcePin, "HEAD", "--", ...sourceFiles], { cwd: repoRoot });
assert.equal(unchangedFromPin.status, 0, "the N-07 source files must still match the tested integration pin");

const h2 = join(proofDir, "h2");
const sourceLog = readFileSync(join(h2, "source-tests.log"), "utf8");
assert.match(sourceLog, /tests 103/);
assert.match(sourceLog, /pass 103/);
assert.match(sourceLog, /fail 0/);
const planningLog = readFileSync(join(h2, "planning-tests.log"), "utf8");
assert.match(planningLog, /tests 70/);
assert.match(planningLog, /pass 70/);
assert.match(planningLog, /fail 0/);
const tscLog = readFileSync(join(h2, "tsc.log"), "utf8");
assert.match(tscLog, /Command: npx tsc --noEmit/);
assert.match(tscLog, /Exit code: 0/);
assert.match(tscLog, /Output: none/);
const buildCap = readJson(join(h2, "build-cpu-cap.json"));
assert.equal(buildCap.command, "npm run build");
assert.equal(buildCap.hardCapPercent, 20);
assert.equal(buildCap.cpuRateHundredthsOfPercent, 2000);
assert.equal(buildCap.capReadBackBeforeResume, true);
assert.equal(buildCap.activeJobProcessesAfterExit, 0);
assert.equal(buildCap.exitCode, 0);
assert.match(readFileSync(join(h2, "build.stdout.log"), "utf8"), /DATABASE_URL not set/);
assert.match(readFileSync(join(h2, "build.stdout.log"), "utf8"), /built in/i);
const expiryLog = readFileSync(join(h2, "proof-expiry.log"), "utf8");
assert.match(expiryLog, /18 verified rows: 18 current, 0 expired, 0 unpinned/);
const registerExpiryLog = readFileSync(join(h2, "proof-expiry-register.log"), "utf8");
assert.match(registerExpiryLog, /51 ticked rows outside the pricing-rows package: 51 current, 0 expired/);
const chiefOwnedStatus = spawnSync("git", ["diff", "--quiet", "HEAD", "--", "PROFESSIONAL-A-Z-CHECKLIST.md", "proof/master-plan.json"], { cwd: repoRoot });
assert.equal(chiefOwnedStatus.status, 0, "proof expiry must not edit the register or generated master-plan output");

const handMath = {
  connectedKw: [9, 3, 6, 1].reduce((sum, value) => sum + value, 0),
  phaseKw: [9 + 6 / 3, 3 + 6 / 3, 1 + 6 / 3],
  imbalancePercent: Number((((11 - 3) / 11) * 100).toFixed(1)),
  waySpareCount: 6 - 4,
};
assert.deepEqual(handMath, { connectedKw: 19, phaseKw: [11, 5, 3], imbalancePercent: 72.7, waySpareCount: 2 });

const result = {
  result: "PASS",
  testedCodeCommit: sourcePin,
  expectedRedUnit: "fail as designed; 9/10 tests pass after scoped message removal",
  expectedRedBrowser: "PASS",
  greenPhaseGuidanceBrowser: "PASS; desktop and tablet",
  greenPanelScheduleBrowser: "PASS; desktop and tablet; zero browser errors",
  multiViewAudit: "phone and MVA tablet captured beside desktop; existing read-only lease blocked the feature view; takeover not attempted",
  captures: captures.length,
  pngFilesOnDisk: pngFiles.length,
  captureReviewRows: reviewPaths.size,
  sourceTests: "103 passed",
  planningTests: "70 passed",
  typecheck: "npx tsc --noEmit exit 0",
  build: "npm run build exit 0 under a verified 20 percent Windows Job Object hard cap",
  expiry: "18 verified rows current; 51 ticked register rows current; no row expired; register and generated master-plan unchanged",
  handMath,
};
console.log(JSON.stringify(result, null, 2));
