import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "../../../..");
const pkg = "proof/growth/2026-10-27-electrical-security";
const commits = {
  review: "f88ee8aa728dce5b73cf13d181076bf72a5744a8",
  initialH0: "2cd2b1535b73f362b8b0af52421734d6f0e622a2",
  h0: "68b72bd50be829730d6cf9b09664bfd68434cdc8",
  h1: "d783b8c5e71bd78c166162b515380443f1c03554",
  countFix: "0a8cfb2d27a1ecb3ff8cf219b2693cb2a6f9ec95",
};
const codePaths = [
  "src/studio/industries/electrical/securityCoverage.ts",
  "src/studio/industries/electrical/securityCoverage.test.ts",
  "src/studio/industries/electrical/securityCoverageImport.ts",
  "src/studio/industries/electrical/securityCoverageImport.test.ts",
  "src/studio/industries/electrical/CsvImportBox.tsx",
  "src/studio/industries/electrical/ElectricalDraftPanel.tsx",
  "src/studio/industries/electrical/ElectricalDraftResult.tsx",
  "src/studio/industries/electrical/electricalForm.ts",
  "src/studio/industries/electrical/electricalForm.test.ts",
  "src/studio/industries/electrical/electricalIssueText.ts",
  "src/studio/industries/electrical/electricalIssueText.test.ts",
  "scripts/src-test-files.json",
];
const viewports = new Map([
  ["desktop-1280x800", { width: 1280, height: 800 }],
  ["tablet-834x1112", { width: 834, height: 1112 }],
]);
const pngSignature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const git = (args, options = {}) => execFileSync("git", args, { cwd: root, maxBuffer: 1 << 28, ...options });
const blob = (commit, path) => git(["show", commit + ":" + path]);
const readText = (commit, path) => blob(commit, path).toString("utf8");
const rev = (ref) => git(["rev-parse", "--verify", ref + "^{commit}"]).toString("utf8").trim();
const parent = (ref) => git(["rev-parse", ref + "^"]).toString("utf8").trim();
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const ancestor = (a, b) => {
  try { git(["merge-base", "--is-ancestor", a, b], { stdio: "ignore" }); return true; }
  catch { return false; }
};
const need = (condition, message) => assert.ok(condition, message);
const pass = (label, detail) => console.log("PASS " + label + (detail ? " - " + detail : ""));

need(rev(commits.review) === commits.review, "review pin changed");
need(rev(commits.initialH0) === commits.initialH0, "initial H0 pin changed");
need(rev(commits.h0) === commits.h0, "final H0 pin changed");
need(rev(commits.h1) === commits.h1, "H1 pin changed");
need(rev(commits.countFix) === commits.countFix, "register count correction pin changed");
need(parent(commits.initialH0) === commits.review, "initial H0 does not follow the row review");
need(parent(commits.h0) === commits.initialH0, "final H0 does not follow initial H0");
need(parent(commits.h1) === commits.h0, "H1 does not directly follow final H0");
need(parent(commits.countFix) === commits.h1, "register count correction does not follow H1");
need(ancestor(commits.review, commits.h0) && ancestor(commits.h0, commits.h1) && ancestor(commits.h1, rev("HEAD")), "review/H0/H1 lineage is inconsistent");
pass("pinned review and H0/H1 chain", "review " + commits.review.slice(0, 8) + " -> H0 " + commits.h0.slice(0, 8) + " -> H1 " + commits.h1.slice(0, 8));

for (const path of codePaths) {
  need(git(["rev-parse", commits.h0 + ":" + path]).toString().trim() === git(["rev-parse", commits.h1 + ":" + path]).toString().trim(), path + " changed after H0");
}
const registered = JSON.parse(readText(commits.h0, "scripts/src-test-files.json"));
need(registered.includes("src/studio/industries/electrical/securityCoverage.test.ts"), "securityCoverage test is not registered");
need(registered.includes("src/studio/industries/electrical/securityCoverageImport.test.ts"), "securityCoverageImport test is not registered");
pass("N-11 code and registered tests are unchanged H0 to H1", codePaths.length + " pinned paths; both security suites are registered");

