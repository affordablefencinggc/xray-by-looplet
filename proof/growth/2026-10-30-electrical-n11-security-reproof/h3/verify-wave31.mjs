import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";

const root = process.cwd();
const proofRoot = "proof/growth/2026-10-30-electrical-n11-security-reproof";
const pin = "2afdefae51ec4ae9968b7d6c44fdd903b9d08480";
const baseline = "f88ee8aa728dce5b73cf13d181076bf72a5744a8";
const branchExpected = "feature/electrical-n11-security-schedule";
const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
const read = path => readFileSync(resolve(root, proofRoot, path), "utf8");
const json = path => JSON.parse(read(path));
const hash = bytes => createHash("sha256").update(bytes).digest("hex");
const failCount = text => [...text.matchAll(/ℹ fail (\d+)/gu)].reduce((sum, match) => sum + Number(match[1]), 0);

function assertAncestor(commit) {
  const result = spawnSync("git", ["merge-base", "--is-ancestor", commit, "HEAD"], { cwd: root, encoding: "utf8" });
  assert.equal(result.status, 0, `${commit} must be an ancestor of HEAD`);
}

function assertUnchangedSince(commit, paths) {
  const result = spawnSync("git", ["diff", "--exit-code", commit, "HEAD", "--", ...paths], { cwd: root, encoding: "utf8" });
  assert.equal(result.status, 0, `Protected product paths changed since ${commit}: ${result.stdout}${result.stderr}`);
}

assert.equal(git("branch", "--show-current"), branchExpected);
assertAncestor("7683fbe5");
assertAncestor(pin);
const h1 = read("h3/H1-commit.txt").trim();
assert.equal(h1, "73fe79f7d");
assertAncestor(h1);
for (const commit of ["2cd2b1535b73f362b8b0af52421734d6f0e622a2", "68b72bd50be829730d6cf9b09664bfd68434cdc8", h1]) {
  execFileSync("git", ["cat-file", "-e", `${commit}^{commit}`], { cwd: root, stdio: "ignore" });
}

const n11Paths = [
  "src/studio/industries/electrical/CsvImportBox.tsx",
  "src/studio/industries/electrical/ElectricalDraftPanel.tsx",
  "src/studio/industries/electrical/ElectricalDraftResult.tsx",
  "src/studio/industries/electrical/electricalForm.ts",
  "src/studio/industries/electrical/electricalIssueText.ts",
  "src/studio/industries/electrical/securityCoverage.ts",
  "src/studio/industries/electrical/securityCoverageImport.ts",
  "src/studio/industries/electrical/electricalForm.test.ts",
  "src/studio/industries/electrical/electricalIssueText.test.ts",
  "src/studio/industries/electrical/securityCoverage.test.ts",
  "src/studio/industries/electrical/securityCoverageImport.test.ts",
  "scripts/src-test-files.json",
  "PROFESSIONAL-A-Z-CHECKLIST.md",
  "planning/professional-coverage/validation.json",
  "public/industry-coverage"
];
assertUnchangedSince(pin, n11Paths);
for (const path of n11Paths.slice(0, 11)) {
  const actual = readFileSync(resolve(root, path));
  const expected = execFileSync("git", ["show", `${pin}:${path}`], { cwd: root, maxBuffer: 32 * 1024 * 1024 });
  assert.deepEqual(actual, expected, `${path} must match the tested wave 31 source bytes`);
}

const sourceFiles = [
  "src/studio/industries/electrical/CsvImportBox.tsx",
  "src/studio/industries/electrical/ElectricalDraftPanel.tsx",
  "src/studio/industries/electrical/ElectricalDraftResult.tsx",
  "src/studio/industries/electrical/electricalForm.ts",
  "src/studio/industries/electrical/electricalIssueText.ts"
];

