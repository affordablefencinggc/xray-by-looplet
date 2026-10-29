import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync, existsSync } from "node:fs";
import { join, resolve } from "node:path";

const root = process.cwd();
const proofRoot = "proof/growth/2026-10-30-electrical-n11-security-reproof";
const pin = "b614b730c6094de2b12fa9868b89c87b63eecc19";
const baseline = "f88ee8aa728dce5b73cf13d181076bf72a5744a8";
const branchExpected = "feature/electrical-n11-security-reproof";
const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
const read = path => readFileSync(resolve(root, proofRoot, path), "utf8");
const json = path => JSON.parse(read(path));
const hash = bytes => createHash("sha256").update(bytes).digest("hex");
const failCount = text => [...text.matchAll(/\u2139 fail (\d+)/gu)].reduce((sum, match) => sum + Number(match[1]), 0);

assert.equal(git("branch", "--show-current"), branchExpected);
assert.equal(git("merge-base", "--is-ancestor", pin, "HEAD"), "");
assert.equal(git("status", "--porcelain", "--", "src/studio/industries/electrical").trim(), "");

const sourceFiles = [
  "src/studio/industries/electrical/CsvImportBox.tsx",
  "src/studio/industries/electrical/ElectricalDraftPanel.tsx",
  "src/studio/industries/electrical/ElectricalDraftResult.tsx",
  "src/studio/industries/electrical/electricalForm.ts",
  "src/studio/industries/electrical/electricalIssueText.ts"
];
for (const path of sourceFiles) {
  const actual = readFileSync(resolve(root, path));
  const expected = execFileSync("git", ["show", `${pin}:${path}`], { cwd: root, maxBuffer: 32 * 1024 * 1024 });
  assert.deepEqual(actual, expected, `${path} must be restored exactly to the tested integration bytes`);
}
for (const path of ["package.json", "package-lock.json"]) {
  const actual = readFileSync(resolve(root, path));
  const expected = execFileSync("git", ["show", `${pin}:${path}`], { cwd: root, maxBuffer: 32 * 1024 * 1024 });
  assert.deepEqual(actual, expected, `${path} changed from the tested pin`);
}

const baselineReceipt = json("h1/source-switch-baseline-r3.json");
const integrationReceipt = json("h1/source-switch-integration-r3.json");
const integrationLog = JSON.parse(read("h1/source-switch-integration-r3.log"));
assert.equal(baselineReceipt.sourceBlobCommit, baseline);
assert.equal(integrationReceipt.sourceBlobCommit, pin);
assert.equal(integrationLog.byteExactRestore, true);
assert.ok(integrationReceipt.files.every(file => file.exactBytesMatch));

function verifyBrowser(path, mode, expectedCommit, expectedRuns) {
  const result = json(path);
  assert.equal(result.mode, mode);
  assert.equal(result.source.branch, branchExpected);
  assert.equal(result.source.headCommit, pin);
  assert.equal(result.source.sourceBlobCommit, expectedCommit);
  assert.equal(result.source.sourceFilesMatchPinnedBlobs, true);
  assert.deepEqual(result.browserErrors, []);
  assert.equal(result.runs.length, expectedRuns.length);
  const scenarioSuffix = result.scenarioSuffix ?? (mode === "expected-red" ? "r1" : "r4");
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
    assert.equal(run.runner.browserErrors.length, 0);
    assert.equal(run.screenshots.length, expected.captures);
    const runDir = resolve(root, proofRoot, run.runDir);
    const browser = JSON.parse(readFileSync(join(runDir, "browser-results.json"), "utf8"));
    const launcher = JSON.parse(readFileSync(join(runDir, "launcher-results.json"), "utf8"));
    assert.equal(browser.verdict, "PASS");
    assert.equal(launcher.verdict, "PASS");
    assert.deepEqual(browser.browserErrors, []);
    assert.equal(browser.plannedOperations, expected.operations);
    assert.equal(browser.completedOperations, expected.operations);
    assert.equal(browser.sourceCommitSha, pin);
    assert.equal(browser.screenshots.length, expected.captures);
    const scenarioName = `${expected.name}-${mode === "green" ? "green" : "red"}-${scenarioSuffix}.scenario.json`;
    const scenarioBytes = readFileSync(resolve(root, proofRoot, `h1/scenarios/${scenarioName}`));
    assert.ok(scenarioBytes.every(byte => byte < 128), `${scenarioName} must remain ASCII encoded`);
    const scenario = JSON.parse(scenarioBytes.toString("ascii"));
    assert.ok(scenario.some(operation => operation[0] === "click-selector"), `${scenarioName} must use real control events`);
    if (mode === "green") assert.ok(scenario.some(operation => operation[0] === "fill"));
    for (let shotIndex = 0; shotIndex < expected.captures; shotIndex++) {
      const shot = run.screenshots[shotIndex];
      const browserShot = browser.screenshots[shotIndex];
      assert.equal(browserShot.file, shot.file);
      assert.equal(browserShot.bytes, shot.bytes);
      assert.equal(browserShot.sha256, shot.sha256);
      const bytes = readFileSync(join(runDir, shot.file));
      assert.equal(bytes.length, shot.bytes, `${run.name}/${shot.file} size`);
      assert.equal(hash(bytes), shot.sha256, `${run.name}/${shot.file} SHA-256`);
    }
  }
  assert.equal(result.screenshots.length, expectedRuns.reduce((sum, run) => sum + run.captures, 0));
  return result;
}

