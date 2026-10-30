import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync, statSync } from "node:fs";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../../../..");
const packageRoot = path.resolve(here, "..");
const codePin = "7ffa125d3ef542b6fa724e1fe6419f0ed91a7561";
const expectedBranch = "feature/electrical-n07-panel-schedule-reproof";
const failures = [];
const checks = [];
function pass(name) { checks.push(name); }
function insist(condition, name) { if (!condition) throw new Error(`FAIL ${name}`); pass(name); }
function json(relative) { return JSON.parse(readFileSync(path.join(here, relative), "utf8")); }
function text(relative) { return readFileSync(path.join(here, relative), "utf8"); }
function sha(bytes) { return createHash("sha256").update(bytes).digest("hex"); }
function git(args) { return execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim(); }
function exitCode(relative) { return Number(text(relative).trim()); }
function pngInfo(relative) {
  const bytes = readFileSync(path.join(here, relative));
  assert(bytes.length >= 24 && bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10])), `PNG signature ${relative}`);
  return { bytes: bytes.length, width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20), sha256: sha(bytes) };
}
function scanPngs(dir) {
  return readdirSync(dir).flatMap((entry) => {
    const full = path.join(dir, entry);
    return statSync(full).isDirectory() ? scanPngs(full) : (entry.toLowerCase().endsWith(".png") ? [full] : []);
  });
}
function checkRuns(manifest, counts, names) {
  insist(Array.isArray(manifest.runs) && manifest.runs.length === 2, `${names}: two viewport runs`);
  for (let index = 0; index < 2; index += 1) {
    const run = manifest.runs[index];
    insist(run.name === names[index], `${names[index]} present`);
    insist(run.viewport.width === (index === 0 ? 1280 : 834) && run.viewport.height === (index === 0 ? 800 : 1112), `${run.name} dimensions`);
    insist(run.checks.length === counts && run.checks.every((check) => check.pass === true), `${run.name} checks ${counts}/${counts}`);
  }
}
function summarizeTests(relative) {
  const source = text(relative);
  const values = (kind) => [...source.matchAll(new RegExp(String.fromCodePoint(0x2139) + " " + kind + " (\\d+)", "g"))].map((match) => Number(match[1]));
  const tests = values("tests");
  const passCount = values("pass");
  const failCount = values("fail");
  const skipCount = values("skipped");
  return {
    batches: tests.length,
    tests: tests.reduce((sum, value) => sum + value, 0),
    pass: passCount.reduce((sum, value) => sum + value, 0),
    fail: failCount.reduce((sum, value) => sum + value, 0),
    skipped: skipCount.reduce((sum, value) => sum + value, 0),
    detailCountsAligned: tests.length === passCount.length && tests.length === failCount.length && tests.length === skipCount.length,
  };
}

const head = git(["rev-parse", "HEAD"]);
insist(git(["branch", "--show-current"]) === expectedBranch, "feature branch name");
insist(git(["merge-base", "HEAD", codePin]) === codePin, "merge base equals wave-28 source pin");
const browserCheckout = json("green-harness.json").source.checkoutCommit;
insist(git(["merge-base", "HEAD", browserCheckout]) === browserCheckout, "proof branch descends from recorded browser checkout");
insist(git(["diff", "--quiet", codePin, "HEAD", "--", "PROFESSIONAL-A-Z-CHECKLIST.md", "public/industry-coverage", "scripts/src-test-files.json", "proof/master-plan.json"]) === "", "chief-owned register, coverage, manifest and master-plan files unchanged");
const changedPaths = git(["diff", "--name-only", codePin, "HEAD"]).split(/\r?\n/).filter(Boolean);
insist(changedPaths.every((name) => name.startsWith("proof/growth/2026-10-30-electrical-n07-panel-schedule-reproof/") || name === "walkthrough.md" || name === "codex-work/deliveries/feature-electrical-n07-panel-schedule-reproof.md"), "branch changes stay in claimed proof and handoff paths");
const schedule = json("browser/green.json");
insist(schedule.testedCodeCommit === codePin && schedule.source.runtimeSourceCommit === codePin, "browser runtime tested at integration code pin");
for (const [file, expectedHash] of Object.entries(schedule.source.runtimeFileSha256)) {
  insist(sha(readFileSync(path.join(root, file))) === expectedHash, `runtime source hash ${file}`);
}