function verifyBrowser(path, mode, sourceBlobCommit, expectedRuns) {
  const result = json(path);
  assert.equal(result.mode, mode);
  assert.equal(result.source.branch, branchExpected);
  assert.equal(result.source.headCommit, pin);
  assert.equal(result.source.integrationPin, pin);
  assert.equal(result.source.sourceBlobCommit, sourceBlobCommit);
  assert.equal(result.source.sourceFilesMatchPinnedBlobs, true);
  assert.deepEqual(result.browserErrors, []);
  assert.equal(result.runs.length, expectedRuns.length);

  for (let index = 0; index < expectedRuns.length; index++) {
    const expected = expectedRuns[index];
    const run = result.runs[index];
    assert.equal(run.name, expected.name);
    assert.equal(run.viewport.width, expected.width);
    assert.equal(run.viewport.height, expected.height);
    assert.equal(run.runner.verdict, "PASS");
    assert.equal(run.runner.launcherVerdict, "PASS");
    assert.equal(run.runner.sourceCommitSha, pin);
    assert.equal(run.runner.completedOperations, expected.operations);
    assert.deepEqual(run.runner.browserErrors, []);
    assert.equal(run.screenshots.length, expected.captures);
  }

  for (const file of sourceFiles) {
    const expected = execFileSync("git", ["show", `${sourceBlobCommit}:${file}`], { cwd: root, maxBuffer: 32 * 1024 * 1024 });
    const record = result.source.files.find(item => item.path === file);
    assert.ok(record, `Missing source hash for ${file}`);
    assert.equal(record.blobCommit, sourceBlobCommit);
    assert.equal(record.workingSha256, hash(expected));
    assert.equal(record.gitBlobSha256, hash(expected));
  }

  for (const capture of result.screenshots) {
    assert.ok(capture.bytes > 0, `${path}: empty capture ${capture.file}`);
    assert.match(capture.sha256, /^[a-f0-9]{64}$/u);
    assert.ok(read("h3/capture-review.md").includes(capture.file), `Capture not reviewed: ${capture.file}`);
  }
  return result;
}

const red = verifyBrowser("h3/browser/N-11-red-wave31-r2.json", "expected-red", baseline, [
  { name: "desktop-1280x800", width: 1280, height: 800, operations: 17, captures: 1 },
  { name: "tablet-834x1112", width: 834, height: 1112, operations: 17, captures: 1 }
]);
assert.match(red.result, /^EXPECTED RED:/u);
assert.equal(red.screenshots.length, 2);

const green = verifyBrowser("h3/browser/N-11-green-wave31-r5.json", "green", pin, [
  { name: "desktop-1280x800", width: 1280, height: 800, operations: 84, captures: 8 },
  { name: "tablet-834x1112", width: 834, height: 1112, operations: 73, captures: 6 }
]);
assert.equal(green.result, "PASS");
assert.equal(green.screenshots.length, 14);
assert.equal(green.source.sourceFilesMatchPinnedBlobs, true);

for (const mode of ["red", "green"]) assert.equal(read(`h3/browser-${mode}-wave31-${mode === "red" ? "r2" : "r5"}.exit`).trim(), "0");
assert.equal(read("h3/source-switch-baseline-wave31-r2.exit").trim(), "0");
assert.equal(read("h3/source-restore-wave31-r2.exit").trim(), "0");
const firstRedAttempt = json("h3/browser/N-11-red-wave31-r1-infra.json");
assert.equal(firstRedAttempt.verdict, "INFRA_FAILURE");
assert.equal(firstRedAttempt.browser.rootPid, null);
assert.match(firstRedAttempt.error, /Preview did not become ready/u);
assert.match(read("h3/browser-red-wave31-r1.log"), /Preview did not become ready/u);

