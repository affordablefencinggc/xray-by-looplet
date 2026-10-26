import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const h2Dir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(h2Dir, "../../../..");
const h1Dir = path.join(root, "proof/growth/2026-10-26-n03-cable-sizing/h1");
const readText = (relative) => fs.readFileSync(path.join(root, relative), "utf8").replace(/^\uFEFF/, "");
const readJson = (relative) => JSON.parse(readText(relative));
const git = (args) => execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
const ancestor = (sha) => {
  assert.match(git(["rev-parse", "--verify", `${sha}^{commit}`]), /^[a-f0-9]{40}$/);
  execFileSync("git", ["merge-base", "--is-ancestor", sha, "HEAD"], { cwd: root, stdio: "ignore" });
};
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const pins = {
  review: "c65a5bcfd8963b149d6ae6c01cefc981be0dd226",
  code: [
    "20276449866fc12eb78fd88dfe368eae5e3f78e7",
    "725c4aa44f649f7417331d5fc9504675f0202589",
    "cdd461b931d7d165180d313a08c98ac1aaaadb42",
  ],
  testedTip: "af50fc457b0e9d9c084756f162ad7fc52de9c2f5",
  h1Evidence: "a7373498a6d9c5f91ec086b8ec835effb405b56d",
  h1Row: "fe48faa2effd35585673f8999484d5388b50bbc3",
  h1BaselineHelper: "b2e33f47513ede782e2cb05f6d0e85d8485e4fbd",
  h1ProofDocFix: "1844cea55c118d64c35d90a8e0d811890009e865",
  h2Gates: "c8fef3d6066cd94a68078b673c1c1ac6c82b3321",
};

