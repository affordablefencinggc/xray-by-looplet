import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = dirname(fileURLToPath(import.meta.url));
const packageRoot = resolve(scriptDir, "..");
const repoRoot = resolve(scriptDir, "../../../../");
const relative = (path) => resolve(packageRoot, path);
const readJson = (path) => JSON.parse(readFileSync(relative(path), "utf8"));
const readText = (path) => readFileSync(relative(path), "utf8");
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const git = (args) => execFileSync("git", args, { cwd: repoRoot, encoding: "utf8" }).trim();
const run = (args) => execFileSync(args[0], args.slice(1), { cwd: repoRoot, stdio: "ignore" });

const requestPath = "review/jev-review-request-r5.json";
const receiptPath = "review/jev-review-receipt-r5.json";
const requestBytes = readFileSync(relative(requestPath));
const request = JSON.parse(requestBytes.toString("utf8"));
const receipt = readJson(receiptPath);
const codeTip = request.state.code_commit;
const proofTip = request.state.proof_commit;
const branch = request.state.branch;

assert.equal(git(["branch", "--show-current"]), branch, "branch name matches reviewed request");
assert.equal(git(["cat-file", "-t", codeTip]), "commit", "code commit exists");
assert.equal(git(["cat-file", "-t", proofTip]), "commit", "proof commit exists");
run(["git", "merge-base", "--is-ancestor", codeTip, proofTip]);
run(["git", "merge-base", "--is-ancestor", proofTip, "HEAD"]);
run(["git", "diff", "--exit-code", codeTip, "HEAD", "--",
  "src/studio/industries/electrical/earthingCheck.ts",
  "src/studio/industries/electrical/earthingCheck.test.ts",
  "src/studio/industries/electrical/electricalForm.ts",
  "src/studio/industries/electrical/electricalForm.test.ts",
  "src/studio/industries/electrical/ElectricalDraftPanel.tsx",
  "src/studio/industries/electrical/ElectricalDraftResult.tsx",
  "src/studio/industries/electrical/electricalIssueText.ts",
  "src/studio/industries/electrical/electricalIssueText.test.ts"]);
run(["git", "diff", "--exit-code", request.state.integration_base, "HEAD", "--",
  "PROFESSIONAL-A-Z-CHECKLIST.md", "public/industry-coverage", "scripts/src-test-files.json"]);

const green = readJson("h1/green/results.json");
const red = readJson("h1/expected-red/results.json");
assert.equal(green.result, "PASS");
assert.equal(red.result, "EXPECTED RED: supplied criteria document is not marked reviewed");
for (const results of [green, red]) {
  assert.equal(results.source.branch, branch);
  assert.equal(results.source.testedTipCommit, codeTip);
  assert.equal(results.source.fileStatus, "");
  assert.equal(results.browserErrors.length, 0);
  assert.equal(results.failedResponses.length, 0);
  assert.equal(results.requestFailures.length, 0);
  assert.equal(results.expectedLocalAuth404s.length, 0);
  for (const viewport of results.runs) {
    assert.ok(viewport.checks.length > 0);
    assert.ok(viewport.checks.every((check) => check.pass), `${results.mode} ${viewport.viewport.name} has a failed check`);
  }
  for (const capture of results.screenshots) {
    const bytes = readFileSync(relative(capture.file));
    assert.equal(sha256(bytes), capture.sha256, `capture hash: ${capture.file}`);
    assert.equal(bytes.readUInt32BE(16), capture.width, `capture width: ${capture.file}`);
    assert.equal(bytes.readUInt32BE(20), capture.height, `capture height: ${capture.file}`);
    assert.equal(bytes.readUInt32BE(16), capture.viewport.width, `viewport width: ${capture.file}`);
    assert.equal(bytes.readUInt32BE(20), capture.viewport.height, `viewport height: ${capture.file}`);
  }
  for (const device of ["phone", "tablet"]) {
    const view = results.multiViewAudit.find((item) => item.device === device);
    assert.ok(view, `${results.mode} ${device} MVA evidence exists`);
    assert.equal(view.state, results.mode);
    assert.equal(view.scrollWidth, view.frameViewport.width, `${results.mode} ${device} has no horizontal overflow`);
    assert.equal(view.reviewStatus, results.syntheticFixture.reviewStatus === "not-reviewed" ? "not-reviewed" : "reviewed");
    assert.ok(view.blockedStorageWrites.length > 0, "MVA iframe storage write attempts are recorded and blocked");
    assert.ok(results.runs[0].checks.some((check) => check.id === "multi-view-audit-phone-and-tablet-frames-inspected-with-no-saved-form-change" && check.pass));
  }
}