const redFirst = json("red-first-results.json");
insist(redFirst.unitExitCode === 1 && redFirst.browserExitCode === 0 && redFirst.unitFailureExpected && redFirst.browserExpectedRedAssertionsPassed && redFirst.sourceRestored, "red-first mutation produced expected unit red and browser pass");
insist(redFirst.originalSha256 === redFirst.restoredSha256 && redFirst.mutatedSha256 !== redFirst.originalSha256, "red-first mutation restored exact source bytes");
insist(exitCode("phase-guidance-red-unit.exit.txt") === 1 && exitCode("phase-guidance-red-browser.exit.txt") === 0, "red-first exit codes recorded");
const redUnit = summarizeTests("phase-guidance-red-unit.log");
insist(redUnit.tests === 10 && redUnit.pass === 9 && redUnit.fail === 1 && redUnit.skipped === 0, "red-first unit is 9 pass and one expected fail");
const red = json("red-harness.json");
insist(String(red.result).includes("EXPECTED RED") && red.browserErrors.length === 0, "expected-red browser receipt clean");
checkRuns(red, 6, ["desktop-1280x800", "tablet-834x1112"]);
const wording = json("green-harness.json");
insist(wording.mode === "green" && wording.result === "PASS" && wording.browserErrors.length === 0, "green guidance receipt clean");
checkRuns(wording, 6, ["desktop-1280x800", "tablet-834x1112"]);
insist(schedule.result === "PASS" && schedule.browserErrors.length === 0, "green panel schedule receipt clean");
checkRuns(schedule, 8, ["desktop-1280x800", "tablet-834x1112"]);
insist(schedule.networkDiagnostics.length === 4 && schedule.networkDiagnostics.every((item) => item.includes("/api/pricing-research net::ERR_ABORTED")), "only four expected navigation-cancelled pricing requests recorded");
insist(schedule.mvaAudit.length === 2 && schedule.mvaAudit.every((entry) => entry.readOnlyLease && entry.savedScheduleRows === null && entry.calculatedResultVisible === false), "MVA phone and tablet limits are explicit read-only lease results");

const fixture = text("browser/phase-schedule.mjs");
for (const row of [
  "C1,DB-1,1,9,,L1,L1,CB-SYN-1,37,SYNTHETIC TEST TABLE - not a standard,SYNTH-REV-A",
  "C2,DB-1,2,3,,L2,L2,,,,",
  "C3,DB-1,3,6,,3-phase,not stated,,,,",
  "C4,DB-1,4,1,,L3,L3,,,,",
]) insist(fixture.includes(`  "${row}"`), `fixture row ${row.slice(0, 2)}`);
const phaseKw = [9 + 6 / 3, 3 + 6 / 3, 1 + 6 / 3];
const imbalance = ((Math.max(...phaseKw) - Math.min(...phaseKw)) / Math.max(...phaseKw)) * 100;
insist(phaseKw.join(",") === "11,5,3" && 9 + 3 + 6 + 1 === 19 && Math.round(imbalance * 10) / 10 === 72.7, "hand arithmetic 19 kW, phases 11/5/3 kW, imbalance 72.7 percent");
const scheduleText = schedule.runs[0].checks.find((check) => check.id === "phase-card-values-and-no-horizontal-scroll").text;
const boardText = schedule.runs[0].checks.find((check) => check.id === "board-way-equipment-sources-and-no-horizontal-scroll").boardText;
const unknownDetails = schedule.runs[0].checks.find((check) => check.id === "phase-unknown-is-explicit-and-named").details;
insist(scheduleText.includes("19 kW") && scheduleText.includes("L1 connected 11 kW") && scheduleText.includes("L2 connected 5 kW") && scheduleText.includes("L3 connected 3 kW") && scheduleText.includes("72.7%") && scheduleText.includes("20%"), "displayed arithmetic matches fixture");
insist(boardText.includes("Total ways 6 Used 4 Spare 2 Spare way numbers 5, 6"), "displayed way counts match fixture");
insist(unknownDetails.includes("C3 at board DB-1 way 3") && unknownDetails.includes("circuit phase 3-phase, way phase not stated") && unknownDetails.includes("record three ways") && unknownDetails.includes("3-pole device"), "unknown phase boundary and next records are visible");

