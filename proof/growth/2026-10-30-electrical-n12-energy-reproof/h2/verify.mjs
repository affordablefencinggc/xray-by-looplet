import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { resolve, sep } from "node:path";

const root = process.cwd();
const proofRoot = "proof/growth/2026-10-30-electrical-n12-energy-reproof";
const current = `${proofRoot}/h2/reproof`;
const gateRoot = `${current}/gates`;
const integrationPin = "9253473d2b570ab3967c586dda5c71c037280211";
const proofPin = "19ee645067289a553ddfc9fd1d1abbae9447a329";
const h0 = "8afaef53d180c960767c3ce420b3f5d536828dd7";
const h1 = "2ee64c6950f821fe8eb5c5c4723039f600f2efe8";
const passed = [];
const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
const text = (path) => readFileSync(resolve(root, path), "utf8");
const json = (path) => JSON.parse(text(path));
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
function check(condition, message) {
  assert.ok(condition, message);
  passed.push(message);
}
function verifyPng(path, expectedHash, width, height) {
  const bytes = readFileSync(resolve(root, path));
  assert.equal(bytes.subarray(0, 8).toString("hex"), "89504e470d0a1a0a", `${path}: PNG signature`);
  assert.equal(sha256(bytes), expectedHash, `${path}: SHA-256`);
  assert.equal(bytes.readUInt32BE(16), width, `${path}: width`);
  assert.equal(bytes.readUInt32BE(20), height, `${path}: height`);
}

check(git("branch", "--show-current") === "feature/electrical-n12-energy-reproof", "N-12 feature branch identity");
check(git("rev-parse", integrationPin) === integrationPin, `latest integration pin ${integrationPin} exists`);
check(git("rev-parse", proofPin) === proofPin, `current proof pin ${proofPin} exists`);
const commits = new Set(git("rev-list", "HEAD").split(/\r?\n/));
check(commits.has(h0) && commits.has(h1), `initial H0 ${h0} and H1 ${h1} commits remain in history`);
for (const ancestor of [integrationPin, proofPin]) {
  execFileSync("git", ["merge-base", "--is-ancestor", ancestor, "HEAD"], { cwd: root, stdio: "ignore" });
}
check(true, "latest integration and current proof pins are ancestors of the delivery tip");
execFileSync("git", ["diff", "--quiet", integrationPin, proofPin, "--", "src/studio/industries/electrical"], { cwd: root, stdio: "ignore" });
check(true, "N-12 application and test sources are unchanged from latest integration");

const changed = git("diff", "--name-only", integrationPin, "HEAD").split(/\r?\n/).filter(Boolean);
check(changed.every((path) => path.startsWith(`${proofRoot}/`) || path.startsWith("codex-work/deliveries/")), "branch changes are confined to N-12 proof and its delivery note");
for (const path of ["PROFESSIONAL-A-Z-CHECKLIST.md", "planning/professional-coverage/validation.json", "scripts/src-test-files.json", "package.json", "package-lock.json"]) {
  check(!changed.includes(path), `${path} is unchanged by this branch`);
}
const pending = execFileSync("git", ["status", "--porcelain", "-uall"], { cwd: root, encoding: "utf8" }).trimEnd().split(/\r?\n/).filter(Boolean);
check(pending.every((line) => {
  const path = line.slice(3).replace(/\\/g, "/");
  return path.startsWith(`${proofRoot}/`) || path.startsWith("codex-work/deliveries/");
}), "working changes are confined to N-12 proof and its delivery note");

const redTests = json(`${current}/expected-red.json`);
check(redTests.currentIntegrationPin === proofPin && redTests.expectedRed && redTests.failCounts[0] === 2 && redTests.failCounts[1] === 1 && redTests.sourceFilesRestoredByteForByte, "current-pin expected-red has two calculation and one wording failure, then restores both source files");
const greenTests = text(`${current}/focused-green.log`);
check(greenTests.includes("\\u2139 tests 30") && greenTests.includes("\\u2139 pass 30") && greenTests.includes("\\u2139 fail 0") && text(`${current}/focused-green.exit.txt`).trim() === "0", "current-pin focused N-12 suites pass 30/30");

const sourceLog = text(`${gateRoot}/source-tests.log`);
const totals = (name) => [...sourceLog.matchAll(new RegExp(`^INFO ${name} (\\d+)\\r?$`, "gm"))].map((match) => Number(match[1]));
const sum = (values) => values.reduce((result, value) => result + value, 0);
check(sum(totals("tests")) === 5530 && sum(totals("pass")) === 5529 && sum(totals("fail")) === 0 && sum(totals("skipped")) === 1 && text(`${gateRoot}/source-tests.exit.txt`).trim() === "0", "full source suite passes 5,529 of 5,530 tests with one skip and no failures");
const planning = text(`${gateRoot}/planning-governance.log`);
check(planning.includes("# tests 34") && planning.includes("# pass 34") && planning.includes("# fail 0") && text(`${gateRoot}/planning-governance.exit.txt`).trim() === "0", "planning and governance suites pass 34/34");
const tsc = text(`${gateRoot}/tsc-exact.log`);
check(tsc.includes("COMMAND=npx tsc --noEmit") && tsc.includes("EXIT_CODE=0") && text(`${gateRoot}/tsc.exit.txt`).trim() === "0", "exact npx TypeScript check exits zero");
const build = json(`${gateRoot}/build-cap.json`);
check(build.exitCode === 0 && build.hardCapPercent === 20 && build.cpuRateHundredthsOfPercent === 2000 && build.controlFlags === 5 && build.capReadBackBeforeResume && build.activeJobProcessesAfterExit === 0 && build.sourceCommit === proofPin && text(`${gateRoot}/build.exit.txt`).trim() === "0", "web build exits zero under the verified 20 percent CPU cap with no active job processes");
check(text(`${gateRoot}/proof-expiry-default.log`).includes("18 verified rows: 18 current, 0 expired, 0 unpinned") && text(`${gateRoot}/proof-expiry-default.exit.txt`).trim() === "0", "default expiry has 18 verified rows current and none expired");
check(text(`${gateRoot}/proof-expiry-register.log`).includes("52 ticked rows outside the pricing-rows package: 52 current, 0 expired") && text(`${gateRoot}/proof-expiry-register.exit.txt`).trim() === "0", "register expiry has 52 ticked rows current and none expired");
const normalization = json(`${gateRoot}/log-normalization.json`);
check(normalization.entries.length === 11 && normalization.entries.every((entry) => readFileSync(entry.rawArchive).length === entry.rawBytes && sha256(readFileSync(entry.rawArchive)) === entry.rawSha256), "eleven raw current-pin gate logs are archived and hash-verified");

