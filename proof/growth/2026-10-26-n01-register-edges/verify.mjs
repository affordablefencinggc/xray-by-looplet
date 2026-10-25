import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const packageDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(packageDir, "../../..");
const h0 = "cb3171a027fd14260e1c43fa8c584c75ff5821b1";
const h1 = "0ceb2ed31172dbe976882236bbea19ece0d05c1f";
const baseline = "53f10c61eda7ed338c01b1c332756dc4576b0aa2";
const integrationTip = "6aebc29bb07ab8201cb5e33fba5276db8eaa4b11";
const integrationMerge = "29f2899256921c24c25bb728a64b3b68b849ca7a";
const git = (...args) => execFileSync("git", args, { cwd: repoRoot, encoding: "utf8" }).trim();
const ancestor = (older, newer) => execFileSync("git", ["merge-base", "--is-ancestor", older, newer], { cwd: repoRoot, stdio: "ignore" });
const proofDir = join(packageDir, "h3");
const red = JSON.parse(readFileSync(join(proofDir, "N-01-red.json"), "utf8"));
const green = JSON.parse(readFileSync(join(proofDir, "N-01-green.json"), "utf8"));
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const redIds = [
  "synthetic-duplicate-candidate-survives-save-and-reload",
  "expected-red-saved-duplicate-row-cannot-adopt-schedule-id",
  "expected-red-enter-refusal-does-not-name-visible-previous-result",
  "expected-red-second-calculate-swallows-existing-refusal",
  "rename-onto-schedule-only-id-refused-without-changing-register",
  "tab-registry-duplicate-refusal-is-inline-and-scrolled-into-view",
  "click-away-empty-id-refusal-is-inline",
  "blur-case-only-collision-is-refused",
  "expected-red-case-only-recase-silently-reverts",
  "expected-red-blank-row-cannot-adopt-schedule-only-id",
  "expected-red-svg-labels-exceed-measured-clip-width",
  "long-label-and-detail-clipped-with-full-title",
  "expected-red-blank-first-row-mislabels-second-run-as-one",
  "no-page-width-overflow",
];
const greenIds = [
  "synthetic-duplicate-candidate-survives-save-and-reload",
  "saved-duplicate-row-adopts-same-board-schedule-id-without-changing-records",
  "enter-refusal-explains-previous-result-remains-visible",
  "second-calculate-repeats-refusal-reason-and-focuses-visible-status",
  "rename-onto-schedule-only-id-refused-without-changing-register",
  "tab-registry-duplicate-refusal-is-inline-and-scrolled-into-view",
  "click-away-empty-id-refusal-is-inline",
  "blur-case-only-collision-is-refused",
  "case-only-recase-updates-registry-load-and-way-ids",
  "blank-row-adopts-schedule-only-id-and-draws-linked-load",
  "svg-labels-fit-measured-clip-and-retain-ellipsis-and-id",
  "long-label-and-detail-clipped-with-full-title",
  "blank-first-row-keeps-second-run-visible-label",
  "no-page-width-overflow",
];

for (const sha of [h0, h1, baseline, integrationTip, integrationMerge]) {
  assert.equal(git("rev-parse", `${sha}^{commit}`), sha, `commit ${sha} is present`);
}
assert.equal(git("log", "-1", "--format=%s", h0), "fix(N-01): adopt schedule ids and retain visible validation # checkpoint: N-01-h0");
assert.equal(git("log", "-1", "--format=%s", h1), "proof(N-01): prove register adoption and refusal status # checkpoint: N-01-h1");
ancestor(baseline, h0);
ancestor(h0, h1);
ancestor(integrationTip, integrationMerge);
ancestor(integrationMerge, git("rev-parse", "HEAD"));

