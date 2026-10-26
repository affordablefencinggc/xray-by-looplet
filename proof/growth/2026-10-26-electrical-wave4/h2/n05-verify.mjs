import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..", "..", "..", "..");
const H0 = "3ca2f0fb2a4a098cd772455b2f6fc1d09d76c8fb";
const H1 = "0b3c72e661001e6645c2f59d62a6acebe4de0c9c";
const BASELINE = "0494c560cca7dcff9f3f2480dd2a5228873955c1";
const PKG = "proof/growth/2026-10-26-electrical-wave4";
const CODE = [
  "src/studio/industries/electrical/ElectricalDraftPanel.tsx",
  "src/studio/industries/electrical/ElectricalDraftResult.tsx",
  "src/studio/industries/electrical/electricalForm.ts",
  "src/studio/industries/electrical/electricalForm.test.ts",
  "src/studio/industries/electrical/lightingCheck.ts",
  "src/studio/industries/electrical/lightingCheck.test.ts",
];
const git = (args, options = {}) => execFileSync("git", args, { cwd: root, maxBuffer: 1 << 28, ...options });
const blob = (commit, path) => git(["show", commit + ":" + path]);
const readText = (commit, path) => blob(commit, path).toString("utf8");
const sha256 = (data) => createHash("sha256").update(data).digest("hex");
const checks = [];
let failures = 0;

function check(name, fn) {
  try {
    const detail = fn();
    checks.push({ name, pass: true, detail });
    console.log("PASS " + name + (detail ? " - " + detail : ""));
  } catch (error) {
    failures += 1;
    checks.push({ name, pass: false, error: error.message });
    console.log("FAIL " + name + " - " + error.message);
  }
}

function need(condition, message) {
  if (!condition) throw new Error(message);
}

function pinned(rev) {
  return git(["rev-parse", "--verify", rev + "^{commit}"]).toString().trim();
}

function checkPng(commit, path, expectedWidth, expectedHeight, expectedBytes, expectedHash) {
  const bytes = blob(commit, path);
  need(bytes.toString("ascii", 1, 4) === "PNG", path + " is not a PNG");
  need(bytes.readUInt32BE(16) === expectedWidth, path + " width differs");
  need(bytes.readUInt32BE(20) === expectedHeight, path + " height differs");
  need(bytes.length === expectedBytes, path + " byte count differs");
  need(sha256(bytes) === expectedHash, path + " SHA-256 differs");
}

function checkRawCaptures(commit, folder, result, expectedCount) {
  need(result.screenshots.length === expectedCount, folder + " screenshot count differs");
  for (const shot of result.screenshots) {
    const viewport = shot.file.startsWith("desktop-1280x800/") ? [1280, 800]
      : shot.file.startsWith("tablet-834x1112/") ? [834, 1112]
      : null;
    need(viewport, shot.file + " has an unexpected viewport folder");
    checkPng(commit, PKG + "/h1/" + folder + "/" + shot.file, viewport[0], viewport[1], shot.bytes, shot.sha256);
  }
}

let red;
let green;
let rawRed;
let rawGreen;
let register;
let catalogue;

check("H0 and H1 commits exist, H0 is the baseline child, and H0 precedes H1", () => {
  const h0 = pinned(H0);
  const h1 = pinned(H1);
  need(pinned(H0 + "^") === BASELINE, "H0 parent differs from expected-red baseline");
  git(["merge-base", "--is-ancestor", h0, h1]);
  return "baseline " + BASELINE.slice(0, 8) + " -> H0 " + h0.slice(0, 8) + " -> H1 " + h1.slice(0, 8);
});

check("N-05 source and test files are unchanged between H0 and H1", () => {
  for (const path of CODE) {
    const before = git(["rev-parse", H0 + ":" + path]).toString().trim();
    const after = git(["rev-parse", H1 + ":" + path]).toString().trim();
    need(before === after, path + " differs");
  }
  return CODE.length + " paths match";
});

check("H0 preserves the red-first failure, 68 passing focused tests and a passing typecheck", () => {
  const redLog = readText(H0, PKG + "/h0/n05-red-focused-tests.log");
  const greenLog = readText(H0, PKG + "/h0/n05-green-focused-tests.log");
  const typeLog = readText(H0, PKG + "/h0/n05-typecheck.log");
  need(redLog.includes("fail 1"), "red-first log has no expected failing test");
  need(greenLog.includes("pass 68") && greenLog.includes("fail 0"), "green focused suite is not 68/68");
  need(/Exit code: 0/.test(typeLog), "typecheck did not exit 0");
  return "red-first failure retained; focused tests 68/68; typecheck exit 0";
});

