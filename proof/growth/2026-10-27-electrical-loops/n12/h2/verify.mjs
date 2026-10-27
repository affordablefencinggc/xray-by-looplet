// Commit-pinned N-12 H2 verification.
// H0: 3731c4db677a916af7b6642f56228f40069a97f4
// H1: 93f25b3a3734c6a292a72fa86e7fddd015822192
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "../../../../..");
const pkg = "proof/growth/2026-10-27-electrical-loops/n12";
const h1Dir = pkg + "/h1";
const gatesDir = pkg + "/h2/gates";
const commits = {
  review: "6ae725d7df36eda02d2f30e1fa6071bdd59c6234",
  h0: "3731c4db677a916af7b6642f56228f40069a97f4",
  h1: "93f25b3a3734c6a292a72fa86e7fddd015822192",
};
const sourcePaths = [
  "src/studio/industries/electrical/energySystemCheck.ts",
  "src/studio/industries/electrical/electricalIssueText.ts",
];
const rowCode = [
  ...sourcePaths,
  "src/studio/industries/electrical/energySystemCheck.test.ts",
  "src/studio/industries/electrical/electricalIssueText.test.ts",
];
const viewports = new Map([
  ["desktop-1280x800", { width: 1280, height: 800 }],
  ["tablet-834x1112", { width: 834, height: 1112 }],
]);
const pngSignature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const git = (args, options = {}) => execFileSync("git", args, { cwd: root, maxBuffer: 1 << 28, ...options });
const blob = (commit, path) => git(["show", commit + ":" + path]);
const text = (commit, path) => blob(commit, path).toString("utf8");
const localText = (path) => readFileSync(resolve(root, path), "utf8");
const localBytes = (path) => readFileSync(resolve(root, path));
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
const normalize = (bytes) => bytes.toString("utf8").replace(/\r\n/g, "\n");
const rev = (ref) => git(["rev-parse", "--verify", ref + "^{commit}"]).toString("utf8").trim();
const parent = (ref) => git(["rev-parse", ref + "^"]).toString("utf8").trim();
const ancestor = (a, b) => {
  try { git(["merge-base", "--is-ancestor", a, b], { stdio: "ignore" }); return true; }
  catch { return false; }
};
const need = (condition, message) => assert.ok(condition, message);
let passedGroups = 0;
const pass = (label, detail) => {
  passedGroups += 1;
  console.log("PASS " + label + (detail ? " - " + detail : ""));
};

console.log("N-12 H2 checkpoint pins\nReview: " + commits.review + "\nH0: " + commits.h0 + "\nH1: " + commits.h1 + "\n");
need(rev(commits.review) === commits.review, "review commit pin changed");
need(rev(commits.h0) === commits.h0 && rev(commits.h1) === commits.h1, "H0 or H1 commit pin changed");
need(parent(commits.h0) === commits.review, "H0 does not directly follow the N-12 review");
need(parent(commits.h1) === commits.h0, "H1 does not directly follow N-12 H0");
const head = rev("HEAD");
need(head === commits.h1 || parent(head) === commits.h1, "verification must run at H1 or its direct H2 child");
need(git(["branch", "--show-current"]).toString("utf8").trim() === "feature/electrical-loops", "unexpected work branch");
need(ancestor(commits.review, commits.h0) && ancestor(commits.h0, commits.h1), "review/H0/H1 ancestry is inconsistent");
pass("pinned review and H0/H1 checkpoint chain", "review " + commits.review.slice(0, 8) + " -> H0 " + commits.h0.slice(0, 8) + " -> H1 " + commits.h1.slice(0, 8));

for (const path of rowCode) {
  const h0Blob = git(["rev-parse", commits.h0 + ":" + path]).toString("utf8").trim();
  const h1Blob = git(["rev-parse", commits.h1 + ":" + path]).toString("utf8").trim();
  need(h0Blob === h1Blob, path + " changed between H0 and H1");
}
for (const path of sourcePaths) {
  need(normalize(localBytes(path)) === normalize(blob(commits.h1, path)), path + " differs from the committed H1 source");
}
pass("H0 calculation and issue text are unchanged through H1", "2 implementation files and 2 regression suites pinned");

