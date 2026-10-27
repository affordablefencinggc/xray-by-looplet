// Commit-pinned N-10 verification. Every reviewed artifact is read from its git blob.
// H0: f04a118f2fd692dcab6a9f1edf1a96555f5d81e1
// H1: 3c72e9116ee559735d6a38117005f532a5f563ea
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "../../../..");
const pkg = "proof/growth/2026-10-27-electrical-telecom";
const commits = {
  review: "cb536986c4137eb01f38643a32e10b5779ad7cc8",
  initialH0: "e8f205bef56376154b32a814af3e4cdfbd1ed7a1",
  displayH0: "243330451562f6c53a9dd76a5d1c0a3df7b6d194",
  h0: "f04a118f2fd692dcab6a9f1edf1a96555f5d81e1",
  h1: "3c72e9116ee559735d6a38117005f532a5f563ea",
};
const rowCode = [
  "src/studio/industries/electrical/ElectricalDraftPanel.tsx",
  "src/studio/industries/electrical/ElectricalDraftResult.tsx",
  "src/studio/industries/electrical/electricalForm.ts",
  "src/studio/industries/electrical/electricalForm.test.ts",
  "src/studio/industries/electrical/electricalIssueText.ts",
  "src/studio/industries/electrical/electricalIssueText.test.ts",
  "src/studio/industries/electrical/telecomImport.ts",
  "src/studio/industries/electrical/telecomImport.test.ts",
  "src/studio/industries/electrical/telecomSchedule.ts",
  "src/studio/industries/electrical/telecomSchedule.test.ts",
  "src/studio/industries/industryDrafts.css",
  "scripts/src-test-files.json",
];
const pngSignature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const git = (args, options = {}) => execFileSync("git", args, { cwd: root, maxBuffer: 1 << 28, ...options });
const blob = (commit, path) => git(["show", `${commit}:${path}`]);
const text = (commit, path) => blob(commit, path).toString("utf8");
const rev = (ref) => git(["rev-parse", "--verify", `${ref}^{commit}`]).toString("utf8").trim();
const parent = (ref) => git(["rev-parse", `${ref}^`]).toString("utf8").trim();
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const ancestor = (a, b) => {
  try { git(["merge-base", "--is-ancestor", a, b], { stdio: "ignore" }); return true; }
  catch { return false; }
};
const pass = (label, detail) => console.log(`PASS ${label}${detail ? ` - ${detail}` : ""}`);
const need = (condition, message) => assert.ok(condition, message);

need(rev(commits.review) === commits.review, "review commit pin changed");
need(rev(commits.h0) === commits.h0, "H0 commit pin changed");
need(rev(commits.h1) === commits.h1, "H1 commit pin changed");
need(parent(commits.initialH0) === commits.review, "initial H0 does not directly follow the review");
need(parent(commits.displayH0) === commits.initialH0, "display H0 does not directly follow initial H0");
need(parent(commits.h0) === commits.displayH0, "final H0 does not directly follow display H0");
need(parent(commits.h1) === commits.h0, "H1 does not directly follow final H0");
need(ancestor(commits.review, commits.h0) && ancestor(commits.h0, commits.h1), "review/H0/H1 ancestry is inconsistent");
pass("pinned review and H0/H1 commit chain", `review ${commits.review.slice(0,8)} -> H0 ${commits.h0.slice(0,8)} -> H1 ${commits.h1.slice(0,8)}`);

for (const path of rowCode) {
  need(git(["rev-parse", `${commits.h0}:${path}`]).toString() === git(["rev-parse", `${commits.h1}:${path}`]).toString(), `${path} changed between H0 and H1`);
}
const registeredTests = JSON.parse(text(commits.h0, "scripts/src-test-files.json"));
need(registeredTests.includes("src/studio/industries/electrical/telecomSchedule.test.ts"), "telecomSchedule.test.ts is not registered");
need(registeredTests.includes("src/studio/industries/electrical/telecomImport.test.ts"), "telecomImport.test.ts is not registered");
pass("N-10 code and registered tests are unchanged from H0 to H1", `${rowCode.length} pinned paths; both telecom suites are registered`);

