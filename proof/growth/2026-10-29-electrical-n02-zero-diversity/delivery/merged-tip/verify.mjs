import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";

const root = process.cwd();
const proof = "proof/growth/2026-10-29-electrical-n02-zero-diversity";
const delivery = join(proof, "delivery/merged-tip");
const integration = "51e2de37ea6f673bd87337d223a98fd49bdef172";
const reviewedTree = "c846282d81b31cf6bce567233c114cc52b48735e";
const codeCommit = "8adbbf907176fd3043b9d3c5a2b8d96afa32f10a";
const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
const read = (path) => readFileSync(resolve(root, path), "utf8");
const json = (path) => JSON.parse(read(path));
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const totals = (text, label) => [...text.matchAll(new RegExp(`ℹ ${label} (\\d+)`, "gu"))]
  .map((match) => Number(match[1]))
  .reduce((sum, value) => sum + value, 0);

assert.equal(git("branch", "--show-current"), "feature/electrical-n02-zero-diversity-factor");
for (const commit of [integration, reviewedTree, codeCommit]) {
  assert.equal(git("cat-file", "-t", commit), "commit", `${commit} exists`);
  execFileSync("git", ["merge-base", "--is-ancestor", commit, "HEAD"], { cwd: root });
}
assert.equal(git("merge-base", integration, reviewedTree), integration);
const protectedPaths = git("diff", "--name-only", integration, reviewedTree, "--", "PROFESSIONAL-A-Z-CHECKLIST.md", "proof/growth/2026-10-22-az-pricing-rows/rows.mjs", "scripts/src-test-files.json", "package.json", "package-lock.json", "planning/professional-coverage/validation.json");
assert.equal(protectedPaths, "", "register, coverage, test manifest and package files are unchanged from integration");

const red = json(join(proof, "h0/browser-expected-red-pinned/results.json"));
const green = json(join(delivery, "browser-green-clean/results.json"));
const phone = json(join(delivery, "phone-audit/results.json"));
assert.equal(red.verdict, "EXPECTED_RED");
assert.equal(red.productCodeCommit, "c81c9a84b3891defa976cb535394a8eb88288e02");
assert.equal(red.viewports.length, 2);
assert.equal(red.viewports.reduce((sum, viewport) => sum + viewport.checks.filter((check) => check.pass).length, 0), 2);
assert.equal(green.verdict, "PASS");
assert.equal(green.sourceCommit, reviewedTree);
assert.equal(green.trackedTreeClean, true);
assert.equal(green.syntheticOnly, true);
assert.equal(green.viewports.length, 2);
assert.equal(green.viewports.reduce((sum, viewport) => sum + viewport.checks.filter((check) => check.pass).length, 0), 6);
assert.deepEqual(green.browserErrors, []);
assert.deepEqual(green.httpErrors, []);
assert.equal(green.viewports[0].width, 1280);
assert.equal(green.viewports[0].height, 800);
assert.equal(green.viewports[1].width, 834);
assert.equal(green.viewports[1].height, 1112);
assert.match(green.viewports[0].checks[0].displayed, /Connected load 2 kW[\s\S]*Demand 0 kW/);
assert.match(green.viewports[0].checks[1].displayed, /Demand Unknown/);
assert.match(green.viewports[0].checks[2].displayed, /Demand 0 kW/);
assert.equal(green.viewports[0].multiViewAudit.readOnlyGuardVisible, true);
assert.equal(green.inputs.handCheck, "2 kW x 0 (explicit sourced factor) = 0 kW demand; with no factor supplied, demand is Unknown.");

let greenCaptures = 0;
for (const viewport of green.viewports) {
  for (const capture of viewport.screenshots) {
    const bytes = readFileSync(join(resolve(root, delivery, "browser-green-clean"), capture.path));
    assert.equal(sha256(bytes), capture.sha256, `${capture.path} hash`);
    assert.equal(bytes.readUInt32BE(16), capture.width, `${capture.path} width`);
    assert.equal(bytes.readUInt32BE(20), capture.height, `${capture.path} height`);
    greenCaptures += 1;
  }
}
assert.equal(greenCaptures, 7);