const h0Summary = readText(commits.h0, pkg + "/h0/verification.md");
need(h0Summary.includes("84 passed, 0 failed"), "H0 focused test total differs");
need(h0Summary.includes("4,426 passed, 0 failed, 1 skipped"), "H0 registered source-suite total differs");
need(h0Summary.includes("34 passed, 0 failed"), "H0 planning suite total differs");
need(h0Summary.includes("npx tsc --noEmit") && h0Summary.includes("passed"), "H0 typecheck is not recorded as passed");
const baselineSwitch = JSON.parse(readText(commits.h1, pkg + "/h1/source-switch-baseline.json"));
const h0Switch = JSON.parse(readText(commits.h1, pkg + "/h1/source-switch-h0.json"));
need(baselineSwitch.mode === "baseline" && baselineSwitch.sourceBlobCommit.startsWith(commits.review.slice(0, 8)), "expected-red source switch does not pin the review commit");
need(h0Switch.mode === "h0" && h0Switch.sourceBlobCommit.startsWith(commits.h0.slice(0, 8)), "source restoration does not pin final H0");
pass("H0 test and typecheck evidence", "84 focused; 4,426 passed, 0 failed, 1 skipped; planning 34/34; baseline source restored");

const verifyReport = (mode, reportName, expectedOperations, expectedCaptures) => {
  const reportPath = pkg + "/h1/browser/" + reportName;
  const report = JSON.parse(readText(commits.h1, reportPath));
  const expectedSource = mode === "green" ? commits.h0 : commits.review;
  if (mode === "green") need(report.result === "PASS", "green report did not pass");
  else need(report.result.startsWith("EXPECTED RED:"), "red report does not record expected absence");
  need(report.source.headCommit === commits.h0, mode + " report HEAD pin differs");
  need(report.source.reviewCommit === commits.review, mode + " review pin differs");
  need(report.source.sourceBlobCommit === expectedSource && report.source.sourceFilesMatchPinnedBlobs === true, mode + " source blob pin differs");
  need(report.browserErrors.length === 0, mode + " report has browser errors");
  need(report.runs.length === 2, mode + " report does not include both viewports");
  need(report.screenshots.length === expectedCaptures, mode + " total capture count differs");

  for (const file of report.source.files) {
    need(file.blobCommit === expectedSource, mode + " source file commit differs for " + file.path);
    const source = blob(expectedSource, file.path);
    need(file.workingSha256 === file.gitBlobSha256 && sha256(source) === file.gitBlobSha256, mode + " source file hash differs for " + file.path);
  }

  const runNames = report.runs.map((run) => run.name).sort();
  assert.deepEqual(runNames, [...viewports.keys()].sort(), mode + " viewport names differ");
  for (const run of report.runs) {
    assert.deepEqual(run.viewport, viewports.get(run.name), mode + " viewport differs for " + run.name);
    need(run.runner.verdict === "PASS" && run.runner.launcherVerdict === "PASS", mode + " runner or launcher failed for " + run.name);
    need(run.runner.sourceCommitSha === commits.h0, mode + " run source HEAD differs for " + run.name);
    need(run.runner.completedOperations === expectedOperations, mode + " operation count differs for " + run.name);
    need(run.runner.browserErrors.length === 0, mode + " run has browser errors for " + run.name);

    const base = pkg + "/" + run.runDir;
    const browser = JSON.parse(readText(commits.h1, base + "/browser-results.json"));
    const launcher = JSON.parse(readText(commits.h1, base + "/launcher-results.json"));
    const process = JSON.parse(readText(commits.h1, base + "/harness-process.json"));
    need(browser.verdict === "PASS" && browser.completedOperations === expectedOperations && browser.browserErrors.length === 0, mode + " browser receipt differs for " + run.name);
    need(launcher.verdict === "PASS" && process.status === 0, mode + " launcher or process receipt differs for " + run.name);
    need(report.screenshots.filter((shot) => shot.run === run.name).length === expectedCaptures / 2, mode + " per-viewport capture count differs for " + run.name);
  }

  for (const shot of report.screenshots) {
    const run = report.runs.find((candidate) => candidate.name === shot.run);
    need(run, mode + " capture refers to a missing run");
    assert.deepEqual(shot.viewport, viewports.get(shot.run), mode + " capture viewport differs for " + shot.file);
    const capturePath = pkg + "/" + run.runDir + "/" + shot.file;
    const bytes = blob(commits.h1, capturePath);
    need(bytes.length === shot.bytes, shot.file + " byte length differs");
    need(bytes.subarray(0, 8).equals(pngSignature), shot.file + " is not PNG");
    need(bytes.readUInt32BE(16) === shot.viewport.width && bytes.readUInt32BE(20) === shot.viewport.height, shot.file + " PNG dimensions differ");
    need(sha256(bytes) === shot.sha256, shot.file + " SHA-256 differs");
  }
  return report.runs.length + " viewports, " + report.screenshots.length + " hashed captures, 0 browser errors";
};