const layout = JSON.parse(text(commits.h0, `${pkg}/h0/layout-validation.json`));
const cssBytes = blob(commits.h0, "src/studio/industries/industryDrafts.css");
need(layout.typecheck.startsWith("PASS:"), "H0 typecheck did not pass");
need(layout.sourceTests.files === 497 && layout.sourceTests.tests === 4419 && layout.sourceTests.passed === 4418 && layout.sourceTests.failed === 0 && layout.sourceTests.skipped === 1, "H0 registered source-suite totals differ");
need(layout.workingCssSha256 === sha256(cssBytes), "H0 layout proof CSS hash differs from the committed H0 stylesheet");
need(layout.redLayout.verdict === "FAIL" && layout.green.desktop.verdict === "PASS" && layout.green.tablet.verdict === "PASS", "H0 expected-red/green layout checks differ");
pass("H0 layout, typecheck and registered source-suite evidence", "expected-red overflow; desktop/tablet pass; 4,418 passed, 0 failed, 1 skipped");

const expectedViewports = new Map([
  ["desktop-1280x800", { width: 1280, height: 800 }],
  ["tablet-834x1112", { width: 834, height: 1112 }],
]);
const verifyReport = (mode) => {
  const reportPath = `${pkg}/h1/browser/N-10-${mode}-f04a118.json`;
  const report = JSON.parse(text(commits.h1, reportPath));
  const expectedSourceBlob = mode === "green" ? commits.h0 : commits.review;
  if (mode === "green") need(report.result === "PASS", "green report did not pass");
  else need(report.result.startsWith("EXPECTED RED:"), "red report did not record the expected baseline refusal");
  need(report.source.reviewCommit === commits.review, `${mode} review source pin differs`);
  need(report.source.initialH0Commit === commits.initialH0 && report.source.displayH0Commit === commits.displayH0, `${mode} H0 chain differs`);
  need(report.source.sourceBlobCommit === expectedSourceBlob && report.source.sourceFilesMatchPinnedBlobs === true, `${mode} source blob pin differs`);
  need(report.browserErrors.length === 0, `${mode} report contains browser errors`);
  need(report.runs.length === 2, `${mode} does not contain both browser viewports`);
  need(report.screenshots.length === (mode === "green" ? 10 : 2), `${mode} screenshot count differs`);
  const names = report.runs.map((run) => run.name).sort();
  assert.deepEqual(names, [...expectedViewports.keys()].sort(), `${mode} viewport names differ`);

  for (const file of report.source.files) {
    need(file.blobCommit === expectedSourceBlob, `${mode} ${file.path} blob commit differs`);
    const sourceBytes = blob(expectedSourceBlob, file.path);
    need(sha256(sourceBytes) === file.gitBlobSha256 && file.workingSha256 === file.gitBlobSha256, `${mode} ${file.path} source hash differs`);
  }
  for (const run of report.runs) {
    const viewport = expectedViewports.get(run.name);
    assert.deepEqual(run.viewport, viewport, `${mode} ${run.name} viewport differs`);
    need(run.runner.verdict === "PASS" && run.runner.launcherVerdict === "PASS", `${mode} ${run.name} runner/launcher did not pass`);
    need(run.runner.sourceCommitSha === commits.h0, `${mode} ${run.name} ran from an unexpected H0`);
    need(run.runner.browserErrors.length === 0, `${mode} ${run.name} has browser errors`);
    need(run.runner.completedOperations === (mode === "green" ? 88 : 17), `${mode} ${run.name} operation count differs`);
    const runBase = `${pkg}/${run.runDir}`;
    const browser = JSON.parse(text(commits.h1, `${runBase}/browser-results.json`));
    const launcher = JSON.parse(text(commits.h1, `${runBase}/launcher-results.json`));
    const process = JSON.parse(text(commits.h1, `${runBase}/harness-process.json`));
    need(browser.verdict === "PASS" && browser.completedOperations === run.runner.completedOperations && browser.browserErrors.length === 0, `${mode} ${run.name} browser result differs from report`);
    need(launcher.verdict === "PASS" && process.status === 0, `${mode} ${run.name} launcher/process result differs`);
    const screenshots = report.screenshots.filter((shot) => shot.run === run.name);
    need(screenshots.length === (mode === "green" ? 5 : 1), `${mode} ${run.name} capture count differs`);
  }
  for (const shot of report.screenshots) {
    const run = report.runs.find((candidate) => candidate.name === shot.run);
    need(run, `${mode} screenshot run ${shot.run} is absent`);
    const path = `${pkg}/${run.runDir}/${shot.file}`;
    const bytes = blob(commits.h1, path);
    need(bytes.length === shot.bytes, `${shot.file} byte count differs`);
    need(bytes.subarray(0, 8).equals(pngSignature), `${shot.file} is not a PNG`);
    need(bytes.readUInt32BE(16) === shot.viewport.width && bytes.readUInt32BE(20) === shot.viewport.height, `${shot.file} viewport dimensions differ`);
    need(sha256(bytes) === shot.sha256, `${shot.file} SHA-256 differs`);
  }
  return `${report.runs.length} runs, ${report.screenshots.length} hashed captures, 0 browser errors`;
};
pass("expected-red browser proof", verifyReport("red"));
pass("green browser proof", verifyReport("green"));

