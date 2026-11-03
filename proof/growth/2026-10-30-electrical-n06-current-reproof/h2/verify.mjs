import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = resolve(fileURLToPath(new URL(".", import.meta.url)));
const packageRoot = resolve(scriptDir, "..");
const repoRoot = resolve(scriptDir, "../../../..");
const integrationBase = "7ffa125d3ef542b6fa724e1fe6419f0ed91a7561";
const codePin = "c74e349fc798c04ad8b9be0b3e303b9dbaa3b04f";
const h0Commit = "3c9e49a9352755fe6ac264591467a4252a971e13";
const h1Commit = "21ad4ca3f52f47a0689e55b50b308485e34b0b90";
const branch = "feature/electrical-n06-current-reproof";
const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
const packagePath = (path) => resolve(packageRoot, path);
const repoPath = (path) => resolve(repoRoot, path);
const readText = (path) => readFileSync(packagePath(path), "utf8");
const readJson = (path) => JSON.parse(readText(path));
const git = (args) => execFileSync("git", args, { cwd: repoRoot, encoding: "utf8" }).trim();
const gitBytes = (args) => execFileSync("git", args, { cwd: repoRoot });
const gitRun = (args) => execFileSync("git", args, { cwd: repoRoot, stdio: "ignore" });
const walk = (directory) => readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
  const path = join(directory, entry.name);
  return entry.isDirectory() ? walk(path) : [path];
});
const sumPattern = (text, expression) => [...text.matchAll(expression)].reduce((total, match) => total + Number(match[1]), 0);

assert.equal(git(["branch", "--show-current"]), branch);
assert.equal(git(["cat-file", "-t", codePin]), "commit");
assert.equal(git(["cat-file", "-t", h0Commit]), "commit");
assert.equal(git(["cat-file", "-t", h1Commit]), "commit");
assert.equal(git(["show", "-s", "--format=%P", codePin]).split(" ")[0], integrationBase, "current code pin has wave 28 as its first parent");
gitRun(["merge-base", "--is-ancestor", integrationBase, codePin]);
gitRun(["merge-base", "--is-ancestor", h0Commit, codePin]);
gitRun(["merge-base", "--is-ancestor", codePin, h1Commit]);
gitRun(["merge-base", "--is-ancestor", h1Commit, "HEAD"]);

const codePaths = [
  "src/studio/industries/electrical/ElectricalDraftPanel.tsx",
  "src/studio/industries/electrical/ElectricalDraftResult.tsx",
  "src/studio/industries/electrical/earthingCheck.ts",
  "src/studio/industries/electrical/earthingCheck.test.ts",
  "src/studio/industries/electrical/electricalForm.ts",
  "src/studio/industries/electrical/electricalForm.test.ts",
  "src/studio/industries/electrical/electricalIssueText.ts",
  "src/studio/industries/electrical/electricalIssueText.test.ts",
];
assert.equal(git(["status", "--porcelain", "--", ...codePaths]), "", "N-06 code and tests have no uncommitted edits");
gitRun(["diff", "--exit-code", codePin, "HEAD", "--", ...codePaths]);
gitRun(["diff", "--exit-code", integrationBase, "HEAD", "--",
  "PROFESSIONAL-A-Z-CHECKLIST.md", "public/industry-coverage", "scripts/src-test-files.json"]);

const switchState = readJson("h0/source-switch-baseline.json");
const restore = readJson("h0/source-restore.json");
assert.equal(switchState.branch, branch);
assert.equal(switchState.branchHead, codePin);
assert.equal(switchState.integration, integrationBase);
assert.equal(switchState.h0, h0Commit);
assert.equal(switchState.entries.length, 5);
assert.equal(restore.restoredByteForByte, true);
assert.equal(restore.branchHead, codePin);
assert.equal(restore.integration, integrationBase);
for (const entry of switchState.entries) {
  const current = readFileSync(repoPath(entry.path));
  const baseline = gitBytes(["show", `${integrationBase}:${entry.path}`]);
  assert.equal(hash(current), entry.currentSha256, `restored source hash: ${entry.path}`);
  assert.equal(hash(baseline), entry.baselineSha256, `integration source hash: ${entry.path}`);
  assert.ok(restore.files.some((item) => item.path === entry.path && item.restored && item.currentSha256 === entry.currentSha256));
}