pass("expected-red browser proof", verifyReport("red", "N-11-red.json", 17, 2));
pass("green browser proof", verifyReport("green", "N-11-green-r4.json", 73, 12));

const register = readText(commits.countFix, "PROFESSIONAL-A-Z-CHECKLIST.md");
const row = register.split(/\r?\n/).find((line) => /^- \[ \] \*\*N-11 /.test(line));
need(row && row.includes("State: partial"), "N-11 must remain partial and unchecked");
need(row.includes(commits.h0) && row.includes(pkg + "/h1/steps/N-11.md"), "N-11 row omits its H0 or H1 pointer");
const matches = [...register.matchAll(/^- \[([ x])\] \*\*([A-Z]{1,2})-\d+ .*?State: ([a-z-]+)/gm)];
const counts = {};
for (const [, , , state] of matches) counts[state] = (counts[state] || 0) + 1;
const ticked = matches.filter(([, mark]) => mark === "x").length;
need(matches.length === 375, "register requirement total differs");
need(counts.verified === 57 && counts.partial === 108 && counts.gap === 189 && counts.planned === 1 && counts["dependency-blocked"] === 19 && counts.failed === 1 && (counts["not-assessed"] || 0) === 0 && (counts["in-progress"] || 0) === 0 && ticked === 57, "register states do not reconcile");
need(register.includes("| partial | 108 |") && register.includes("| gap | 189 |"), "assessment status table has stale state totals");
need(register.includes("165 / 375 state coverage = 57 verified + 108 partial") && register.includes("planned 1, gaps 189"), "current reconciliation prose has stale state totals");

const validation = JSON.parse(readText(commits.h1, "planning/professional-coverage/validation.json"));
const catalogue = JSON.parse(readText(commits.h1, "public/industry-coverage/catalogue.json"));
const entry = catalogue.categories.flatMap((category) => category.items).find((item) => item.id === "N-11");
need(validation.verifiedRequirements === 57, "generated verified count differs");
need(entry && entry.state === "partial" && entry.checked === false, "generated N-11 catalogue entry differs");
need(entry.evidence.includes(pkg + "/h1/steps/N-11.md"), "generated N-11 evidence pointer differs");
pass("register and generated coverage reconcile", "57 verified, 108 partial, 189 gaps; 57 checked; N-11 partial/unchecked");

const stepsPath = pkg + "/h1/steps/N-11.md";
const stepsBytes = blob(commits.h1, stepsPath);
const steps = stepsBytes.toString("ascii");
need([...stepsBytes].every((byte) => byte < 0x80), "H1 step contains non-ASCII text");
need(steps.includes("Device coverage and restricted credentials stay separate."), "H1 step omits the acceptance sentence");
need(steps.includes(commits.h0) && steps.includes("## Limits") && steps.includes("Jev review is pending"), "H1 step omits the H0 pin, boundary or pending review");
need(steps.includes("73/73 operations") && steps.includes("17/17 operations"), "H1 step omits browser operation totals");
need(readText(commits.h1, "walkthrough.md").includes("## [N-11] Sourced security, CCTV and access schedule"), "walkthrough entry is missing");
pass("H1 step and walkthrough record scope and boundaries", stepsPath);

console.log("");
console.log("PASS N-11 H2 verification at " + new Date().toISOString() + " - 7 grouped checks, 0 failures");
