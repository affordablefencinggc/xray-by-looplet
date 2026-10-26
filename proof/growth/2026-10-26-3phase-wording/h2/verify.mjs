import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const h2Dir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(h2Dir, "../../../..");
const h1Root = "proof/growth/2026-10-26-3phase-wording/h1";
const checks = [];
const pass = (name, condition) => { assert.ok(condition, name); checks.push(name); };
const readText = (relative) => fs.readFileSync(path.join(root, relative), "utf8").replace(/^\uFEFF/, "");
const readJson = (relative) => JSON.parse(readText(relative));
const git = (args) => execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
const ancestor = (sha) => {
  assert.match(git(["rev-parse", "--verify", `${sha}^{commit}`]), /^[a-f0-9]{40}$/);
  execFileSync("git", ["merge-base", "--is-ancestor", sha, "HEAD"], { cwd: root, stdio: "ignore" });
};
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const pins = {
  review: "fb934c816db70f8997ae0b0c70801e9971953246",
  h0: "1b9736a486f2a7128456fc3993481be2cfe73c24",
  h0b: "7a33b92dfbb2f2b25b3e2b06297a4d302bc41309",
  h1: "9106c27c8f783a14eb57cf7122cc464131208ea6",
  gates: "3f744b0d352b4f69e91b69141df200404f0c6abf",
  integration: "0887f1c9c79c9f7b84411dd6ec04edfec384508b",
};
for (const sha of Object.values(pins)) ancestor(sha);
pass("review, H0, H0b, H1, gate evidence, and integration commits are ancestors", true);
const subjects = [
  [pins.review, "review(N-07): inspect 3-phase unstated-way wording # checkpoint: N-07-3phase-review"],
  [pins.h0, "fix(N-07): explain records needed for 3-phase way check # checkpoint: N-07-h0"],
  [pins.h0b, "fix(N-07): state three-way option plainly # checkpoint: N-07-h0b"],
  [pins.h1, "proof(N-07): explain three-phase unknown-way records # checkpoint: N-07-h1"],
  [pins.gates, "proof(N-07): record three-phase gate results # checkpoint: N-07-h2-gates"],
];
for (const [sha, subject] of subjects) assert.equal(git(["show", "-s", "--format=%s", sha]), subject);
pass("checkpoint subjects match the review, code, H1, and H2 gate commits", true);
assert.equal(git(["branch", "--show-current"]), "feature/electrical-3phase-wording");
pass("branch is feature/electrical-3phase-wording", true);

const green = readJson(`${h1Root}/green-harness.json`);
const red = readJson(`${h1Root}/red-harness.json`);
for (const [mode, run, expectedResult] of [
  ["green", green, "PASS"],
  ["expect-red", red, "EXPECTED RED: baseline has no arrangement guidance"],
]) {
  assert.equal(run.schema, "xray.electrical.n07-three-phase-unknown-wording/v1");
  assert.equal(run.mode, mode);
  assert.equal(run.result, expectedResult);
  assert.equal(run.source.branch, "feature/electrical-3phase-wording");
  assert.equal(run.source.commit, pins.h0b);
  assert.equal(run.browserErrors.length, 0);
  assert.deepEqual(run.runs.map((item) => item.viewport.name), ["desktop-1280x800", "tablet-834x1112"]);
  assert.equal(run.runs.length, 2);
  for (const viewportRun of run.runs) {
    const viewport = viewportRun.viewport;
    assert.deepEqual([viewport.width, viewport.height], viewport.name === "desktop-1280x800" ? [1280, 800] : [834, 1112]);
    assert.equal(viewportRun.checks.length, 6);
    assert.ok(viewportRun.checks.every((item) => item.pass));
    assert.equal(viewportRun.checks.filter((item) => item.id === (mode === "green" ? "3-phase-arrangement-guidance-visible" : "baseline-lacks-arrangement-guidance")).length, 2);
    assert.equal(viewportRun.screenshots.length, 2);
    for (const shot of viewportRun.screenshots) {
      const relative = path.posix.join("proof/growth/2026-10-26-3phase-wording/h1", shot.file);
      const bytes = fs.readFileSync(path.join(root, relative));
      assert.equal(bytes.subarray(0, 8).toString("hex"), "89504e470d0a1a0a", `${relative} PNG signature`);
      assert.deepEqual([bytes.readUInt32BE(16), bytes.readUInt32BE(20)], [viewport.width, viewport.height], `${relative} dimensions`);
      assert.equal(bytes.length, shot.bytes, `${relative} byte length`);
      assert.equal(sha256(bytes), shot.sha256, `${relative} SHA-256`);
      assert.ok(git(["ls-files", "--error-unmatch", relative]), `${relative} is tracked`);
    }
  }
}
pass("expected-red and green browser runs pass six checks at desktop and tablet with zero browser errors", true);
pass("all eight red and green screenshots are tracked, hash-valid, and at their recorded viewport dimensions", true);
const greenGuidance = green.runs.flatMap((run) => run.checks).find((item) => item.id === "3-phase-arrangement-guidance-visible");
assert.ok(greenGuidance.visibleSentence.includes("record three ways, one each for L1, L2 and L3"));
assert.ok(greenGuidance.visibleSentence.includes("identify the 3-pole device"));
assert.ok(greenGuidance.visibleSentence.toLowerCase().includes("the supplied records do not show which arrangement applies"));
const redGuidance = red.runs.flatMap((run) => run.checks).find((item) => item.id === "baseline-lacks-arrangement-guidance");
assert.ok(!redGuidance.visibleSentence.includes("record three ways"));
pass("green wording explains both record options and uncertainty; red baseline lacks that guidance", true);

