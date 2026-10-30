import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = dirname(fileURLToPath(import.meta.url));
const packageRoot = resolve(scriptDir, "..");
const repoRoot = execFileSync("git", ["rev-parse", "--show-toplevel"], { cwd: scriptDir, encoding: "utf8" }).trim();
const git = (args) => execFileSync("git", args, { cwd: repoRoot, encoding: "utf8" }).trim();
const gitRun = (args) => execFileSync("git", args, { cwd: repoRoot, stdio: "ignore" });
const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
const readJson = (path) => JSON.parse(readFileSync(join(scriptDir, path), "utf8"));
const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
  const path = join(dir, entry.name);
  return entry.isDirectory() ? walk(path) : [path];
});
const add = (items, key) => items.reduce((sum, item) => sum + Number(item[key]), 0);

const integration = "fc71102a1374439e231b718ada88f31e5c488af6";
const oldCodePin = "c74e349fc798c04ad8b9be0b3e303b9dbaa3b04f";
const mergeCommit = "a80f0cce41457f1822f4e7315bc7d1985fcb11c1";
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

assert.equal(git(["branch", "--show-current"]), "feature/electrical-n06-current-reproof");
gitRun(["merge-base", "--is-ancestor", mergeCommit, "HEAD"]);
assert.deepEqual(git(["show", "-s", "--format=%P", mergeCommit]).split(" "), [
  "dc4ac11bc3e2a5ae8e9a23d437ccc79d2572abab",
  integration,
]);
gitRun(["merge-base", "--is-ancestor", "7683fbe5d2223dae570a744277ac999d5ba56e5d", integration]);
gitRun(["diff", "--exit-code", oldCodePin, "HEAD", "--", ...codePaths]);
assert.equal(git(["status", "--porcelain", "--", ...codePaths]), "", "N-06 code and tests remain clean");
gitRun(["diff", "--exit-code", integration, "HEAD", "--",
  "PROFESSIONAL-A-Z-CHECKLIST.md", "public/industry-coverage", "scripts/src-test-files.json"]);

const baseline = readJson("source-switch-baseline-attempt2.json");
const restore = readJson("source-restore-attempt2.json");
assert.equal(baseline.integration, integration);
assert.equal(baseline.branchHead, mergeCommit);
assert.equal(baseline.entries.length, 5);
assert.equal(restore.integration, integration);
assert.equal(restore.branchHead, mergeCommit);
assert.equal(restore.restoredByteForByte, true);
for (const entry of baseline.entries) {
  const bytes = readFileSync(resolve(repoRoot, entry.path));
  assert.equal(hash(bytes), entry.currentSha256, `restored N-06 source hash: ${entry.path}`);
  assert.ok(restore.files.some((file) => file.path === entry.path && file.restored && file.currentSha256 === entry.currentSha256));
}

