import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const root = process.cwd();
const pkg = resolve(root, "proof/growth/2026-10-30-electrical-n10-wave29-reproof");
const pin = "7683fbe5d2223dae570a744277ac999d5ba56e5d";
const red = JSON.parse(readFileSync(resolve(pkg, "h1/browser/n10-red-wave29-r3.json"), "utf8"));
const green = JSON.parse(readFileSync(resolve(pkg, "h1/browser/n10-green-wave29-r1.json"), "utf8"));
const sha = bytes => createHash("sha256").update(bytes).digest("hex");

assert.equal(execFileSync("git", ["branch", "--show-current"], { cwd: root, encoding: "utf8" }).trim(), "feature/electrical-n10-wave29-reproof");
assert.equal(execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim(), pin);
assert.equal(red.result, "EXPECTED RED: the review parent has no N-10 telecommunications worksheet");
assert.equal(green.result, "PASS");
assert.equal(red.source.testedIntegrationPin, pin);
assert.equal(green.source.testedIntegrationPin, pin);
assert.equal(red.source.sourceFilesMatchPinnedBlobs, true);
assert.equal(green.source.sourceFilesMatchPinnedBlobs, true);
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
    for (const shot of run.screenshots) {
      const path = resolve(pkg, run.runDir, shot.file);
      const bytes = readFileSync(path);
      assert.equal(bytes.length, shot.bytes, label + " byte count " + shot.file);
      assert.equal(sha(bytes), shot.sha256, label + " SHA-256 " + shot.file);
      assert.deepEqual(dimensions(bytes), run.viewport, label + " PNG dimensions " + shot.file);
    }
  }
}
verifyReport(red, "expected red");
verifyReport(green, "green");

const restore = JSON.parse(readFileSync(resolve(pkg, "h1/current-source-restore-wave29-r3.json"), "utf8"));
assert.deepEqual(restore.changedTrackedPathsFromIntegration, []);
const electricalPaths = [
  "src/studio/industries/electrical/ElectricalDraftPanel.tsx",
  "src/studio/industries/electrical/ElectricalDraftResult.tsx",
  "src/studio/industries/electrical/electricalForm.ts",
  "src/studio/industries/electrical/electricalIssueText.ts",
  "src/studio/industries/industryDrafts.css",
];
assert.equal(execFileSync("git", ["diff", "--name-only", pin, "--", ...electricalPaths], { cwd: root, encoding: "utf8" }).trim(), "");
const testsLog = readFileSync(resolve(pkg, "tests/n10-focused-tests.log"), "utf8");
assert.match(testsLog, /tests\s+94/);
assert.match(testsLog, /pass\s+94/);
assert.match(testsLog, /fail\s+0/);
assert.equal(readFileSync(resolve(pkg, "tests/n10-focused-tests.exit"), "utf8").trim(), "0");
const desktopGreen = JSON.parse(readFileSync(resolve(pkg, green.runs[0].runDir, "browser-results.json"), "utf8"));
assert.equal(desktopGreen.receipts.filter(receipt => receipt.opcode === "screenshot").length, 7);
assert.ok(green.runs[0].screenshots.some(shot => shot.file === "06-mva-phone.png"));
assert.ok(green.runs[0].screenshots.some(shot => shot.file === "07-mva-tablet.png"));

console.log(JSON.stringify({
  verdict: "PASS",
  testedProductPin: pin,
  expectedRedOperations: red.runs.map(run => run.runner.completedOperations),
  greenOperations: green.runs.map(run => run.runner.completedOperations),
  expectedRedCaptures: red.screenshots.length,
  greenCaptures: green.screenshots.length,
  hashesAndDimensionsVerified: true,
  MVAFrameCaptures: ["phone", "tablet"],
  focusedTests: 94,
  productSourceDiff: 0,
}, null, 2));