const harness = readText(`${h1Root}/three-phase-wording.mjs`);
const guard = harness.indexOf("await context.addInitScript");
const navigation = harness.indexOf("await page.goto");
assert.ok(guard >= 0 && navigation > guard);
assert.ok(harness.includes("Pointer lock is off in automated runs"));
pass("H1 harness installs the pointer-lock guard before page navigation", true);
const switcher = readText(`${h1Root}/switch-source.mjs`);
for (const item of ["fb934c81", "circuitBoardJoin.ts", "circuitBoardJoin.test.ts", "ElectricalDraftResult.tsx", "--worktree"]) assert.ok(switcher.includes(item));
assert.ok(!switcher.includes("--staged"));
pass("red-baseline helper restores only the three owned source paths without index changes", true);

const stepPath = `${h1Root}/steps/N-07.md`;
const step = readText(stepPath);
for (const boundary of ["N-07 remains partial and unchecked", "record three ways", "3-pole-device alternative", "No real board schedule", "qualified electrical review"]) assert.ok(step.toLowerCase().includes(boundary.toLowerCase()));
const stepBytes = fs.readFileSync(path.join(root, stepPath));
assert.equal([...stepBytes].some((byte) => byte > 127), false);
pass("N-07 step records acceptance, proof, limits, and remains ASCII", true);
for (const relative of [stepPath, `${h1Root}/three-phase-wording.mjs`, `${h1Root}/switch-source.mjs`]) assert.ok(git(["ls-files", "--error-unmatch", relative]));
pass("N-07 step and H1 harness files are tracked", true);

const h0Red = readText("proof/growth/2026-10-26-3phase-wording/h0/red-phase-wording.log");
const h0bRed = readText("proof/growth/2026-10-26-3phase-wording/h0/red-wording-refinement.log");
const h0Green = readText("proof/growth/2026-10-26-3phase-wording/h0/green-circuitBoardJoin.log");
const h0bGreen = readText("proof/growth/2026-10-26-3phase-wording/h0/green-wording-refinement.log");
assert.ok(h0Red.includes("ERR_ASSERTION"));
assert.ok(h0bRed.includes("ERR_ASSERTION"));
assert.match(h0Green, /\u2139 pass 10/);
assert.match(h0bGreen, /\u2139 pass 10/);
pass("H0 and H0b both have expected red-first failures followed by 10/10 focused passes", true);

const sourceLog = readText("proof/growth/2026-10-26-3phase-wording/h2/src-tests.log");
const sumMetric = (metric) => [...sourceLog.matchAll(new RegExp(`^\\u2139 ${metric} (\\d+)$`, "gm"))].reduce((sum, item) => sum + Number(item[1]), 0);
assert.deepEqual({ tests: sumMetric("tests"), pass: sumMetric("pass"), fail: sumMetric("fail"), skipped: sumMetric("skipped") }, { tests: 4324, pass: 4323, fail: 0, skipped: 1 });
assert.match(sourceLog, /^EXIT_CODE=0$/m);
pass("merged-tip source suite passes 4323 of 4324 tests with one skip and no failures", true);
assert.match(readText("proof/growth/2026-10-26-3phase-wording/h2/typecheck.log"), /^EXIT_CODE=0$/m);
pass("merged-tip TypeScript check exits zero", true);
const planning = readText("proof/growth/2026-10-26-3phase-wording/h2/planning-tests.log");
assert.match(planning, /^\u2139 tests 34$/m);
assert.match(planning, /^\u2139 pass 34$/m);
assert.match(planning, /^\u2139 fail 0$/m);
assert.match(planning, /^EXIT_CODE=0$/m);
pass("planning suites pass 34/34", true);