const register = text(commits.h1, "PROFESSIONAL-A-Z-CHECKLIST.md");
const row = register.split(/\r?\n/).find((line) => /^- \[[ x]\] \*\*N-10 /.test(line));
need(row, "N-10 register row is absent");
need(row.startsWith("- [ ]") && row.includes("State: partial"), "N-10 must remain partial and unchecked");
need(row.includes(commits.h0.slice(0, 8)) && row.includes(`${pkg}/h1/steps/N-10.md`), "N-10 row does not cite its H0 and H1 proof");
const rows = [...register.matchAll(/^- \[([ x])\] \*\*([A-Z]{1,2}-\d{2}) [^*]+\*\*.*?State: ([a-z-]+)/gm)];
const counts = {};
for (const [, tick, , state] of rows) counts[state] = (counts[state] ?? 0) + 1;
const ticked = rows.filter(([, tick]) => tick === "x").length;
need(rows.length === 375 && counts.verified === 57 && counts.partial === 107 && counts.gap === 190 && counts.planned === 1 && counts["dependency-blocked"] === 19 && counts.failed === 1 && ticked === 57, "N-10 register state totals differ");
const current = register.match(/Current reconciliation, 2026-10-27: \*\*(\d+) \/ (\d+) state coverage = (\d+) verified \+ (\d+) partial\*\*; planned (\d+), gaps (\d+), in-progress (\d+), dependency-blocked (\d+), failed (\d+), not-assessed (\d+)\./);
need(current && current.slice(1).map(Number).join(",") === "164,375,57,107,1,190,0,19,1,0", "current reconciliation prose differs from the assessed register");
const validation = JSON.parse(text(commits.h1, "planning/professional-coverage/validation.json"));
const catalogue = JSON.parse(text(commits.h1, "public/industry-coverage/catalogue.json"));
const item = catalogue.categories.flatMap((category) => category.items).find((entry) => entry.id === "N-10");
need(validation.verifiedRequirements === 57, "generated validation verified count differs");
need(item?.state === "partial" && item.checked === false && item.evidence.includes(`${pkg}/h1/steps/N-10.md`), "generated N-10 catalogue entry differs");
pass("register remains partial/unchecked and generated coverage reconciles", "57 verified, 107 partial, 190 gaps; 57 ticked");

const stepsPath = `${pkg}/h1/steps/N-10.md`;
const steps = text(commits.h1, stepsPath);
need(steps.includes("Ports, fibres, splices and loss budgets remain traceable."), "H1 steps omit the acceptance sentence");
need(steps.includes(commits.h0) && steps.includes("## Limits") && steps.includes("Jev review is pending"), "H1 steps omit the H0 pin or remaining boundary");
need(steps.includes("production, native, or qualified engineering claim is made") && steps.includes("hardware"), "H1 steps omit the production/native/engineering limits or statement that hardware was not involved");
need(text(commits.h1, "walkthrough.md").includes("## [N-10] Telecommunications and fibre"), "walkthrough entry is missing");
pass("H1 step and walkthrough name the acceptance and remaining boundary", stepsPath);

console.log(`\nPASS N-10 H2 verification at ${new Date().toISOString()} - 7 grouped checks, 0 failures`);