const h0Receipt = JSON.parse(text(commits.h0, pkg + "/h0/red-baseline.json"));
need(h0Receipt.reviewBaseline === commits.review && h0Receipt.expectedRed === true && h0Receipt.sourceFilesRestored === true, "H0 expected-red test receipt differs");
need(Number(text(commits.h0, pkg + "/h0/focused-tests.exit.txt").trim()) === 0, "H0 focused test exit differs");
need(Number(text(commits.h0, pkg + "/h0/typecheck.exit.txt").trim()) === 0, "H0 typecheck exit differs");
const h0Steps = text(commits.h0, pkg + "/h0/H0.md");
need(h0Steps.includes("29/29 pass") && h0Steps.includes("draft and unverified"), "H0 step omits its results or boundary");
pass("H0 regression and typecheck receipts", "expected-red at review baseline; focused tests 29/29; typecheck exit 0");

const verifyBrowser = (mode, label, expectedRunId) => {
  const path = h1Dir + "/browser-" + mode + "-" + label + ".json";
  const report = JSON.parse(text(commits.h1, path));
  need(report.schema === "xray.n12-browser/v1", mode + " report schema differs");
  need(report.mode === mode && report.label === label, mode + " report mode or label differs");
  need(report.result === expectedRunId, mode + " run did not record its expected result");
  need(report.headCommit === commits.h0 && report.reviewCommit === commits.review, mode + " report commit pins differ");
  need(report.sourceRestoredByteForByte === true && report.browserErrors.length === 0, mode + " source restore or browser error receipt differs");
  need(report.httpFailures.length === 0, mode + " recorded HTTP failures");
  assert.deepEqual(report.sourcePaths, sourcePaths, mode + " changed source paths differ");
  assert.deepEqual(report.sourceAfterRestore, report.sourceBefore, mode + " did not restore the original source hashes");
  for (const source of report.sourceBefore) {
    need(source.sha256 === digest(localBytes(source.path)), mode + " restored source hash differs from the current checkout");
  }
  if (mode === "red") {
    need(report.temporarySourceSwitch.length === sourcePaths.length, "red run did not switch both calculation files");
    for (const switched of report.temporarySourceSwitch) {
      need(switched.temporaryBlobCommit === commits.review, "red source switch uses a different review commit");
      need(switched.workingSha256 === digest(blob(commits.review, switched.path)), "red source switch hash differs from review blob");
    }
    assert.deepEqual(report.input.string, { id: "S-1", inverterId: "INV-1", modulesInSeries: "12", modulePowerW: "500.001", moduleVocAtColdestV: "50.0001" }, "red input differs");
  } else {
    need(report.temporarySourceSwitch === null, "green H0 run unexpectedly switched source");
  }

  assert.deepEqual(report.runs.map((run) => run.name).sort(), [...viewports.keys()].sort(), mode + " viewport names differ");
  for (const run of report.runs) {
    const viewport = viewports.get(run.name);
    assert.deepEqual(run.viewport, viewport, mode + " viewport dimensions differ");
    need(run.checks.length === 4 && run.checks.every((check) => check.pass === true), mode + " check count or result differs");
    const comparison = run.checks[0];
    const expectedCheck = mode === "red" ? "fractional-limit-comparison-lost-on-review-baseline" : "fractional-voltage-power-and-charger-excesses-reported";
    need(comparison.id === expectedCheck, mode + " did not make the expected comparison");
    const sizing = run.checks.find((check) => check.id === "viewport-size-and-horizontal-overflow");
    need(sizing?.width === viewport.width && sizing.height === viewport.height && sizing.documentWidth <= viewport.width && sizing.bodyWidth <= viewport.width, mode + " viewport or horizontal overflow differs");
    const image = run.screenshots[0];
    need(run.screenshots.length === 1 && image.width === viewport.width && image.height === viewport.height, mode + " screenshot count/dimensions differ");
    const imageBytes = blob(commits.h1, h1Dir + "/" + image.file);
    need(imageBytes.length === image.bytes && digest(imageBytes) === image.sha256, mode + " screenshot hash or size differs");
    need(imageBytes.subarray(0, 8).equals(pngSignature), mode + " screenshot is not PNG");
    need(imageBytes.readUInt32BE(16) === viewport.width && imageBytes.readUInt32BE(20) === viewport.height, mode + " PNG pixel dimensions differ");
  }
  return report;
};
const red = verifyBrowser("red", "r4", "EXPECTED_RED");
const green = verifyBrowser("green", "g2", "PASS");
pass("expected-red browser proof", "2 required viewports, 2 captures, 0 browser errors");
pass("green browser proof", "2 required viewports, 2 captures, 0 browser errors; all three fractional excesses shown");

