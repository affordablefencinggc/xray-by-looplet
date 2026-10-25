import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const packageDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(packageDir, "../../..");
const h0Review = "54e84dabc51843b12611735e362e31f3410deadc";
const h0Code = "460041f49fb17a0cb43e2b2c0c3c2fe30950efbc";
const h0TestLog = "0a3cdb7d044fb038be41cb11532e36cec19ad77c";
const h1 = "f3cbb9dc805120f1922cf305b6aaa5ac161dc44f";
const baseline = "33a8f43c5a2a2509746b9cead1abc6ac14b872ef";
const integrationTip = "18572b27e770660e2fb61031e30dddfd90b86224";
const integrationMerge = "0fc221daa84c95a2a22c44afeea4fe6c8ae0780b";
const git = (...args) => execFileSync("git", args, { cwd: repoRoot, encoding: "utf8" }).trim();
const ancestor = (older, newer) => execFileSync("git", ["merge-base", "--is-ancestor", older, newer], { cwd: repoRoot, stdio: "ignore" });
const readText = path => readFileSync(path, "utf8");
const proofDir = packageDir;
const red = JSON.parse(readText(join(proofDir, "N-01-red.json")));
const green = JSON.parse(readText(join(proofDir, "N-01-green.json")));
const redTests = readText(join(proofDir, "h0/tests-red.log"));
const greenTests = readText(join(proofDir, "h0/tests-green-final.log"));
const step = readText(join(proofDir, "steps/N-01.md"));
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const expectedLabels = [
  "Way 1 on SB-2 - PMP-3",
  "Way not assigned - SPR-4",
  "Way 5 on SB-2 - X-9",
  "Ways MB-1 2, MB-1 3 - LGT-2",
  "Source - KITCHEN-RANGE-OV",
];
const redLabels = [
  "Way 1 ... - PMP-3",
  "Way no... - SPR-4",
  "Way 5 on... - X-9",
  "Ways M... - LGT-2",
  "... - KITCHEN-RANGE-OV",
];
const redIds = [
  "expected-red-way-label-pmp-3",
  "expected-red-way-label-spr-4",
  "expected-red-way-label-x-9",
  "expected-red-way-label-lgt-2",
  "expected-red-source-label-kitchen-range-ov",
  "long-way-label-keeps-ellipsis-id-and-full-title",
  "all-svg-labels-fit-measured-clips",
  "diagram-sideways-scroll-note-remains-visible",
  "page-width-does-not-overflow",
];
const greenIds = [
  "green-way-label-pmp-3",
  "green-way-label-spr-4",
  "green-way-label-x-9",
  "green-way-label-lgt-2",
  "green-source-label-kitchen-range-ov",
  "long-way-label-keeps-ellipsis-id-and-full-title",
  "all-svg-labels-fit-measured-clips",
  "diagram-sideways-scroll-note-remains-visible",
  "page-width-does-not-overflow",
];

for (const sha of [h0Review, h0Code, h0TestLog, h1, baseline, integrationTip, integrationMerge]) {
  assert.equal(git("rev-parse", sha + "^{commit}"), sha, "commit is present: " + sha);
}
assert.equal(git("log", "-1", "--format=%s", h0Review), "review(N-01): inspect label fit follow-up # checkpoint: N-01-review-label-fit");
assert.equal(git("log", "-1", "--format=%s", h0Code), "fix(N-01): fit long way labels with full ids # checkpoint: N-01-h0-r2");
assert.equal(git("log", "-1", "--format=%s", h0TestLog), "proof(N-01): record ASCII focused test logs # checkpoint: N-01-h0-r3");
assert.equal(git("log", "-1", "--format=%s", h1), "proof(N-01): record measured label fit proof # checkpoint: N-01-h1");
assert.equal(git("show", "-s", "--format=%P", integrationMerge).split(" ").length, 2, "integration merge has two parents");
ancestor(baseline, h0Code);
ancestor(h0Review, h0Code);
ancestor(h0Code, h0TestLog);
ancestor(h0TestLog, h1);
ancestor(h1, integrationMerge);
ancestor(integrationTip, integrationMerge);
ancestor(integrationMerge, git("rev-parse", "HEAD"));