assert.equal(red.mode, "expect-red");
assert.equal(red.source.commit, baseline.slice(0, 8));
assert.equal(red.result, "EXPECTED RED: baseline fails adoption, sparse Run numbering, label fit, refusal status, and case-only re-case");
assert.equal(green.mode, "green");
assert.equal(green.source.commit, h0);
assert.equal(green.result, "PASS");

function verifyRun(result, expectedIds, screenshotsPerRun) {
  assert.equal(result.runs.length, viewports.length);
  for (let i = 0; i < viewports.length; i += 1) {
    const run = result.runs[i];
    assert.deepEqual(run.viewport, viewports[i]);
    assert.equal(run.checks.length, expectedIds.length);
    assert.deepEqual(run.checks.map(check => check.id), expectedIds);
    assert.ok(run.checks.every(check => check.pass), `${result.mode} ${run.viewport.name} has a failed check`);
    assert.equal(run.screenshots.length, screenshotsPerRun);
    for (const shot of run.screenshots) {
      assert.deepEqual([shot.width, shot.height], [run.viewport.width, run.viewport.height]);
      const bytes = readFileSync(join(proofDir, shot.file));
      assert.equal(bytes.readUInt32BE(16), shot.width, `${shot.file} width`);
      assert.equal(bytes.readUInt32BE(20), shot.height, `${shot.file} height`);
      assert.equal(createHash("sha256").update(bytes).digest("hex"), shot.sha256, `${shot.file} hash`);
    }
  }
  assert.deepEqual(result.browserErrors, []);
  assert.deepEqual(result.httpFailures, []);
}

verifyRun(red, redIds, 1);
verifyRun(green, greenIds, 3);
assert.equal(red.runs.reduce((sum, run) => sum + run.screenshots.length, 0) + green.runs.reduce((sum, run) => sum + run.screenshots.length, 0), 8);
const row = readFileSync(join(repoRoot, "PROFESSIONAL-A-Z-CHECKLIST.md"), "utf8")
  .split(/\r?\n/).find(line => line.includes("**N-01 Single-line and circuit diagrams**"));
assert.ok(row, "N-01 checklist row exists");
assert.match(row, /^- \[ \] \*\*N-01/);
assert.match(row, /State: partial/);
assert.match(row, /proof\/growth\/2026-10-26-n01-register-edges\/steps\/N-01\.md/);
const step = readFileSync(join(packageDir, "steps/N-01.md"), "utf8");
assert.ok(step.includes(h0), "step pins H0");
assert.ok(step.includes(h1), "step pins H1");
assert.ok(step.includes("29f2899256921c24c25bb728a64b3b68b849ca7a"), "step records integration merge");
const countdown = execFileSync(process.execPath, ["scripts/build-countdown.mjs"], { cwd: repoRoot, encoding: "utf8" });
assert.match(countdown, /56 verified/);
const log = readFileSync(join(packageDir, "h2/verification.log"), "utf8");
for (const marker of [
  `H0: ${h0}`,
  `H1: ${h1}`,
  `Integration tip: ${integrationTip}`,
  `Merge commit: ${integrationMerge}`,
  "TypeScript: PASS (exit 0)",
  "Source test suite: PASS (exit 0; 12 batches)",
  "Planning suite: PASS (34 passed, 0 failed)",
  "Production build: PASS (exit 0)",
  "Proof expiry: PASS (exit 0; 14 verified current, 0 expired, 0 unpinned;",
  "Countdown: PASS - 56 verified rows of 375; N-01 remains partial and unchecked",
  "Verifier: PASS (exit 0)",
]) assert.ok(log.includes(marker), `verification log has ${marker}`);

console.log(`PASS: H0 ${h0}`);
console.log(`PASS: H1 ${h1}`);
console.log("PASS: integration merge is included");
console.log("PASS: baseline red and green browser evidence, 14 checks per viewport");
console.log("PASS: eight screenshot hashes and PNG dimensions");
console.log("PASS: N-01 remains unchecked and partial; verified count remains 56");
console.log("PASS: post-merge gate record is complete");