const stepPath = h1Dir + "/steps/N-12.md";
const stepBytes = blob(commits.h1, stepPath);
need([...stepBytes].every((byte) => byte < 0x80), "H1 step file is not ASCII");
const step = stepBytes.toString("utf8");
for (const phrase of [commits.review, commits.h0, "Disposition: partial", "The row is not promoted to verified.", "I inspected all four captures"]) {
  need(step.includes(phrase), "H1 step omits " + phrase);
}
pass("H1 step names requirement, exact commits, captures and limits", stepPath);

const register = text(commits.h1, "PROFESSIONAL-A-Z-CHECKLIST.md");
const row = register.split(/\r?\n/).find((line) => line.startsWith("- [ ] **N-12 "));
need(row && row.includes("State: partial") && !row.includes(stepPath), "N-12 must remain partial and unchecked pending a claimed hot-file tick");
const rows = [...register.matchAll(/^- \[([ x])\] \*\*([A-Z]{1,2}-\d{2}) [^*]+\*\*.*?State: ([a-z-]+)/gm)];
const counts = {};
for (const [, , , state] of rows) counts[state] = (counts[state] ?? 0) + 1;
const checked = rows.filter(([, tick]) => tick === "x").length;
need(rows.length === 375 && counts.verified === 57 && counts.partial === 109 && counts.gap === 188 && checked === 57, "A-Z counts changed unexpectedly");
const catalogue = JSON.parse(localText("public/industry-coverage/catalogue.json"));
const items = catalogue.categories.flatMap((category) => category.items);
const n12 = items.find((item) => item.id === "N-12");
need(n12?.state === "partial" && n12.checked === false, "generated N-12 catalogue state differs");
const generatedDiff = git(["diff", "--name-only", commits.h1, "--", "public/industry-coverage", "planning/professional-coverage/validation.json"]).toString("utf8").trim();
need(generatedDiff === "", "coverage generation left tracked generated files changed");
pass("A-Z and generated coverage keep N-12 partial/unchecked", "57 verified, 109 partial, 188 gaps; generated catalogue unchanged");

const gateExit = (name, expected) => {
  const actual = Number(localText(gatesDir + "/" + name).trim());
  need(Number.isInteger(actual) && actual === expected, name + " exit receipt differs");
};
gateExit("typecheck.exit.txt", 0);
gateExit("source-tests.exit.txt", 0);
gateExit("planning-suites.exit.txt", 0);
gateExit("coverage-generate.exit.txt", 0);
const sourceLog = localText(gatesDir + "/source-tests.log");
need(sourceLog.includes("tests 115") && sourceLog.includes("pass 115") && sourceLog.includes("fail 0"), "registered source tests did not pass 115/115");
const planningLog = localText(gatesDir + "/planning-suites.log");
need(planningLog.includes("tests 34") && planningLog.includes("pass 34") && planningLog.includes("fail 0"), "planning suites did not pass 34/34");
const generationLog = localText(gatesDir + "/coverage-generate.log");
need(generationLog.includes("\"requirements\":375") && generationLog.includes("\"profiles\":68"), "coverage generator counts differ");
pass("H2 source, planning and coverage gates", "typecheck; registered source tests 115/115; planning 34/34; generator exit 0");