check("Playwright expected-red and green records pin the baseline, H0 and H1 source", () => {
  red = JSON.parse(readText(H1, PKG + "/h1/n05-red-harness.json"));
  green = JSON.parse(readText(H1, PKG + "/h1/n05-green-harness.json"));
  need(red.result.startsWith("EXPECTED RED"), "red result is " + red.result);
  need(green.result === "PASS", "green result is " + green.result);
  for (const evidence of [red, green]) {
    need(evidence.source.redBaselineCommit === BASELINE, "wrong baseline commit");
    need(evidence.source.h0Commit === H0, "wrong H0 commit");
    need(evidence.source.testedTipCommit === H0, "wrong tested source tip");
    need(evidence.browserErrors.length === 0, "browser errors were recorded");
    need(evidence.failedResponses.length === 0, "failed HTTP responses were recorded");
  }
  return "red baseline and H0 source provenance match; zero browser errors and failed responses";
});

check("Playwright runs cover desktop and tablet with expected checks and capture counts", () => {
  for (const evidence of [red, green]) {
    need(evidence.runs.length === 2, "expected two viewport runs");
    const names = new Set(evidence.runs.map((run) => run.viewport.name));
    need(names.has("desktop-1280x800") && names.has("tablet-834x1112"), "desktop and tablet are required");
    for (const run of evidence.runs) {
      need(run.checks.length === 3 && run.checks.every((item) => item.pass), run.viewport.name + " has failed or missing checks");
      need(run.checks.some((item) => item.id === "no-document-horizontal-overflow" && item.overflow === false), run.viewport.name + " overflow check differs");
      need(run.screenshots.length === (evidence === red ? 1 : 3), run.viewport.name + " screenshot count differs");
    }
  }
  return "3 passing checks per viewport; red 1 capture and green 3 captures per viewport";
});

check("all eight Playwright captures match their H1 blob hashes, byte counts and dimensions", () => {
  const captures = [...red.screenshots, ...green.screenshots];
  need(captures.length === 8, "expected eight Playwright captures");
  for (const shot of captures) {
    checkPng(H1, PKG + "/h1/" + shot.file, shot.viewport.width, shot.viewport.height, shot.bytes, shot.sha256);
  }
  return "two expected-red and six green captures verified";
});

check("raw CDP expected-red and green runs passed their pinned scenarios", () => {
  rawRed = JSON.parse(readText(H1, PKG + "/h1/n05-fast-cdp-red-r4/browser-results.json"));
  rawGreen = JSON.parse(readText(H1, PKG + "/h1/n05-fast-cdp-green-r2/browser-results.json"));
  need(rawRed.verdict === "PASS" && rawRed.completedOperations === 40, "raw expected-red run differs");
  need(rawGreen.verdict === "PASS" && rawGreen.completedOperations === 56, "raw green run differs");
  need(rawRed.browserErrors.length === 0 && rawGreen.browserErrors.length === 0, "raw CDP browser errors were recorded");
  need(rawGreen.observedCancellations.length <= 3, "optional pricing request cancellations exceeded their allowance");
  need(rawRed.sourceCommitSha === H0 && rawGreen.sourceCommitSha === H0, "raw CDP source commit differs");
    const redScenarioBytes = blob(H1, PKG + "/h1/n05-red.scenario.json");
  const greenScenarioBytes = blob(H1, PKG + "/h1/n05-green.scenario.json");
  const windowsHash = (data) => sha256(Buffer.from(data.toString("utf8").replace(/\r?\n/g, "\r\n"), "utf8"));
  need([sha256(redScenarioBytes), windowsHash(redScenarioBytes)].includes(rawRed.scenarioSha256), "red raw scenario hash differs from recorded Windows input");
  need([sha256(greenScenarioBytes), windowsHash(greenScenarioBytes)].includes(rawGreen.scenarioSha256), "green raw scenario hash differs from recorded Windows input");
  need(rawRed.sourceHashes["scenario:n05-red.scenario.json"] === rawRed.scenarioSha256, "red runner source hash differs");
  need(rawGreen.sourceHashes["scenario:n05-green.scenario.json"] === rawGreen.scenarioSha256, "green runner source hash differs");
  const sameJson = (left, right) => JSON.stringify(JSON.parse(left.toString("utf8"))) === JSON.stringify(JSON.parse(right.toString("utf8")));
  need(sameJson(redScenarioBytes, blob(H1, PKG + "/h1/n05-fast-cdp-red-r4/scenario.json")), "copied red raw scenario differs semantically");
  need(sameJson(greenScenarioBytes, blob(H1, PKG + "/h1/n05-fast-cdp-green-r2/scenario.json")), "copied green raw scenario differs semantically");
  return "raw CDP 40/40 red and 56/56 green; zero browser errors; source hashes and scenario contents match";
});