const finalManifests = [red, wording, schedule];
const screenshots = finalManifests.flatMap((manifest) => manifest.screenshots);
insist(screenshots.length === 18 && new Set(screenshots.map((shot) => shot.file)).size === 18, "18 distinct final captures in three manifests");
const review = text("capture-review.md");
for (const capture of screenshots) {
  const actual = pngInfo(capture.file);
  insist(actual.bytes === capture.bytes && actual.width === capture.width && actual.height === capture.height && actual.sha256 === capture.sha256, `capture manifest ${capture.file}`);
  insist(review.split(`\`${capture.file}\``).length === 2, `visual review row ${capture.file}`);
}
const attemptPaths = [
  "attempt-1/runs-red/desktop-1280x800/00-phase-unknown.png",
  "attempt-1/runs-red/desktop-1280x800/01-after-reload.png",
  "attempt-1/runs-red/tablet-834x1112/00-phase-unknown.png",
  "attempt-1/runs-red/tablet-834x1112/01-after-reload.png",
];
for (const capture of attemptPaths) {
  const actual = pngInfo(capture);
  insist(actual.width === (capture.includes("desktop") ? 1280 : 834) && actual.height === (capture.includes("desktop") ? 800 : 1112), `setup-attempt capture dimensions ${capture}`);
  insist(review.split(`\`${capture}\``).length === 2, `setup-attempt visual review row ${capture}`);
}
insist(scanPngs(here).length === 22, "all 22 H3 images are enumerated in accepted and setup-attempt evidence");

const focused = summarizeTests("focused-tests.log");
insist(focused.tests === 96 && focused.pass === 96 && focused.fail === 0 && focused.skipped === 0, "focused electrical tests 96/96");
const source = summarizeTests("source-tests.log");
insist(source.batches === 14 && source.detailCountsAligned && source.tests === 5592 && source.pass === 5591 && source.fail === 0 && source.skipped === 1, "source suite totals 5591 pass, 1 skip, 0 fail across 5592 tests");
insist(exitCode("tsc.exit.txt") === 0 && text("tsc.log").trim() === "", "exact npx tsc --noEmit exited 0 with no diagnostics");
const planning = summarizeTests("planning-tests.log");
insist(planning.tests === 70 && planning.pass === 70 && planning.fail === 0 && planning.skipped === 0, "planning tests 70/70");
insist(json("planning-tests.exit.json").every((item) => item.exitCode === 0), "both planning verifiers and planning tests exited 0");
const build = json("build-cpu-cap.json");
insist(build.exitCode === 0 && build.hardCapPercent === 20 && build.capReadBackBeforeResume && build.activeJobProcessesAfterExit === 0, "build exited 0 under verified 20 percent hard cap with no processes left");
insist(exitCode("proof-expiry.exit.txt") === 0 && exitCode("proof-expiry-register.exit.txt") === 0, "both expiry commands exited 0");
const defaultExpiry = text("proof-expiry.log");
insist(defaultExpiry.includes("20 verified rows: 20 current, 0 expired, 0 unpinned") && defaultExpiry.includes("38 partial rows with a pinned proof: 2 fresh, 36 stale"), "default proof expiry counts verified");
const registerExpiry = text("proof-expiry-register.log");
insist(registerExpiry.includes("53 ticked rows outside the pricing-rows package: 53 current, 0 expired") && registerExpiry.includes("0 name no code commit, 0 list no files, 0 name a commit this repository does not have"), "register expiry 53/53 current with no expired or invalid ticked rows");
const server = json("dev-server-process.json");
insist(server.status === "stopped" && server.stopVerified === true && server.port === 8117, "owned N-07 server and listener documented stopped");
insist(text("attempt-1/RESULTS.md").includes("/api/auth/get-session") && text("attempt-1/RESULTS.md").includes("404") && text("server-diagnostic.log").includes("\"failed\": []"), "raw-server failure excluded and corrected diagnostic clean");

const imageTotal = 9 + 3 + 6 + 1;
assert.equal(imageTotal, 19);
const notes = text("../README.md");
insist(notes.includes("N-07 remains partial and unchecked") && notes.includes("No package was installed"), "README states row status and package-install boundary");
console.log(`PASS ${checks.length} N-07 H3 verification checks`);
for (const name of checks) console.log(`PASS ${name}`);