ancestor(pins.review);
for (const sha of [...pins.code, pins.h1Evidence, pins.h1Row, pins.h1BaselineHelper, pins.h1ProofDocFix, pins.h2Gates]) ancestor(sha);
assert.equal(git(["show", "-s", "--format=%s", pins.review]), "review(N-03): assess supplied cable sizing gap # checkpoint: N-03-review");
assert.match(git(["show", "-s", "--format=%s", pins.code[0]]), /# checkpoint: N-03-h0$/);
assert.match(git(["show", "-s", "--format=%s", pins.code[1]]), /# checkpoint: N-03-h0-fix$/);
assert.match(git(["show", "-s", "--format=%s", pins.code[2]]), /# checkpoint: N-03-h0-layout$/);
assert.match(git(["show", "-s", "--format=%s", pins.h1Row]), /# checkpoint: N-03-h1$/);
assert.match(git(["show", "-s", "--format=%s", pins.h2Gates]), /# checkpoint: N-03-h2-gates$/);

const green = readJson("proof/growth/2026-10-26-n03-cable-sizing/h1/green-harness.json");
const red = readJson("proof/growth/2026-10-26-n03-cable-sizing/h1/red-harness.json");
for (const [name, run, mode] of [["green", green, "green"], ["red", red, "expect-red"]]) {
  assert.equal(run.result, "PASS", `${name} result`);
  assert.equal(run.mode, mode, `${name} mode`);
  assert.equal(run.source.testedTipCommit, pins.testedTip, `${name} tested tip`);
  assert.equal(run.source.h0Commit, pins.code[2], `${name} H0`);
  assert.deepEqual(run.source.h0CodeCommits, pins.code, `${name} H0 code set`);
  assert.equal(run.source.redBaselineCommit, pins.review, `${name} red baseline`);
  assert.equal(run.browserErrors.length, 0, `${name} browser errors`);
  assert.equal(run.runs.length, 2, `${name} viewport count`);
  for (const viewport of run.runs) {
    const desktop = viewport.viewport.name === "desktop-1280x800";
    assert.deepEqual(
      { width: viewport.viewport.width, height: viewport.viewport.height },
      desktop ? { width: 1280, height: 800 } : { width: 834, height: 1112 },
      `${name} viewport dimensions`,
    );
    assert.ok(viewport.checks.every((check) => check.pass), `${name} checks pass at ${viewport.viewport.name}`);
    for (const shot of viewport.screenshots) {
      const relative = path.posix.join(
        "proof/growth/2026-10-26-n03-cable-sizing/h1",
        mode === "green" ? "runs" : "runs-red",
        shot.file,
      );
      const bytes = fs.readFileSync(path.join(root, relative));
      assert.equal(bytes.subarray(0, 8).toString("hex"), "89504e470d0a1a0a", `${relative} PNG signature`);
      const screenshotWidth = bytes.readUInt32BE(16);
      const screenshotHeight = bytes.readUInt32BE(20);
      assert.ok(screenshotWidth > 0 && screenshotWidth <= viewport.viewport.width, `${relative} width bounds`);
      assert.ok(screenshotHeight > 0 && screenshotHeight <= viewport.viewport.height, `${relative} height bounds`);
      assert.equal(sha256(bytes), shot.sha256, `${relative} hash`);
      assert.ok(git(["ls-files", "--error-unmatch", relative]), `${relative} tracked`);
    }
  }
}
assert.deepEqual(green.runs.map((run) => run.checks.length), [8, 7]);
assert.deepEqual(green.runs.map((run) => run.screenshots.length), [3, 3]);
assert.deepEqual(red.runs.map((run) => run.checks.length), [2, 2]);
assert.deepEqual(red.runs.map((run) => run.screenshots.length), [1, 1]);
const desktop = green.runs[0];
const tablet = green.runs[1];
const desktopLayout = desktop.checks.find((check) => check.id === "desktop-table-fits-or-tablet-can-scroll");
const tabletLayout = tablet.checks.find((check) => check.id === "desktop-table-fits-or-tablet-can-scroll");
assert.equal(desktopLayout.wrapperWidth, desktopLayout.tableScrollWidth);
assert.equal(desktopLayout.scrollNoteDisplay, "none");
assert.equal(tabletLayout.scrollNoteDisplay, "block");
assert.ok(tabletLayout.tableScrollWidth > tabletLayout.wrapperWidth);
const selected = desktop.checks.find((check) => check.id === "selects-smallest-row-passing-capacity-and-drop-with-sources");
assert.equal(selected.sizeMm2, 4);
assert.equal(selected.deratedCapacityA, 33.75);
assert.equal(selected.currentMarginA, 14.75);
assert.equal(selected.dropV, 0.57);
assert.ok(Math.abs(selected.dropPercent - 0.24782608695652175) < 1e-12);
assert.equal(selected.phaseCount, "3");
assert.equal(selected.sourceAndEditionVisible, true);
const noMatch = desktop.checks.find((check) => check.id === "no-match-shows-independent-nearest-current-and-drop-rows");
assert.equal(noMatch.nearestCurrentSizeMm2, 2);
assert.equal(noMatch.nearestDropSizeMm2, 4);
const redDesktop = red.runs[0].checks.find((check) => check.id === "baseline-d-circuit-table-needs-horizontal-scroll");
assert.ok(redDesktop.tableScrollWidth > redDesktop.wrapperWidth);

const switchHelper = readText("proof/growth/2026-10-26-n03-cable-sizing/h1/switch-source.mjs");
for (const text of [pins.review, "ElectricalDraftPanel.tsx", "electricalForm.ts", "industryDrafts.css", "Use baseline or head."]) {
  assert.ok(switchHelper.includes(text), `baseline switch helper includes ${text}`);
}
const step = readText("proof/growth/2026-10-26-n03-cable-sizing/h1/steps/N-03.md");
for (const boundary of ["N-03 remains partial and unchecked", "no user-supplied cable table", "independently checked calculation", "qualified electrical review", "empty-draft layout result is unresolved"]) {
  assert.ok(step.includes(boundary), `H1 step records ${boundary}`);
}
for (const relative of ["proof/growth/2026-10-26-n03-cable-sizing/h1/steps/N-03.md", "proof/growth/2026-10-26-n03-cable-sizing/h1/switch-source.mjs"]) {
  const bytes = fs.readFileSync(path.join(root, relative));
  assert.equal([...bytes].some((byte) => byte > 127), false, `${relative} is ASCII`);
}
const rawCdpZip = fs.readFileSync(path.join(h1Dir, "fast-cdp-r3.zip"));
assert.equal(sha256(rawCdpZip), "fab377d9bc939a5e202586fa7e8d3ff405bde869f9a455a536b3f11a11e8a45e");

const sourceLog = readText("proof/growth/2026-10-26-n03-cable-sizing/h1/gates/src-tests.log");
assert.match(sourceLog, /^EXIT_CODE=0$/m);
assert.equal((sourceLog.match(/^Source test batch \d+:/gm) ?? []).length, 13);
const sumBatchMetric = (metric) => sourceLog
  .split(/\r?\n/)
  .filter((line) => line.startsWith(`\u2139 ${metric} `))
  .reduce((sum, line) => sum + Number(line.slice(`\u2139 ${metric} `.length)), 0);
assert.deepEqual(
  { tests: sumBatchMetric("tests"), pass: sumBatchMetric("pass"), fail: sumBatchMetric("fail"), skipped: sumBatchMetric("skipped") },
  { tests: 4318, pass: 4317, fail: 0, skipped: 1 },
);
const typecheckLog = readText("proof/growth/2026-10-26-n03-cable-sizing/h1/gates/typecheck.log");
assert.match(typecheckLog, /^EXIT_CODE=0$/m);
const planningLog = readText("proof/growth/2026-10-26-n03-cable-sizing/h1/gates/planning-tests.log");
assert.match(planningLog, /^\u2139 tests 34$/m);
assert.match(planningLog, /^\u2139 pass 34$/m);
assert.match(planningLog, /^\u2139 fail 0$/m);
assert.match(planningLog, /^EXIT_CODE=0$/m);

const build = readJson("proof/growth/2026-10-26-n03-cable-sizing/h2/web-build-cap.json");
assert.equal(build.schema, "xray.local-build-cpu-cap/v1");
assert.equal(build.host, "DANIELS");
assert.equal(build.sourceCommit, pins.h1Row);
assert.equal(build.command, "node scripts/with-app-env.mjs vite build");
assert.equal(build.cpuRateControl, "Windows Job Object hard cap");
assert.equal(build.hardCapPercent, 20);
assert.equal(build.cpuRateHundredthsOfPercent, 2000);
assert.equal(build.controlFlags, 5);
assert.equal(build.capReadBackBeforeResume, true);
assert.equal(build.activeJobProcessesAfterExit, 0);
assert.equal(build.exitCode, 0);
assert.ok(readText("proof/growth/2026-10-26-n03-cable-sizing/h2/web-build.stdout.log").includes("built in"));
const availabilityLog = readText("proof/growth/2026-10-26-n03-cable-sizing/h2/dans1-availability.log");
assert.match(availabilityLog, /exitCode=255/);
assert.match(availabilityLog, /Permission denied/);
const expiryLog = readText("proof/growth/2026-10-26-n03-cable-sizing/h2/proof-expiry.log");
assert.match(expiryLog, /^EXIT_CODE=0$/m);
assert.match(expiryLog, /15 verified rows: 15 current, 0 expired, 0 unpinned\. 43 partial rows with a pinned proof: 43 fresh, 0 stale/m);

const checklist = readText("PROFESSIONAL-A-Z-CHECKLIST.md");
const row = checklist.split(/\r?\n/).find((line) => line.startsWith("- [ ] **N-03 Cable sizing"));
assert.ok(row, "N-03 remains unchecked");
assert.match(row, /State: partial/);
const checkedRows = (checklist.match(/^- \[x\] \*\*[A-Z]{1,2}-\d{2}\b/gm) ?? []).length;
assert.equal(checkedRows, 57, "verified row count stays 57");
assert.match(git(["ls-files", "--error-unmatch", "public/industry-coverage/catalogue.json"]), /catalogue\.json$/);
execFileSync("git", ["diff", "--exit-code", "--", "PROFESSIONAL-A-Z-CHECKLIST.md", "public/industry-coverage/catalogue.json", "public/industry-coverage/index.html", "public/industry-coverage/requirements.csv"], { cwd: root, stdio: "ignore" });


console.log("N-03 H2 verification passed.");
console.log(`H0 review: ${pins.review}; H0 code: ${pins.code.join(", ")}.`);
console.log(`H1 browser evidence: ${pins.h1Evidence}; partial-row commit: ${pins.h1Row}; proof-helper commits: ${pins.h1BaselineHelper}, ${pins.h1ProofDocFix}.`);
console.log(`Browser proof tested merged tip ${pins.testedTip}: red 2/2 checks per viewport; green 8 desktop and 7 tablet checks; zero browser errors; eight inspected, hash-verified screenshots.`);
console.log("Merged-tip source suite: 13 batches, 4318 tests, 4317 passed, 0 failed, 1 skipped; typecheck exit 0; planning 34/34.");
console.log(`Local Vite production build: ${build.host}, 20 percent Windows Job Object hard cap, read back before resume, exit 0; no child processes remained.`);
console.log("DANS1 keyless SSH check was denied; the authorized local build fallback was used. Native build was not run because the change is web-source only.");
console.log("Proof expiry: 15 verified current, 43 partial fresh, 0 expired, 0 stale. N-03 remains unchecked and partial; verified count remains 57/375.");
console.log("Supplemental raw-CDP empty-draft desktop table-fit assertion failed at operation 14/22 and remains unresolved; populated-project Playwright fit passed at desktop and tablet.");
console.log(`Verification used H2 gate evidence commit ${pins.h2Gates}; build and freshness gates ran at H1 row commit ${pins.h1Row}.`);