const red = readJson("expected-red/results.json");
const green = readJson("green/results.json");
assert.equal(red.result, "EXPECTED RED: current integration has no criteria-document links");
assert.equal(green.result, "PASS");
assert.equal(red.source.runtimeSourceCommit, integration);
assert.equal(red.source.branch, "feature/electrical-n06-current-reproof");
assert.equal(green.source.testedTipCommit, mergeCommit);
assert.equal(green.source.branch, "feature/electrical-n06-current-reproof");
assert.equal(red.runs.length, 3);
assert.equal(green.runs.length, 3);
assert.equal(red.runs.reduce((sum, run) => sum + run.checks.length, 0), 10);
assert.equal(green.runs.reduce((sum, run) => sum + run.checks.length, 0), 13);
assert.equal(red.screenshots.length, 8);
assert.equal(green.screenshots.length, 17);
assert.equal(red.browserErrors.length + green.browserErrors.length, 0);
assert.equal(red.failedResponses.length + green.failedResponses.length, 0);
assert.equal(red.requestFailures.length + green.requestFailures.length, 0);
assert.equal(red.expectedCancellations.length, 3);
assert.equal(green.expectedCancellations.length, 6);
for (const results of [red, green]) {
  for (const run of results.runs) {
    assert.ok(run.checks.every((check) => check.pass), `${run.viewport.name} checks pass`);
  }
  assert.equal(results.multiViewAudit.length, 2);
  for (const [device, width] of [["phone", 390], ["tablet", 820]]) {
    const frame = results.multiViewAudit.find((item) => item.device === device);
    assert.ok(frame, `${results.mode} contains MVA ${device}`);
    assert.equal(frame.access, "read-only");
    assert.equal(frame.hydrated, false);
    if (frame.bodyText !== undefined) {
      assert.match(frame.bodyText, /Project is currently open in another window \(Read-Only Mode\)/);
    }
    assert.equal(frame.scrollWidth, width);
  }
  for (const capture of results.screenshots) {
    const path = resolve(packageRoot, capture.file);
    const bytes = readFileSync(path);
    assert.equal(bytes.length, capture.bytes, `capture byte length: ${capture.file}`);
    assert.equal(hash(bytes), capture.sha256, `capture SHA-256: ${capture.file}`);
    assert.deepEqual([...bytes.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
    assert.equal(bytes.readUInt32BE(16), capture.width, `capture width: ${capture.file}`);
    assert.equal(bytes.readUInt32BE(20), capture.height, `capture height: ${capture.file}`);
    assert.deepEqual([capture.width, capture.height], [capture.viewport.width, capture.viewport.height]);
  }
}
const referencedImages = [...red.screenshots, ...green.screenshots].map((capture) => resolve(packageRoot, capture.file)).sort();
const actualImages = walk(scriptDir).filter((path) => path.toLowerCase().endsWith(".png")).sort();
assert.deepEqual(actualImages, referencedImages, "every retained H3 PNG is referenced by a results file");
assert.match(readFileSync(join(scriptDir, "capture-review.md"), "utf8"), /all 25 PNGs/);

const focused = readFileSync(join(scriptDir, "focused-tests.log"), "utf8");
assert.match(focused, /ℹ tests 102[\s\S]*ℹ pass 102[\s\S]*ℹ fail 0[\s\S]*EXIT_CODE=0/);
const source = readFileSync(join(scriptDir, "source-tests.log"), "utf8");
assert.equal((source.match(/^Source test batch /gm) ?? []).length, 15);
assert.equal(add([...source.matchAll(/ℹ tests (\d+)/g)].map((match) => ({ count: match[1] })), "count"), 5781);
assert.equal(add([...source.matchAll(/ℹ pass (\d+)/g)].map((match) => ({ count: match[1] })), "count"), 5780);
assert.equal(add([...source.matchAll(/ℹ skipped (\d+)/g)].map((match) => ({ count: match[1] })), "count"), 1);
assert.equal(add([...source.matchAll(/ℹ fail (\d+)/g)].map((match) => ({ count: match[1] })), "count"), 0);
assert.match(source, /EXIT_CODE=0/);
assert.match(readFileSync(join(scriptDir, "planning-tests.log"), "utf8"), /ℹ tests 34[\s\S]*ℹ pass 34[\s\S]*ℹ fail 0[\s\S]*EXIT_CODE=0/);
assert.match(readFileSync(join(scriptDir, "tsc-noEmit.log"), "utf8"), /EXIT_CODE=0/);
assert.match(readFileSync(join(scriptDir, "build.log"), "utf8"), /built[\s\S]*DATABASE_URL not set[\s\S]*EXIT_CODE=0/);
assert.match(readFileSync(join(scriptDir, "proof-expiry.log"), "utf8"), /20 verified rows: 20 current, 0 expired, 0 unpinned/);
assert.match(readFileSync(join(scriptDir, "proof-expiry-register.log"), "utf8"), /56 ticked rows outside the pricing-rows package: 56 current, 0 expired/);
assert.match(readFileSync(join(scriptDir, "source-restore-attempt2.log"), "utf8"), /SOURCE RESTORED BYTE-FOR-BYTE[\s\S]*EXIT_CODE=0/);
assert.equal(statSync(join(scriptDir, "vite-owner.json")).isFile(), true);

const report = {
  result: "PASS",
  branch: git(["branch", "--show-current"]),
  integration,
  mergeCommit,
  codePathsUnchangedFromPriorN06Pin: oldCodePin,
  sourceRestoreFiles: restore.files.length,
  browser: {
    expectedRedChecks: 10,
    expectedRedCaptures: red.screenshots.length,
    greenChecks: 13,
    greenCaptures: green.screenshots.length,
    allCapturesVerifiedByHashAndDimension: true,
    browserErrors: 0,
    failedResponses: 0,
    unexpectedRequestFailures: 0,
    MVAReadOnly: true,
    MVAFeatureRendered: false,
  },
  tests: { focused: 102, source: 5781, sourcePassed: 5780, sourceSkipped: 1, sourceFailed: 0, planning: 34 },
  gates: {
    typecheck: 0,
    localBuild: 0,
    tickedRowsOutsidePricingPackage: 56,
    expiredTickedRowsOutsidePricingPackage: 0,
  },
};
writeFileSync(join(scriptDir, "verification.json"), JSON.stringify(report, null, 2) + "\n", "ascii");
console.log(JSON.stringify(report, null, 2));