const cap = JSON.parse(localText(gatesDir + "/web-build-cap.json"));
need(cap.schema === "xray.local-build-cpu-cap/v1" && cap.sourceCommit === commits.h1, "capped build source commit differs");
need(cap.command === "node scripts/with-app-env.mjs vite build" && cap.exitCode === 0, "capped build command/result differs");
need(cap.cpuRateControl === "Windows Job Object hard cap" && cap.hardCapPercent === 20 && cap.cpuRateHundredthsOfPercent === 2000 && cap.controlFlags === 5 && cap.capReadBackBeforeResume === true, "capped build did not enforce and read back the 20 percent hard cap");
need(cap.activeJobProcessesAfterExit === 0 && cap.npmBinDirectoryOnPath === true && cap.host === "DANIELS", "capped build host or process cleanup differs");
need(Number(localText(gatesDir + "/web-build.exit.txt").trim()) === 0, "capped build exit receipt differs");
need(localText(gatesDir + "/web-build.stdout.log").includes("built in"), "production build completion is absent from stdout");
pass("capped production build", "20 percent hard cap read back before resume; no job processes remained");

const normalization = JSON.parse(localText(gatesDir + "/log-normalization.json"));
need(normalization.schema === "xray.proof-log-normalization/v1", "log normalization receipt schema differs");
for (const entry of normalization.entries) {
  const bytes = localBytes(entry.path);
  const content = bytes.toString("utf8");
  const lines = content.length === 0 ? [] : content.replace(/\r\n/g, "\n").replace(/\n$/, "").split("\n");
  need(digest(bytes) === entry.afterSha256 && lines.length === entry.lineCountAfter, entry.path + " normalization hash/line count differs");
  need(lines.every((line) => !/[ \t]+$/.test(line)), entry.path + " still has trailing whitespace");
}
pass("gate log receipts", "original and normalized hashes retained; trailing whitespace check is clean");

const expiryCode = Number(localText(gatesDir + "/proof-expiry.exit.txt").trim());
need(expiryCode === 1, "proof-expiry was expected to remain blocked");
const expiry = localText(gatesDir + "/proof-expiry.log");
need(expiry.includes("15 verified rows: 13 current, 2 expired") && expiry.includes("43 partial rows with a pinned proof: 34 fresh, 9 stale"), "proof-expiry blocker summary differs");
need(/R-01\s+expired/.test(expiry) && /R-02\s+expired/.test(expiry), "proof-expiry log does not identify R-01 and R-02");
need(["X-07", "U-05", "U-06", "Z-09", "C-12", "T-05", "R-14", "R-08", "R-07"].every((id) => new RegExp("\\b" + id + "\\s+stale\\b").test(expiry)), "proof-expiry stale row list differs");
need(!/N-12\s+stale/.test(expiry), "proof-expiry unexpectedly lists unchecked N-12 as stale");
console.log("BLOCKED repository delivery gate - proof-expiry exits 1: R-01 and R-02 are expired; nine other pinned partial proofs are stale.");
console.log("N-12 remains partial and unchecked. Its H1 evidence is committed; the hot checklist evidence reference awaits a claim that includes PROFESSIONAL-A-Z-CHECKLIST.md.");
console.log("The clone-wide proof-expiry gate must be green before publishing a lane delivery.");
console.log("\nPASS N-12 H2 artifact verification at " + new Date().toISOString() + " - " + passedGroups + " grouped checks, 0 verifier failures; repository delivery remains blocked by proof-expiry.");
