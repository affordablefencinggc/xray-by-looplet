import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const packageDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(packageDir, "../../..");
const h0 = "d5367e6eb00b8d8da7d0ce6115ee817e9a8a372f";
const h1 = "53f10c61eda7ed338c01b1c332756dc4576b0aa2";
const baseline = "fe76d7cfc22e8141fd3e75c485dce94f6ec1d857";
const git = (...args) => execFileSync("git", args, { cwd: repoRoot, encoding: "utf8" }).trim();
const runRoot = join(packageDir, "h1");
const red = JSON.parse(readFileSync(join(runRoot, "N-01-red.json"), "utf8"));
const green = JSON.parse(readFileSync(join(runRoot, "N-01-green.json"), "utf8"));
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const greenIds = [
  "synthetic-duplicate-candidate-survives-save-and-reload",
  "saved-json-duplicate-refusal-is-inline-and-visible",
  "schedule-only-id-refused-without-changing-register",
  "tab-refusal-is-inline-and-scrolled-into-view",
  "click-away-empty-id-refusal-is-inline",
  "blur-case-only-collision-is-refused",
  "enter-new-row-schedule-collision-is-refused",
  "long-label-and-detail-clipped-with-full-title",
  "run-2-error-uses-visible-field-label",
  "no-page-width-overflow",
];
const redIds = [
  "synthetic-duplicate-candidate-survives-save-and-reload",
  "expected-red-saved-json-duplicate-refusal-is-offscreen",
  "expected-red-schedule-only-id-is-accepted",
  "expected-red-registry-refusal-is-offscreen",
  "expected-red-empty-id-refusal-is-offscreen-after-click",
  "expected-red-case-only-collision-is-accepted",
  "expected-red-new-row-schedule-collision-is-accepted",
  "expected-red-long-label-has-no-node-clip",
  "expected-red-run-2-error-uses-legacy-prefix",
  "no-page-width-overflow",
];

assert.equal(git("rev-parse", `${h0}^{commit}`), h0, "H0 commit is present");
assert.equal(git("rev-parse", `${h1}^{commit}`), h1, "H1 commit is present");
execFileSync("git", ["merge-base", "--is-ancestor", h0, h1], { cwd: repoRoot, stdio: "ignore" });
assert.equal(red.mode, "expect-red");
assert.equal(red.source.commit, baseline);
assert.equal(red.result, "EXPECTED RED: baseline accepts schedule id collisions and leaves rename notices offscreen");
assert.equal(green.mode, "green");
assert.equal(green.source.commit, h0);
assert.equal(green.result, "PASS");

function verifyRun(result, expectedIds) {
  assert.equal(result.runs.length, viewports.length);
  for (let i = 0; i < viewports.length; i += 1) {
    const run = result.runs[i];
    assert.deepEqual(run.viewport, viewports[i]);
    assert.equal(run.checks.length, 10);
    assert.deepEqual(run.checks.map(check => check.id), expectedIds);
    assert.ok(run.checks.every(check => check.pass), `${result.mode} ${run.viewport.name} has a failed check`);
    assert.equal(run.screenshots.length, 4);
    for (const shot of run.screenshots) {
      assert.deepEqual([shot.width, shot.height], [run.viewport.width, run.viewport.height]);
      const bytes = readFileSync(join(runRoot, shot.file));
      assert.equal(bytes.readUInt32BE(16), shot.width, `${shot.file} width`);
      assert.equal(bytes.readUInt32BE(20), shot.height, `${shot.file} height`);
      assert.equal(createHash("sha256").update(bytes).digest("hex"), shot.sha256, `${shot.file} hash`);
    }
  }
  assert.deepEqual(result.browserErrors, []);
  assert.deepEqual(result.httpFailures, []);
}

verifyRun(red, redIds);
verifyRun(green, greenIds);
const row = readFileSync(join(repoRoot, "PROFESSIONAL-A-Z-CHECKLIST.md"), "utf8")
  .split(/\r?\n/).find(line => line.includes("**N-01 Single-line and circuit diagrams**"));
assert.ok(row, "N-01 checklist row exists");
assert.match(row, /^- \[ \] \*\*N-01/);
assert.match(row, /State: partial/);
assert.match(row, /proof\/growth\/2026-10-26-n01-register-edges\/steps\/N-01\.md/);
const countdown = execFileSync(process.execPath, ["scripts/build-countdown.mjs"], { cwd: repoRoot, encoding: "utf8" });
assert.match(countdown, /56 verified/);
const log = readFileSync(join(packageDir, "h2/verification.log"), "utf8");
for (const marker of [
  `H0: ${h0}`,
  `H1: ${h1}`,
  "TypeScript: PASS (exit 0)",
  "Source test suite: PASS (exit 0)",
  "Planning suite: PASS (34 passed, 0 failed)",
  "Production build: PASS (exit 0)",
  "Proof expiry: PASS (exit 0; 0 expired; 0 unpinned)",
]) assert.ok(log.includes(marker), `verification log has ${marker}`);

console.log(`PASS: H0 ${h0}`);
console.log(`PASS: H1 ${h1}`);
console.log("PASS: baseline red and green browser evidence, 10 checks per viewport");
console.log("PASS: 16 screenshot hashes and PNG dimensions");
console.log("PASS: N-01 remains unchecked and partial; verified count remains 56");
console.log("PASS: verification log records all required gates");