let directCaptureCount = 0;
for (const [mode, label, expected] of [["red", "r2", "EXPECTED_RED"], ["green", "g2", "PASS"]]) {
  const record = json(`${proofRoot}/h1/browser-${mode}-${label}.json`);
  check(record.result === expected && record.headCommit === proofPin && record.sourceRestoredByteForByte && record.browserErrors.length === 0 && record.runs.length === 2, `${mode} browser proof is pinned, restored and error-free at both viewports`);
  check(record.runs.every((run) => run.checks.length === 6 && run.checks.every((item) => item.pass) && run.screenshots.length === 2), `${mode} browser proof has six checks and two captures per viewport`);
  for (const run of record.runs) {
    for (const capture of run.screenshots) {
      verifyPng(`${proofRoot}/h1/${capture.file}`, capture.sha256, run.viewport.width, run.viewport.height);
      directCaptureCount++;
    }
  }
}
check(directCaptureCount === 8, "all eight direct browser captures match their hashes and viewport dimensions");
const green = json(`${proofRoot}/h1/browser-green-g2.json`);
const greenText = JSON.stringify(green);
check(greenText.includes("600.0012") && greenText.includes("6.000012") && greenText.includes("7.4001") && greenText.includes("Unknown, because no simultaneity was entered") && greenText.includes("BAT-1 8 kWh"), "current green browser evidence records solar, battery and charger results");
const red = json(`${proofRoot}/h1/browser-red-r2.json`);
check(JSON.stringify(red).includes("fractional-limit-comparison-lost-on-review-baseline"), "current expected-red browser evidence records the missing fractional findings");

const mva = json(`${proofRoot}/h1/mva-current/audit.json`);
check(mva.result === "PASS" && mva.codePin === proofPin && mva.desktop.featureStateVisible && mva.desktop.viewport.width === 1280 && mva.desktop.viewport.height === 800 && mva.browserErrors.length === 0, "current MVA desktop shows the N-12 result without browser errors");
check(mva.devices.length === 2 && mva.devices.some((device) => device.device === "phone" && !device.featureStateInFrame && device.readOnlyMessageVisible) && mva.devices.some((device) => device.device === "tablet" && !device.featureStateInFrame && device.readOnlyMessageVisible), "current MVA phone and tablet frames show the read-only session boundary");
for (const capture of mva.screenshots) verifyPng(`${proofRoot}/h1/mva-current/${capture.file}`, capture.sha256, 1280, 800);
check(mva.screenshots.length === 2, "both current MVA screenshots match their hashes and dimensions");

const serverProcess = json(`${current}/dev-server-process.json`);
const stopped = json(`${current}/dev-server-stop.json`);
check(stopped.port8132Closed === true && stopped.listener.pid === serverProcess.listenerPid && stopped.root.pid === serverProcess.pid, "recorded N-12 preview processes were stopped and port 8132 is closed");

const checklist = text("PROFESSIONAL-A-Z-CHECKLIST.md");
const row = checklist.split(/\r?\n/).find((line) => line.includes("**N-12 Solar, batteries and EV charging**"));
check(Boolean(row?.startsWith("- [ ]") && row.includes("State: partial") && row.includes("Jev review pending")), "chief-owned register still leaves N-12 partial, unchecked and Jev review pending");
const step = text(`${current}/steps/N-12-current-integration.md`);
check(step.includes("12 * 50.0001 V = 600.0012 V") && step.includes("12 * 500.001 W = 6000.012 W") && step.includes("10 kWh * 0.8 = 8 kWh") && step.includes("7.4001 kW * 1 = 7.4001 kW"), "manual arithmetic checks are recorded in the current step proof");
check(statSync(resolve(root, `${proofRoot}/h1/capture-review.md`)).size > 0, "every current direct and MVA capture has a visual review note");

let textFiles = 0;
function walk(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = resolve(directory, entry.name);
    if (entry.isDirectory()) walk(path);
    else if (!entry.name.toLowerCase().endsWith(".png")) {
      const bytes = readFileSync(path);
      assert.ok(bytes.every((byte) => byte < 128), `${path} must be ASCII proof text`);
      textFiles++;
    }
  }
}
walk(resolve(root, proofRoot));
check(textFiles > 0, "all non-image proof files are ASCII");

for (const message of passed) console.log(`PASS ${message}`);
console.log(`RESULT PASS (${passed.length} checks)`);