const focused = read("h3/gates/focused-tests.log");
assert.equal(read("h3/gates/focused-tests.exit").trim(), "0");
assert.match(focused, /# tests 90/u);
assert.match(focused, /# pass 90/u);
assert.match(focused, /# fail 0/u);

const sourceSuite = read("h3/gates/source-suite.log");
const sourceTests = [...sourceSuite.matchAll(/ℹ tests (\d+)/gu)].reduce((sum, match) => sum + Number(match[1]), 0);
const sourcePass = [...sourceSuite.matchAll(/ℹ pass (\d+)/gu)].reduce((sum, match) => sum + Number(match[1]), 0);
const sourceSkipped = [...sourceSuite.matchAll(/ℹ skipped (\d+)/gu)].reduce((sum, match) => sum + Number(match[1]), 0);
assert.equal(read("h3/gates/source-suite.exit").trim(), "0");
assert.equal([...sourceSuite.matchAll(/Source test batch \d+:/gu)].length, 14);
assert.equal(sourceTests, 5636);
assert.equal(sourcePass, 5635);
assert.equal(sourceSkipped, 1);
assert.equal(failCount(sourceSuite), 0);

assert.equal(read("h3/gates/tsc-exact.command.txt").trim(), "npx tsc --noEmit");
assert.equal(read("h3/gates/tsc-exact.exit").trim(), "0");
assert.equal(statSync(resolve(root, proofRoot, "h3/gates/tsc-exact.log")).size, 0);

const planning = read("h3/gates/planning-suites.log");
assert.equal(read("h3/gates/planning-suites.exit").trim(), "0");
assert.match(planning, /ℹ tests 34/u);
assert.match(planning, /ℹ pass 34/u);
assert.match(planning, /ℹ fail 0/u);

const cap = json("h3/gates/web-build-cap.json");
assert.equal(read("h3/gates/web-build.exit").trim(), "0");
assert.equal(cap.sourceCommit, pin);
assert.equal(cap.command, "node scripts/with-app-env.mjs vite build");
assert.equal(cap.hardCapPercent, 20);
assert.equal(cap.capReadBackBeforeResume, true);
assert.equal(cap.activeJobProcessesAfterExit, 0);
assert.equal(cap.exitCode, 0);

assert.equal(read("h3/gates/proof-expiry-final.exit").trim(), "0");
assert.match(read("h3/gates/proof-expiry-final.log"), /20 verified rows: 20 current, 0 expired, 0 unpinned/u);
assert.equal(read("h3/gates/proof-expiry-register-final.exit").trim(), "0");
assert.match(read("h3/gates/proof-expiry-register-final.log"), /55 ticked rows outside the pricing-rows package: 55 current, 0 expired/u);

const delivery = readFileSync(resolve(root, "codex-work/deliveries/feature-electrical-n11-security-schedule.md"), "utf8");
assert.match(delivery, /N-11 remains partial and unchecked/u);
assert.match(delivery, /Jev review pending/u);
assert.doesNotMatch(delivery, /Jev approved/u);
assert.match(delivery, /No self-merge was performed/u);
assert.ok(read("h3/steps/N-11-wave31.md").includes("Remaining limits"));
assert.ok(read("h3/README.md").includes("no ticked row expired"));

const requestBytes = readFileSync(resolve(root, proofRoot, "h3/review/jev-review-request-r1.json"));
const reviewRequest = JSON.parse(requestBytes.toString("utf8"));
const reviewReceipt = json("h3/review/jev-review-receipt-r1.json");
assert.equal(reviewRequest.state.reviewed_tip, h1);
assert.equal(reviewRequest.state.integration_tip, pin);
assert.equal(reviewRequest.state.proposed_delivery_content, delivery);
assert.equal(reviewReceipt.request_sha256, hash(requestBytes));
assert.equal(reviewReceipt.status, "response_received");
assert.equal(reviewReceipt.approved, true);
assert.equal(reviewReceipt.response.model, "jev-1.14.0");
const answerIds = Object.keys(reviewRequest.questions).sort();
assert.deepEqual(Object.keys(reviewReceipt.response.answers).sort(), answerIds);
for (const id of answerIds) assert.equal(reviewReceipt.response.answers[id].choice, "approve", `${id} review verdict`);
const lowestConfidence = Object.entries(reviewReceipt.response.answers)
  .map(([id, answer]) => ({ id, confidence: answer.confidence }))
  .sort((a, b) => a.confidence - b.confidence)[0];
assert.deepEqual(lowestConfidence, { id: "accuracy", confidence: 0.09 });

console.log(JSON.stringify({
  result: "PASS",
  branch: branchExpected,
  codePin: pin,
  requestedIntegration: "7683fbe5 ancestor",
  h1Commit: h1,
  expectedRed: { operations: red.runs.map(run => run.runner.completedOperations), captures: red.screenshots.length },
  green: { operations: green.runs.map(run => run.runner.completedOperations), captures: green.screenshots.length },
  focusedTests: { pass: 90, fail: 0 },
  sourceSuite: { batches: 14, total: sourceTests, pass: sourcePass, skipped: sourceSkipped, fail: 0 },
  planning: { pass: 34, fail: 0 },
  typecheck: { command: "npx tsc --noEmit", exit: 0 },
  build: { command: cap.command, exit: cap.exitCode, hardCapPercent: cap.hardCapPercent, activeJobProcessesAfterExit: cap.activeJobProcessesAfterExit },
  expiry: { verified: "20/20 current", checkedRegister: "55 current, 0 expired", expiredTickedRows: 0 },
  jevContentReview: { receipt: "h3/review/jev-review-receipt-r1.json", model: reviewReceipt.response.model, verdicts: "5/5 approve", lowestConfidence },
  protectedPathsChangedSincePin: false
}, null, 2));