const expectedRed = verifyBrowser("h1/browser/N-11-red-r5.json", "expected-red", baseline, [
  { name: "desktop-1280x800", width: 1280, height: 800, operations: 17, captures: 1 },
  { name: "tablet-834x1112", width: 834, height: 1112, operations: 17, captures: 1 }
]);
const green = verifyBrowser("h1/browser/N-11-green-r4.json", "green", pin, [
  { name: "desktop-1280x800", width: 1280, height: 800, operations: 84, captures: 8 },
  { name: "tablet-834x1112", width: 834, height: 1112, operations: 73, captures: 6 }
]);
assert.match(expectedRed.result, /^EXPECTED RED:/);
assert.equal(green.result, "PASS");
assert.equal(green.source.sourceFilesMatchPinnedBlobs, true);
assert.match(read("h1/scenarios/desktop-1280x800-green-r4.scenario.json"), /Read-Only Mode/);
assert.match(read("h1/scenarios/desktop-1280x800-green-r4.scenario.json"), /no takeover action is used/);

const focused = read("h0/focused-tests.log");
assert.equal(read("h0/focused-tests.exit").trim(), "0");
assert.match(focused, /# tests 90/u);
assert.match(focused, /# pass 90/u);
assert.match(focused, /# fail 0/u);
const gates = "h2/gates/";
assert.equal(read(`${gates}typecheck.command.txt`).trim(), "npx tsc --noEmit");
assert.equal(read(`${gates}typecheck.exit`).trim(), "0");
assert.equal(read(`${gates}planning-suites.exit`).trim(), "0");
const planning = read(`${gates}planning-suites.log`);
assert.match(planning, /\u2139 tests 34/u);
assert.match(planning, /\u2139 pass 34/u);
assert.match(planning, /\u2139 fail 0/u);
assert.equal(read(`${gates}source-suite.exit`).trim(), "0");
const sourceSuite = read(`${gates}source-suite.log`);
const batches = [...sourceSuite.matchAll(/Source test batch (\d+):/gu)].map(match => Number(match[1]));
const testCounts = [...sourceSuite.matchAll(/\u2139 tests (\d+)/gu)].map(match => Number(match[1]));
const passCounts = [...sourceSuite.matchAll(/\u2139 pass (\d+)/gu)].map(match => Number(match[1]));
const skipCounts = [...sourceSuite.matchAll(/\u2139 skipped (\d+)/gu)].map(match => Number(match[1]));
assert.equal(batches.length, 14);
assert.equal(testCounts.reduce((sum, value) => sum + value, 0), 5519);
assert.equal(passCounts.reduce((sum, value) => sum + value, 0), 5518);
assert.equal(skipCounts.reduce((sum, value) => sum + value, 0), 1);
assert.equal(failCount(sourceSuite), 0);

const cap = json(`${gates}web-build-cap.json`);
assert.equal(cap.sourceCommit, pin);
assert.equal(cap.command, "node scripts/with-app-env.mjs vite build");
assert.equal(cap.hardCapPercent, 20);
assert.equal(cap.capReadBackBeforeResume, true);
assert.equal(cap.activeJobProcessesAfterExit, 0);
assert.equal(cap.exitCode, 0);
assert.equal(read(`${gates}web-build.exit`).trim(), "0");
assert.ok(existsSync(resolve(root, cap.stdout)));
assert.ok(existsSync(resolve(root, cap.stderr)));

assert.equal(read(`${gates}proof-expiry-final.exit`).trim(), "0");
assert.match(read(`${gates}proof-expiry-final.log`), /18 verified rows: 18 current, 0 expired, 0 unpinned/u);
assert.equal(read(`${gates}proof-expiry-register-final.exit`).trim(), "0");
assert.match(read(`${gates}proof-expiry-register-final.log`), /51 ticked rows outside the pricing-rows package: 51 current, 0 expired[^\r\n]*0 name no code commit, 0 list no files, 0 name a commit this repository does not have/u);
assert.ok(existsSync(resolve(root, proofRoot, "h1/steps/N-11-current-integration.md")));
assert.ok(existsSync(resolve(root, "codex-work/deliveries/feature-electrical-n11-security-reproof.md")));

console.log(JSON.stringify({
  result: "PASS",
  branch: branchExpected,
  integrationPin: pin,
  expectedRed: { result: expectedRed.result, operations: expectedRed.runs.map(run => run.runner.completedOperations), captures: expectedRed.screenshots.length },
  green: { result: green.result, operations: green.runs.map(run => run.runner.completedOperations), captures: green.screenshots.length },
  focusedTests: { pass: 90, fail: 0 },
  sourceSuite: { batches: 14, total: 5519, pass: 5518, skipped: 1, fail: 0 },
  planning: { pass: 34, fail: 0 },
  typecheck: { command: "npx tsc --noEmit", exit: 0 },
  build: { command: cap.command, exit: 0, hardCapPercent: cap.hardCapPercent, activeJobProcessesAfterExit: cap.activeJobProcessesAfterExit },
  expiry: { verified: "18/18 current", register: "51/51 ticked current", expiredTickedRows: 0 }
}, null, 2));