const red = readJson("h1/expected-red/results.json");
const green = readJson("h1/green/results.json");
assert.equal(red.result, "EXPECTED RED: current integration has no criteria-document links");
assert.equal(green.result, "PASS");
assert.equal(red.source.branch, branch);
assert.equal(red.source.testedBranchHead, codePin);
assert.equal(red.source.runtimeSourceCommit, integrationBase);
assert.equal(red.source.fileStatus.trim().split(/\r?\n/).length, 5);
assert.equal(green.source.branch, branch);
assert.equal(green.source.testedTipCommit, codePin);
assert.equal(green.source.fileStatus, "");
assert.equal(green.source.h0Commit, h0Commit.slice(0, 9));
const viewportExpectations = {
  "desktop-1280x800": { width: 1280, height: 800, redChecks: 4, redCaptures: 4, greenChecks: 5, greenCaptures: 7 },
  "phone-390x844": { width: 390, height: 844, redChecks: 3, redCaptures: 2, greenChecks: 4, greenCaptures: 5 },
  "tablet-834x1112": { width: 834, height: 1112, redChecks: 3, redCaptures: 2, greenChecks: 4, greenCaptures: 5 },
};
for (const [name, expected] of Object.entries(viewportExpectations)) {
  const redRun = red.runs.find((run) => run.viewport.name === name);
  const greenRun = green.runs.find((run) => run.viewport.name === name);
  assert.ok(redRun && greenRun, `both modes ran ${name}`);
  assert.deepEqual([redRun.viewport.width, redRun.viewport.height, redRun.checks.length, redRun.screenshots.length], [expected.width, expected.height, expected.redChecks, expected.redCaptures]);
  assert.deepEqual([greenRun.viewport.width, greenRun.viewport.height, greenRun.checks.length, greenRun.screenshots.length], [expected.width, expected.height, expected.greenChecks, expected.greenCaptures]);
  for (const run of [redRun, greenRun]) {
    assert.ok(run.checks.every((check) => check.pass), `${name} contains only passing checks`);
  }
}
assert.equal(red.runs.reduce((total, run) => total + run.checks.length, 0), 10);
assert.equal(green.runs.reduce((total, run) => total + run.checks.length, 0), 13);
assert.equal(red.screenshots.length, 8);
assert.equal(green.screenshots.length, 17);
for (const results of [red, green]) {
  assert.equal(results.browserErrors.length, 0);
  assert.equal(results.failedResponses.length, 0);
  assert.equal(results.requestFailures.length, 0);
  for (const item of results.expectedCancellations) {
    assert.equal(item.method, "GET");
    assert.equal(item.error, "net::ERR_ABORTED");
    assert.match(item.url, /\/api\/pricing-research(?:\?|$)/);
  }
  assert.equal(results.multiViewAudit.length, 2);
  for (const device of ["phone", "tablet"]) {
    const view = results.multiViewAudit.find((item) => item.device === device);
    assert.ok(view, `${results.mode} includes MVA ${device}`);
    assert.equal(view.access, "read-only");
    assert.equal(view.hydrated, false);
    assert.equal(view.scrollWidth, view.frameViewport.width);
  }
  for (const capture of results.screenshots) {
    const bytes = readFileSync(packagePath(capture.file));
    assert.equal(bytes.length, capture.bytes, `capture bytes: ${capture.file}`);
    assert.equal(bytes.readUInt32BE(16), capture.width, `capture width: ${capture.file}`);
    assert.equal(bytes.readUInt32BE(20), capture.height, `capture height: ${capture.file}`);
    assert.equal(capture.width, capture.viewport.width, `capture viewport width: ${capture.file}`);
    assert.equal(capture.height, capture.viewport.height, `capture viewport height: ${capture.file}`);
    assert.equal(hash(bytes), capture.sha256, `capture SHA-256: ${capture.file}`);
    assert.deepEqual([...bytes.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  }
}
assert.equal(red.expectedCancellations.length, 3);
assert.equal(green.expectedCancellations.length, 6);
const referencedPngs = [...red.screenshots, ...green.screenshots].map((item) => packagePath(item.file)).sort();
const actualPngs = walk(resolve(packageRoot, "h1")).filter((path) => path.toLowerCase().endsWith(".png")).sort();
assert.deepEqual(actualPngs, referencedPngs, "every retained H1 PNG is listed by a results file; no superseded capture remains");
const captureReview = readText("h1/capture-review.md");
assert.match(captureReview, /All 25 final H1 PNG captures were opened and read/);
assert.match(captureReview, /The selected document text is shortened by the native select control/);

const focused = readText("h1/focused-tests.log");
assert.equal(sumPattern(focused, /\\u\{2139\} tests (\d+)/g), 102);
assert.equal(sumPattern(focused, /\\u\{2139\} pass (\d+)/g), 102);
assert.equal(sumPattern(focused, /\\u\{2139\} fail (\d+)/g), 0);
assert.match(focused, /EXIT_CODE=0/);
const fullSource = readText("h1/source-tests.log");
assert.equal((fullSource.match(/^Source test batch /gm) ?? []).length, 14);
assert.equal(sumPattern(fullSource, /\\u\{2139\} tests (\d+)/g), 5599);
assert.equal(sumPattern(fullSource, /\\u\{2139\} pass (\d+)/g), 5598);
assert.equal(sumPattern(fullSource, /\\u\{2139\} skipped (\d+)/g), 1);
assert.equal(sumPattern(fullSource, /\\u\{2139\} fail (\d+)/g), 0);
assert.match(fullSource, /EXIT_CODE=0/);
const planning = readText("h1/planning-tests.log");
assert.match(planning, /# tests 34[\s\S]*# pass 34[\s\S]*# fail 0[\s\S]*EXIT_CODE=0/);
assert.match(readText("h1/tsc-noEmit.log"), /EXIT_CODE=0/);
const build = readText("h1/build.log");
assert.match(build, /DATABASE_URL not set/);
assert.match(build, /EXIT_CODE=0/);
const buildContext = readJson("h1/build-context.json");
assert.equal(buildContext.command, "npm run build");
assert.equal(buildContext.host, "DANIELS");
assert.equal(buildContext.execution, "foreground exec session");
assert.equal(buildContext.cpuCapEstablishedBeforeStart, false);
assert.equal(buildContext.exitCode, 0);
assert.equal(buildContext.databaseUrlSet, false);
assert.equal(buildContext.dans1WorkerRun, false);
assert.equal(buildContext.packageInstallPerformed, false);
assert.match(buildContext.interpretedAs, /not the prescribed DANS1 build-worker gate/);
const syntax = readText("h1/harness-syntax.log");
assert.equal((syntax.match(/^PASS node --check /gm) ?? []).length, 4);
assert.match(syntax, /PASS powershell parse h1\/server.ps1/);
assert.match(syntax, /EXIT_CODE=0/);

const expiry = readText("h1/proof-expiry.log");
assert.match(expiry, /20 verified rows: 20 current, 0 expired, 0 unpinned/);
assert.match(expiry, /38 partial rows with a pinned proof: 2 fresh, 36 stale/);
assert.match(expiry, /EXIT_CODE=0/);
const expiryRegister = readText("h1/proof-expiry-register.log");
assert.match(expiryRegister, /53 ticked rows outside the pricing-rows package: 53 current, 0 expired/);
assert.match(expiryRegister, /EXIT_CODE=0/);

const normalization = readJson("h1/log-normalization.json");
assert.equal(normalization.schema, "xray.ascii-log-normalization/v1");
for (const item of normalization.files) {
  const bytes = readFileSync(packagePath(`h1/${item.file}`));
  assert.equal(hash(bytes), item.normalizedSha256, `normalized log hash: ${item.file}`);
  assert.equal(bytes.length, item.normalizedBytes);
  assert.ok(bytes.every((byte) => byte <= 0x7f), `ASCII log bytes: ${item.file}`);
}
for (const file of walk(packageRoot)) {
  if (file.toLowerCase().endsWith(".png")) continue;
  assert.ok(readFileSync(file).every((byte) => byte <= 0x7f), `ASCII proof file: ${relative(packageRoot, file)}`);
}

for (const runName of ["red-r2", "green-r2"]) {
  const owner = JSON.parse(readFileSync(packagePath(`h1/server-${runName}/owner.json`), "utf8"));
  const stop = JSON.parse(readFileSync(packagePath(`h1/server-${runName}/stop.json`), "utf8"));
  assert.equal(owner.port, 8145);
  assert.equal(owner.workingDirectory, repoRoot);
  assert.equal(stop.ownerProcessId, owner.processId);
  assert.equal(stop.listenerCountAfterStop, 0);
}
assert.match(readText("h1/server-stop-check.log"), /PASS port 8145 has no listener/);
assert.match(readText("h1/server-stop-check.log"), /EXIT_CODE=0/);

const oldRed = readFileSync(repoPath("proof/growth/2026-10-30-electrical-n06-design-criteria/h0/criteria-links-red.log"), "utf8");
const oldGreen = readFileSync(repoPath("proof/growth/2026-10-30-electrical-n06-design-criteria/h0/criteria-links-green.log"), "utf8");
assert.match(oldRed, /EXIT_CODE=1/);
assert.match(oldRed, /duplicate-criteria-document-id/);
assert.match(oldGreen, /tests 102/);
assert.match(oldGreen, /pass 102/);
assert.match(oldGreen, /fail 0/);
assert.match(oldGreen, /EXIT_CODE=0/);

const h1Tree = git(["ls-tree", "-r", "--name-only", h1Commit, "--", "proof/growth/2026-10-30-electrical-n06-current-reproof/h1/green/results.json"]);
assert.match(h1Tree, /proof\/growth\/2026-10-30-electrical-n06-current-reproof\/h1\/green\/results\.json/);
gitRun(["merge-base", "--is-ancestor", h1Commit, "HEAD"]);

console.log(JSON.stringify({
  result: "PASS",
  branch,
  integrationBase,
  codePin,
  h0Commit,
  h1Commit,
  currentVerifierRunCommit: git(["rev-parse", "HEAD"]),
  focusedTests: { total: 102, pass: 102, fail: 0 },
  sourceTests: { total: 5599, pass: 5598, skipped: 1, fail: 0, batches: 14 },
  planningTests: { total: 34, pass: 34, fail: 0 },
  browser: { expectedRedChecks: 10, greenChecks: 13, expectedRedCaptures: red.screenshots.length, greenCaptures: green.screenshots.length, allCaptureHashesMatch: true },
  gates: { tsc: 0, localBuild: "exit 0 on DANIELS; uncapped foreground run, not the prescribed DANS1 build-worker gate", expiryVerified: "20/20 current", expiryRegister: "53/53 ticked current", tickedExpired: 0 },
  sourceRestoreByteForByte: true,
  protectedChiefFilesUnchanged: true,
  allProofTextAscii: true,
}, null, 2));