assert.equal(phone.verdict, "PASS");
assert.equal(phone.sourceCommit, reviewedTree);
assert.equal(phone.deviceFrame, "phone");
assert.equal(phone.phoneFrame.loaded, true);
assert.equal(phone.phoneFrame.viewportWidth, 390);
assert.equal(phone.phoneFrame.viewportHeight, 844);
assert.equal(phone.phoneFrame.readOnlyGuardVisible, true);
assert.deepEqual(phone.consoleErrors, []);
assert.deepEqual(phone.pageErrors, []);
assert.deepEqual(phone.httpErrors, []);
const phoneCapture = readFileSync(resolve(root, phone.capture.path));
assert.equal(sha256(phoneCapture), phone.capture.sha256);
assert.equal(phoneCapture.readUInt32BE(16), 1280);
assert.equal(phoneCapture.readUInt32BE(20), 800);

const focused = read(join(delivery, "n02-focused-tests.log"));
assert.match(focused, /ℹ tests 85[\s\S]*ℹ pass 85[\s\S]*ℹ fail 0[\s\S]*exit=0/);
const sourceTests = read(join(delivery, "run-src-tests.log"));
const sourceTotals = Object.fromEntries(["tests", "pass", "fail", "skipped"].map((label) => [label, totals(sourceTests, label)]));
assert.deepEqual(sourceTotals, { tests: 5391, pass: 5390, fail: 0, skipped: 1 });
assert.match(read(join(delivery, "tsc-noEmit.log")), /exit=0/);
assert.match(read(join(delivery, "planning-tests.log")), /ℹ tests 34[\s\S]*ℹ pass 34[\s\S]*ℹ fail 0[\s\S]*exit=0/);
const expiry = read(join(delivery, "proof-expiry-register.log"));
assert.match(expiry, /19 verified rows: 19 current, 0 expired/);
assert.match(expiry, /45 ticked rows outside[^\r\n]*45 current, 0 expired/);
assert.match(expiry, /exit=0/);
assert.match(read(join(delivery, "process-cleanup.log")), /all owned processes exited; port 8113 has no listener/);

const requestPath = join(proof, "review/jev-review-request-r6.json");
const receiptPath = join(proof, "review/jev-review-receipt-r6.json");
const requestBytes = readFileSync(resolve(root, requestPath));
const request = JSON.parse(requestBytes.toString("utf8"));
const receipt = json(receiptPath);
assert.equal(receipt.status, "response_received");
assert.equal(receipt.approved, true);
assert.equal(receipt.request_sha256, sha256(requestBytes));
assert.equal(request.state.reviewed_tip, reviewedTree);
assert.equal(request.state.integration_tip, integration);
assert.equal(request.state.proposed_delivery_content.replaceAll("\r\n", "\n"), read("codex-work/deliveries/feature-electrical-n02-zero-diversity-factor.md").replaceAll("\r\n", "\n"));
assert.equal(Object.values(receipt.response.answers).length, 5);
assert.equal(Object.values(receipt.response.answers).every((answer) => answer.choice === "approve"), true);
const lowestConfidence = Math.min(...Object.values(receipt.response.answers).map((answer) => answer.confidence));
assert.equal(lowestConfidence, 0.35);

process.stdout.write(`${JSON.stringify({
  verdict: "PASS",
  branch: git("branch", "--show-current"),
  integration,
  reviewedTree,
  codeCommit,
  expectedRedChecks: 2,
  greenChecks: 6,
  inspectedGreenCaptures: greenCaptures,
  phoneFrame: "390x844 Read-Only Mode; no interaction claim",
  sourceTests: sourceTotals,
  focusedTests: "85/85",
  planningTests: "34/34",
  typecheckExit: 0,
  tickedCurrent: "45/45",
  tickedExpired: 0,
  protectedPathsChanged: false,
  jevContentReview: { receipt: "r6", allChoices: "approve", lowestConfidence },
}, null, 2)}\n`);