assert.equal(red.schema, "xray.electrical.n01-label-fit/v1");
assert.equal(red.mode, "expect-red");
assert.equal(red.source.commit, baseline);
assert.equal(green.schema, red.schema);
assert.equal(green.mode, "green");
assert.equal(green.source.commit, h0Code);
assert.equal(green.result, "PASS");
assert.match(red.result, /^EXPECTED RED:/);
assert.match(redTests, /^# pass 8$/m);
assert.match(redTests, /^# fail 4$/m);
assert.match(greenTests, /^# pass 12$/m);
assert.match(greenTests, /^# fail 0$/m);
assert.ok(step.includes(h0Code), "step pins the corrected source commit");
assert.ok(step.includes("partial and unchecked"), "step keeps the row partial and unchecked");
assert.ok(step.includes("Jev review remains pending"), "step keeps Jev review pending");

function verifyRun(result, ids, expectedObservedLabels) {
  assert.equal(result.runs.length, viewports.length);
  for (let i = 0; i < viewports.length; i += 1) {
    const run = result.runs[i];
    assert.deepEqual(run.viewport, viewports[i]);
    assert.equal(run.checks.length, 9);
    assert.deepEqual(run.checks.map(check => check.id), ids);
    assert.ok(run.checks.every(check => check.pass), result.mode + " " + run.viewport.name + " has a failed check");
    assert.deepEqual(run.observations.labels.map(label => label.expected), expectedLabels);
    assert.deepEqual(run.observations.labels.map(label => label.observed), expectedObservedLabels);
    assert.equal(run.observations.measuredLabelCount, 27);
    assert.deepEqual(run.observations.overflowLabels, []);
    assert.equal(run.checks.find(check => check.id === "all-svg-labels-fit-measured-clips").checked, 27);
    const long = run.checks.find(check => check.id === "long-way-label-keeps-ellipsis-id-and-full-title").observed;
    assert.match(long.text, /\.{3}/);
    assert.match(long.text, / - LONG-1$/);
    assert.ok(long.title.includes("Way 4 on BOARD-WITH-AN-OVERLONG-SYNTHETIC-NAME - LONG-1"), "long label title retains full text and id");
    assert.equal(run.screenshots.length, 1);
    for (const shot of run.screenshots) {
      assert.deepEqual([shot.width, shot.height], [run.viewport.width, run.viewport.height]);
      const bytes = readFileSync(join(proofDir, shot.file));
      assert.equal(bytes.readUInt32BE(16), shot.width, shot.file + " width");
      assert.equal(bytes.readUInt32BE(20), shot.height, shot.file + " height");
      assert.equal(bytes.length, shot.bytes, shot.file + " byte count");
      assert.equal(createHash("sha256").update(bytes).digest("hex"), shot.sha256, shot.file + " hash");
    }
  }
  assert.deepEqual(result.browserErrors, []);
  assert.deepEqual(result.httpFailures, []);
}

verifyRun(red, redIds, redLabels);
verifyRun(green, greenIds, expectedLabels);
assert.equal(red.runs.reduce((sum, run) => sum + run.screenshots.length, 0) + green.runs.reduce((sum, run) => sum + run.screenshots.length, 0), 4);

const checklist = readText(join(repoRoot, "PROFESSIONAL-A-Z-CHECKLIST.md"));
const row = checklist.split(/\r?\n/).find(line => line.includes("**N-01 Single-line and circuit diagrams**"));
assert.ok(row, "N-01 checklist row exists");
assert.match(row, /^- \[ \] \*\*N-01/);
assert.match(row, /State: partial/);
const countdown = execFileSync(process.execPath, ["scripts/build-countdown.mjs"], { cwd: repoRoot, encoding: "utf8" });
assert.match(countdown, /57 verified/);
assert.match(countdown, /375 rows/);

const build = JSON.parse(readText(join(proofDir, "h2/build-process.json")));
assert.equal(build.schema, "xray.local-build-cap/v1");
assert.equal(build.host, "DANIELS");
assert.equal(build.sourceCommit, integrationMerge);
assert.equal(build.cpuCap.aggregatePercent, 20);
assert.equal(build.cpuCap.rate, 2000);
assert.equal(build.cpuCap.flags, 5);
assert.equal(build.cpuCap.mode, "Windows Job Object hard cap");
assert.equal(build.cpuCap.childAssignedWhileSuspended, true);
assert.equal(build.child.inCappedJob, true);
assert.equal(build.child.priority, "BelowNormal");
assert.equal(build.result.exitCode, 0);
assert.equal(build.result.descendantsDrained, true);
assert.match(readText(join(proofDir, "h2/web-build.stdout.log")), /built in/);
const buildWarnings = readText(join(proofDir, "h2/web-build.stderr.log"));
assert.match(buildWarnings, /INEFFECTIVE_DYNAMIC_IMPORT/);
assert.match(buildWarnings, /Some chunks are larger than 500 kB/);
assert.match(readText(join(proofDir, "h2/typecheck.log")), /PASS \(exit 0\)/);
const sourceTestRecord = readText(join(proofDir, "h2/src-tests.log"));
assert.match(sourceTestRecord, /Batches: 12/);
assert.match(sourceTestRecord, /Tests: 229/);
assert.match(sourceTestRecord, /Passed: 229/);
assert.match(sourceTestRecord, /Failed: 0/);
const planningTestRecord = readText(join(proofDir, "h2/planning-tests.log"));
assert.match(planningTestRecord, /Tests: 34/);
assert.match(planningTestRecord, /Passed: 34/);
assert.match(planningTestRecord, /Failed: 0/);
assert.match(readText(join(proofDir, "h2/proof-expiry.log")), /15 verified rows: 15 current, 0 expired, 0 unpinned/);
assert.match(readText(join(proofDir, "h2/proof-expiry.log")), /43 partial rows with a pinned proof: 43 fresh, 0 stale/);

function assertAsciiFiles(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      assertAsciiFiles(path);
    } else {
      const content = readFileSync(path);
      for (const byte of content) assert.ok(byte < 0x80, path + " must be ASCII");
    }
  }
}
assertAsciiFiles(join(proofDir, "h2"));

console.log("PASS: review, H0 code and tests, H1 proof, baseline, and merged integration commits are pinned");
console.log("PASS: red baseline shows over-shortening; green shows all five fitting labels whole");
console.log("PASS: both viewports have 9/9 checks, 27 measured labels, no overflow or browser/resource errors");
console.log("PASS: all four browser PNG dimensions, byte counts, and SHA-256 digests match");
console.log("PASS: N-01 stays unchecked and partial; verified count remains 57 of 375");
console.log("PASS: typecheck, 229 source tests, 34 planning tests, capped web build, and proof-expiry records match");
console.log("PASS: all H2 evidence files are ASCII");
