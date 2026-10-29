import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const root = process.cwd();
const pkg = resolve(root, "proof/growth/2026-10-30-electrical-n10-telecom-reproof");
const pin = "b614b730c6094de2b12fa9868b89c87b63eecc19";
const red = JSON.parse(readFileSync(resolve(pkg, "h1/browser/n10-red-b614-r2.json"), "utf8"));
const green = JSON.parse(readFileSync(resolve(pkg, "h1/browser/n10-green-b614-r4.json"), "utf8"));
const sha = bytes => createHash("sha256").update(bytes).digest("hex");

assert.equal(red.result, "EXPECTED RED: the review parent has no N-10 telecommunications worksheet");
assert.equal(green.result, "PASS");
assert.equal(red.source.testedIntegrationPin, pin);
assert.equal(green.source.testedIntegrationPin, pin);
assert.deepEqual(red.runs.map(run => run.runner.completedOperations), [17, 17]);
assert.deepEqual(green.runs.map(run => run.runner.completedOperations), [97, 88]);
assert.equal(red.screenshots.length, 2);
assert.equal(green.screenshots.length, 12);
assert.deepEqual(red.browserErrors, []);
assert.deepEqual(green.browserErrors, []);

function dimensions(bytes) {
  assert.equal(bytes.subarray(0, 8).toString("hex"), "89504e470d0a1a0a", "PNG signature");
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}
function verifyReport(report, label) {
  for (const run of report.runs) {
    const expected = run.viewport;
    for (const shot of run.screenshots) {
      const path = resolve(pkg, run.runDir, shot.file);
      const bytes = readFileSync(path);
      assert.equal(bytes.length, shot.bytes, label + " byte count " + shot.file);
      assert.equal(sha(bytes), shot.sha256, label + " SHA-256 " + shot.file);
      assert.deepEqual(dimensions(bytes), expected, label + " PNG dimensions " + shot.file);
    }
  }
}
verifyReport(red, "expected red");
verifyReport(green, "green");

const r3Path = resolve(pkg, "h1/runs-green-r3/desktop-1280x800/browser-results.json");
const r3 = JSON.parse(readFileSync(r3Path, "utf8"));
assert.equal(r3.verdict, "FAIL");
assert.equal(r3.completedOperations, 87);
assert.match(r3.error.message, /multi_view_audit iframe/);
assert.deepEqual(r3.browserErrors, []);
const rawLeaseShot = r3.screenshots.find(shot => shot.file === "failure-op-87-default.png");
assert.ok(rawLeaseShot, "failed MVA capture is recorded");
const redaction = JSON.parse(readFileSync(resolve(pkg, "h1/runs-green-r3/desktop-1280x800/capture-redaction.json"), "utf8"));
const redactedBytes = readFileSync(resolve(pkg, "h1/runs-green-r3/desktop-1280x800", redaction.redactedFile.split("/").at(-1)));
assert.equal(redaction.sourceRawSha256, rawLeaseShot.sha256);
assert.equal(redaction.sourceRawBytes, rawLeaseShot.bytes);
assert.equal(redaction.redactedSha256, sha(redactedBytes));
assert.equal(redaction.redactedBytes, redactedBytes.length);
assert.deepEqual(dimensions(redactedBytes), { width: 1280, height: 800 });

const mvaReceipt = green.runs[0].runDir;
const desktop = JSON.parse(readFileSync(resolve(pkg, mvaReceipt, "browser-results.json"), "utf8"));
const mvaReadOnly = desktop.receipts.find(receipt =>
  receipt.opcode === "eval" && receipt.value && receipt.value.readOnly === true);
assert.ok(mvaReadOnly, "MVA frame records the existing read-only workspace state");
assert.equal(mvaReadOnly.value.featureVisible, false);
assert.equal(desktop.receipts.filter(receipt => receipt.opcode === "screenshot").length, 7);
assert.equal(green.runs[1].runner.completedOperations, 88);

const testsLog = readFileSync(resolve(pkg, "tests/n10-focused-tests.log"), "utf8");
assert.match(testsLog, /tests\s+94/);
assert.match(testsLog, /pass\s+94/);
assert.match(testsLog, /fail\s+0/);
assert.equal(readFileSync(resolve(pkg, "tests/n10-focused-tests.exit"), "utf8"), "0");

const restored = JSON.parse(readFileSync(resolve(pkg, "h1/current-source-restore-r2.json"), "utf8"));
assert.deepEqual(restored.changedTrackedPathsFromIntegration, []);
assert.equal(execFileSync("git", [
  "diff", "--name-only", pin, "--",
  "src/studio/industries/electrical/ElectricalDraftPanel.tsx",
  "src/studio/industries/electrical/ElectricalDraftResult.tsx",
  "src/studio/industries/electrical/electricalForm.ts",
  "src/studio/industries/electrical/electricalIssueText.ts",
  "src/studio/industries/industryDrafts.css",
], { cwd: root, encoding: "utf8" }).trim(), "");

console.log(JSON.stringify({
  verdict: "PASS",
  sourcePin: pin,
  expectedRedScreenshots: red.screenshots.length,
  passingGreenScreenshots: green.screenshots.length,
  reviewedAttemptScreenshots: red.screenshots.length + green.screenshots.length + r3.screenshots.length,
  pngHashesAndDimensionsVerified: true,
  r3LeaseImageRedactionVerified: true,
  focusedTests: 94,
  productSourceDiff: 0,
}, null, 2));