const build = readJson("proof/growth/2026-10-26-3phase-wording/h2/web-build-cap.json");
assert.equal(build.schema, "xray.local-build-cpu-cap/v1");
assert.equal(build.host, "DANIELS");
assert.equal(build.sourceCommit, pins.h1);
assert.equal(build.command, "node scripts/with-app-env.mjs vite build");
assert.equal(build.cpuRateControl, "Windows Job Object hard cap");
assert.equal(build.hardCapPercent, 20);
assert.equal(build.cpuRateHundredthsOfPercent, 2000);
assert.equal(build.controlFlags, 5);
assert.equal(build.capReadBackBeforeResume, true);
assert.equal(build.activeJobProcessesAfterExit, 0);
assert.equal(build.exitCode, 0);
assert.ok(readText("proof/growth/2026-10-26-3phase-wording/h2/web-build.stdout.log").includes("built in"));
const buildStderr = readText("proof/growth/2026-10-26-3phase-wording/h2/web-build.stderr.log");
assert.ok(buildStderr.includes("INEFFECTIVE_DYNAMIC_IMPORT"));
assert.ok(buildStderr.includes("DEP0190"));
assert.ok(readText("proof/growth/2026-10-26-3phase-wording/h2/web-build-stderr-normalization.log").includes("trailing spaces only"));
pass("production Vite build exits zero under a read-back 20 percent hard cap; warnings and log normalization are recorded", true);
const dans1 = readText("proof/growth/2026-10-26-3phase-wording/h2/dans1-availability.log");
assert.match(dans1, /exitCode=255/);
assert.match(dans1, /Permission denied/);
pass("DANS1 worker access was checked and denied before authorized local fallback", true);

const expiry = readText("proof/growth/2026-10-26-3phase-wording/h2/proof-expiry.log");
assert.match(expiry, /15 verified rows: 15 current, 0 expired, 0 unpinned/);
assert.match(expiry, /43 partial rows with a pinned proof: 43 fresh, 0 stale/);
assert.match(expiry, /^EXIT_CODE=0$/m);
pass("proof-expiry reports 15 current verified rows, 43 fresh partial rows, and zero stale", true);
const coverage = readText("proof/growth/2026-10-26-3phase-wording/h2/generated-coverage.log");
assert.ok(coverage.includes("generatedCoverageDiff=clean"));
execFileSync("git", ["diff", "--exit-code", "--", "PROFESSIONAL-A-Z-CHECKLIST.md", "public/industry-coverage/catalogue.json", "public/industry-coverage/index.html", "public/industry-coverage/requirements.csv"], { cwd: root, stdio: "ignore" });
pass("coverage outputs regenerate without a diff", true);
const integrationLog = readText("proof/growth/2026-10-26-3phase-wording/h2/integration-merge.log");
assert.ok(integrationLog.includes(pins.integration));
assert.ok(integrationLog.includes("ancestorExitCode=0"));
pass("latest integration tip 0887f1c9 is an ancestor of the verified branch", true);

const checklist = readText("PROFESSIONAL-A-Z-CHECKLIST.md");
const row = checklist.split(/\r?\n/).find((line) => line.startsWith("- [ ] **N-07 Panel and switchboard schedules"));
assert.ok(row);
assert.match(row, /State: partial/);
assert.equal((checklist.match(/^- \[x\] \*\*[A-Z]{1,2}-\d{2}\b/gm) ?? []).length, 57);
pass("N-07 remains unchecked and partial; verified count is 57 of 375", true);
const countdown = execFileSync("node", ["scripts/build-countdown.mjs"], { cwd: root, encoding: "utf8" });
assert.match(countdown, /57 verified/);
pass("countdown agrees with the 57 verified rows", true);

console.log(`N-07 H2 verification passed ${checks.length}/${checks.length} checks.`);
console.log(`Review: ${pins.review}; H0: ${pins.h0}, ${pins.h0b}; H1: ${pins.h1}; gate evidence: ${pins.gates}.`);
console.log("Browser proof: expected red and green each pass six checks at 1280x800 and 834x1112; eight tracked screenshots are hash-verified; zero browser errors.");
console.log("Gates: source 4324 tests / 4323 passed / 0 failed / 1 skipped; typecheck exit 0; planning 34/34; production build exit 0 under a read-back 20 percent CPU cap.");
console.log("Freshness: 15 verified current, 43 partial fresh, 0 expired, 0 stale. Coverage generation is clean; N-07 remains unchecked and partial; verified count is 57/375.");
console.log(`Verified integration ancestor ${pins.integration}; H2 gate evidence commit ${pins.gates}.`);