assert.equal(green.runs[0].viewport.width, 1280);
assert.equal(green.runs[0].viewport.height, 800);
assert.equal(green.runs[1].viewport.width, 834);
assert.equal(green.runs[1].viewport.height, 1112);
assert.equal(red.runs[0].viewport.width, 1280);
assert.equal(red.runs[0].viewport.height, 800);
assert.equal(red.runs[1].viewport.width, 834);
assert.equal(red.runs[1].viewport.height, 1112);
assert.equal(green.screenshots.length, 10);
assert.equal(red.screenshots.length, 6);
assert.equal(green.runs.reduce((total, item) => total + item.checks.length, 0), 9);
assert.equal(red.runs.reduce((total, item) => total + item.checks.length, 0), 7);
assert.ok(red.runs.every((item) => item.checks.some((check) => check.id === "unreviewed-document-is-refused-for-conductor-and-test-point" && check.issues === 2)));
assert.equal(green.multiViewAudit.length, 2);
assert.equal(red.multiViewAudit.length, 2);

const redTests = readText("h0/criteria-links-red.log");
const greenTests = readText("h0/criteria-links-green.log");
const sourceTests = readText("h0/source-tests.log");
const planningTests = readText("h0/planning-tests.log");
const tsc = readText("h1/tsc-noEmit.log");
const expiry = readText("h1/proof-expiry.log");
const expiryRegister = readText("h1/proof-expiry-register.log");
assert.match(redTests, /EXIT_CODE=1/);
assert.match(greenTests, /ℹ tests 102[\s\S]*ℹ pass 102[\s\S]*ℹ fail 0[\s\S]*EXIT_CODE=0/);
assert.match(sourceTests, /EXIT_CODE=0/);
assert.match(planningTests, /pass 34[\s\S]*fail 0[\s\S]*EXIT_CODE=0/);
assert.match(tsc, /npx tsc --noEmit[\s\S]*EXIT_CODE=0/);
assert.match(expiry, /18 verified rows: 18 current, 0 expired/);
assert.match(expiry, /40 partial rows with a pinned proof: 2 fresh, 38 stale/);
assert.match(expiryRegister, /50 ticked rows outside the pricing-rows package: 50 current, 0 expired/);
assert.match(expiryRegister, /EXIT_CODE=0/);

assert.equal(receipt.status, "response_received");
assert.equal(receipt.approved, true);
assert.equal(receipt.request_sha256, sha256(requestBytes));
assert.deepEqual(receipt.request, request);
assert.ok(receipt.utc);
assert.ok(receipt.response.model);
const requiredAnswers = Object.keys(request.questions).sort();
assert.deepEqual(Object.keys(receipt.response.answers).sort(), requiredAnswers);
for (const answer of Object.values(receipt.response.answers)) {
  assert.equal(answer.type, "choice");
  assert.equal(answer.choice, "approve");
  assert.ok(answer.confidence >= 0 && answer.confidence <= 1);
}
const lowestConfidence = Math.min(...Object.values(receipt.response.answers).map((answer) => answer.confidence));

console.log(JSON.stringify({
  result: "PASS",
  branch,
  codeTip,
  proofTip,
  focusedTests: { red: "expected failure before implementation", green: 102 },
  browser: { greenChecks: 9, expectedRedChecks: 7, captures: green.screenshots.length + red.screenshots.length, capturesHashChecked: true, multiViewStates: 4 },
  expiry: { tickedRows: 50, expired: 0, verifiedRows: 18, partialRows: 40 },
  jevReceipt: { requestHashMatches: true, choices: "all approve", lowestConfidence },
  protectedChiefFilesUnchanged: true,
}, null, 2));