check("all seven raw CDP screenshots match their recorded SHA-256, byte count and viewport", () => {
  checkRawCaptures(H1, "n05-fast-cdp-red-r4", rawRed, 2);
  checkRawCaptures(H1, "n05-fast-cdp-green-r2", rawGreen, 5);
  return "two expected-red and five green captures verified";
});

check("H1 source-switch logs show exact baseline restoration and clean H0 restoration", () => {
  const redLog = readText(H1, PKG + "/h1/n05-red-source-switch.log");
  const greenLog = readText(H1, PKG + "/h1/n05-green-source-switch.log");
  need(redLog.includes("BASELINE " + BASELINE), "red source switch did not use the exact baseline");
  need(greenLog.includes("CURRENT " + H0) && greenLog.includes("SOURCE_STATUS clean"), "H0 sources were not restored cleanly");
  return "four production files switched to baseline for red and restored to H0 for green";
});

check("owned local proof server process and port are recorded stopped", () => {
  const process = JSON.parse(readText(H1, PKG + "/h1/n05-wrapped-dev-server-process.json"));
  const stop = JSON.parse(readText(H1, PKG + "/h1/n05-dev-server-stop.json"));
  need(process.rootPid === 89176 && process.stopStatus === "passed", "server process record differs");
  need(stop.verification === "passed" && stop.remainingTree.length === 0 && stop.remainingListeners.length === 0, "server cleanup was not verified");
  return "PID and port 8101 have no remaining task-owned process";
});

check("N-05 remains partial and unchecked in the H1 register and coverage outputs", () => {
  register = readText(H1, "PROFESSIONAL-A-Z-CHECKLIST.md");
  const line = register.split(/\r?\n/).find((entry) => /^- \[(?: |x)\] \*\*N-05 /.test(entry));
  need(line, "N-05 register row is absent");
  need(line.startsWith("- [ ]") && line.includes("State: partial"), "N-05 is checked or not partial");
  need(line.includes(PKG + "/h1/steps/N-05.md"), "N-05 row does not cite its H1 proof");
  need(line.includes("measured illuminance") && line.includes("reference case"), "N-05 limits are missing");
  catalogue = JSON.parse(readText(H1, "public/industry-coverage/catalogue.json"));
  const item = catalogue.categories.flatMap((category) => category.items).find((entry) => entry.id === "N-05");
  need(item && item.state === "partial" && item.checked === false, "catalogue N-05 state differs");
  need(item.evidence.includes(PKG + "/h1/steps/N-05.md"), "catalogue N-05 evidence path differs");
  const requirements = readText(H1, "public/industry-coverage/requirements.csv");
  need(requirements.includes('"N-05"') && requirements.includes(PKG + "/h1/steps/N-05.md"), "coverage CSV omits N-05 proof");
  const page = readText(H1, "public/industry-coverage/index.html");
  need(page.includes("N-05") && page.includes("partial"), "coverage page omits N-05 partial state");
  return "register and generated catalogue, CSV and page all show partial, unchecked";
});

check("H1 step and walkthrough name evidence and remaining acceptance boundary", () => {
  const steps = readText(H1, PKG + "/h1/steps/N-05.md");
  const walk = readText(H1, "walkthrough.md");
  for (const value of [H0, BASELINE, "N-05 remains partial and unchecked", "no measured illuminance", "approved or published reference case", "No safety, compliance, production, native or hardware claim is made"]) {
    need(steps.includes(value), "steps file omits " + value);
  }
  need(walk.includes("## [N-05] Supplied lighting table identity and average lux"), "walkthrough entry is missing");
  git(["show", "--check", "--oneline", H1], { stdio: "pipe" });
  return "steps and walkthrough are pinned; git show --check passes";
});

console.log("");
console.log((failures ? "FAIL " : "PASS ") + (checks.length - failures) + "/" + checks.length + " checks, " + failures + " failures");
process.exitCode = failures ? 1 : 0;