import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { assertTraceable, rowsWithoutEvidence, unresolvedPaths } from "../../../planning/professional-coverage/evidence-paths.mjs";

const packageDir = import.meta.dirname;
const repoRoot = resolve(packageDir, "..", "..", "..");
const packageRel = "proof/growth/2026-10-22-d05-restore-removed-sheets";
const proofCommit = "4622e907ebf4597a64c3cdac9669b5f4b9ebba62";
const stepsPath = packageRel + "/steps/D-05.md";
const evidencePath = packageRel + "/browser/d05-restore.json";
const registerPaths = [
  "PROFESSIONAL-A-Z-CHECKLIST.md",
  "planning/professional-coverage/validation.json",
  "planning/professional-coverage/audit-crosswalk.test.mjs",
  "public/industry-coverage/index.html",
  "public/industry-coverage/catalogue.json",
  "public/industry-coverage/requirements.csv",
];
const visits = ["01-before-removal", "02-page-1-removed", "03-page-1-recovered", "04-recovered-page-measure", "05-middle-recovered-after-reload", "06-final-reload"];
const runNames = ["desktop-1280x800", "tablet-834x1112"];
const captures = runNames.flatMap((run) => visits.map((visit) => `${packageRel}/runs/${run}/${visit}.png`));
const expectedProofFiles = [
  ...registerPaths,
  packageRel + "/browser/d05-restore.json",
  packageRel + "/browser/d05-restore.log",
  packageRel + "/browser/d05-restore.mjs",
  packageRel + "/fixture/Synthetic-D05-Plan.pdf",
  stepsPath,
  packageRel + "/tests/coverage-tests.log",
  ...captures,
  "walkthrough.md",
].sort();
const checks = [];
let failures = 0;

function check(id, fn) {
  try {
    fn();
    checks.push({ id, pass: true });
  } catch (error) {
    checks.push({ id, pass: false, error: error instanceof Error ? error.message : String(error) });
    failures += 1;
  }
}

const run = (command, args, options = {}) => execFileSync(command, args, { cwd: repoRoot, encoding: "utf8", maxBuffer: 64 * 1024 * 1024, timeout: 300_000, ...options });
const gitText = (args) => run("git", args).replace(/\r\n/g, "\n").trim();
const gitBytes = (commit, path) => execFileSync("git", ["show", commit + ":" + path], { cwd: repoRoot, maxBuffer: 64 * 1024 * 1024 });
const showText = (commit, path) => gitText(["show", commit + ":" + path]);
const subject = (commit) => gitText(["show", "-s", "--format=%s", commit]);
const names = (commit) => gitText(["show", "--name-only", "--format=", commit]).split("\n").filter(Boolean).sort();
const rootText = (path) => readFileSync(resolve(repoRoot, path), "utf8").replace(/\r\n/g, "\n").trim();
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const asciiOnly = (text) => [...text].every((character) => character.codePointAt(0) <= 126);
const isAncestor = (older, newer) => { try { run("git", ["merge-base", "--is-ancestor", older, newer]); return true; } catch { return false; } };

const evidence = JSON.parse(showText(proofCommit, evidencePath));
const proofRecord = showText(proofCommit, stepsPath);
const checklist = showText(proofCommit, "PROFESSIONAL-A-Z-CHECKLIST.md");
const validation = JSON.parse(showText(proofCommit, "planning/professional-coverage/validation.json"));
const crosswalk = showText(proofCommit, "planning/professional-coverage/audit-crosswalk.test.mjs");
const report = showText(proofCommit, "public/industry-coverage/index.html");
const catalogue = JSON.parse(showText(proofCommit, "public/industry-coverage/catalogue.json"));
const h1Walkthrough = showText(proofCommit, "walkthrough.md");
const currentSteps = rootText(stepsPath);
const currentWalkthrough = rootText("walkthrough.md");
const catalogueItems = catalogue.categories.flatMap((category) => category.items);
const registerRows = new Map(catalogueItems.map((item) => [item.id, item]));
const checklistRows = [...checklist.matchAll(/^- \[( |x)\] \*\*([A-Z]{1,2}-\d{2})\b[^\n]*?State: ([a-z-]+)/gm)]
  .map((match) => ({ checked: match[1] === "x", id: match[2], state: match[3] }));

check("proof-commit-scope", () => {
  assert.equal(subject(proofCommit), "proof(d05): tick restore removed sheets with desktop and tablet browser evidence");
  assert.deepEqual(names(proofCommit), expectedProofFiles);
  assert.ok(names(proofCommit).every((path) => !/LEDGER|master-plan|^src\//.test(path)), "the proof commit changes no source");
});

check("browser-evidence", () => {
  assert.equal(evidence.schema, "xray.d05.restore/v1");
  assert.deepEqual(evidence.browserErrors, []);
  assert.equal(evidence.source.srcChanges, "");
  assert.ok(isAncestor("dc4657b6a95009dad5b578813b3a3fd184a9d0ca", evidence.source.commit), "the harness ran on or after the D-04 sheet-review fix");
  assert.ok(isAncestor(evidence.source.commit, proofCommit), "the harness ran before the proof commit");
  assert.equal(sha256(gitBytes(proofCommit, packageRel + "/fixture/Synthetic-D05-Plan.pdf")), evidence.fixture.sha256);
  assert.deepEqual(evidence.runs.map((entry) => entry.name), runNames);
  for (const entry of evidence.runs) {
    assert.deepEqual(entry.checks.map((item) => item.id), ["work-and-order-before", "removed", "recovered-in-place-with-work", "recovered-page-is-usable", "middle-sheet-after-reload", "final-reload"], entry.name);
    assert.equal(entry.screenshots.length, 6, entry.name);
    const before = entry.checks.find((item) => item.id === "work-and-order-before");
    assert.deepEqual(before.order, [1, 3, 2]);
    assert.deepEqual([before.locked, before.runs, before.annotations, before.savedViews], [[0], 1, 1, 1]);
    assert.deepEqual(entry.checks.find((item) => item.id === "removed").active, [3, 2]);
    assert.deepEqual(entry.checks.find((item) => item.id === "removed").archived, [0]);
    const restored = entry.checks.find((item) => item.id === "recovered-in-place-with-work");
    assert.deepEqual(restored.order, [1, 3, 2]);
    assert.equal(restored.savedViews, 1);
    assert.deepEqual(entry.checks.find((item) => item.id === "middle-sheet-after-reload").order, [1, 3, 2]);
    assert.deepEqual(entry.checks.find((item) => item.id === "final-reload").order, [1, 3, 2]);
    for (const shot of entry.screenshots) {
      assert.ok(captures.includes(packageRel + "/" + shot.file), "unexpected capture " + shot.file);
      assert.equal(sha256(gitBytes(proofCommit, packageRel + "/" + shot.file)), shot.sha256, shot.file + " bytes differ from the evidence");
    }
  }
  const [desktop, tablet] = evidence.runs.map((entry) => entry.checks.find((item) => item.id === "recovered-in-place-with-work"));
  assert.equal(desktop.annotationsSha256 === undefined, false);
  assert.equal(tablet.savedViews, desktop.savedViews);
});

check("coverage-log", () => {
  const coverage = showText(proofCommit, packageRel + "/tests/coverage-tests.log");
  assert.match(coverage, /^# tests 34$/m);
  assert.match(coverage, /^# pass 34$/m);
  assert.match(coverage, /^# fail 0$/m);
  assert.match(showText(proofCommit, packageRel + "/browser/d05-restore.log"), /D-05 acceptance passed at desktop-1280x800 and tablet-834x1112\./);
});

check("h1-checklist-row", () => {
  const row = checklist.match(/^- \[( |x)\] \*\*D-05\b[^\n]*$/m);
  assert.ok(row, "missing D-05 row");
  assert.equal(row[1], "x");
  assert.match(row[0], /State: verified/);
  assert.match(row[0], /Jev review pending/);
  assert.match(row[0], /proof\/growth\/2026-10-22-d05-restore-removed-sheets\/steps\/D-05\.md/);
  assert.equal(row[0].includes("not-assessed"), false);
});

check("register-counts-at-proof-commit", () => {
  assert.equal(checklistRows.length, 375);
  const count = (state) => checklistRows.filter((row) => row.state === state).length;
  assert.equal(count("verified"), 24);
  assert.equal(count("partial"), 90);
  assert.equal(count("not-assessed"), 7);
  assert.equal(checklistRows.filter((row) => row.checked).length, 24);
  assert.match(checklist, /114 \/ 375 state coverage = 24 verified \+ 90 partial\*\*; planned 1, gaps 233, in-progress 0, dependency-blocked 19, failed 1, not-assessed 7\./);
  assert.equal(validation.verifiedRequirements, 24);
  assert.match(crosswalk, /assert\.equal\(verified\.length, 24\)/);
  assert.match(crosswalk, /"D-01", "D-02", "D-03", "D-04", "D-05"/);
  assert.equal(catalogueItems.length, 375);
  assert.equal(catalogueItems.filter((item) => item.state === "verified").length, 24);
  assert.equal(catalogueItems.filter((item) => item.state === "not-assessed").length, 7);
  const d05 = registerRows.get("D-05");
  assert.equal(d05.state, "verified");
  assert.equal(d05.checked, true);
  assert.ok(d05.evidence.includes(stepsPath));
  assert.match(report, /<strong>24<\/strong><span>Acceptance rows checked<\/span>/);
  assert.match(report, /7<\/strong><span>Not assessed<\/span>/);
});

check("register-traceability", () => {
  assert.deepEqual(unresolvedPaths(repoRoot, registerRows), []);
  assert.deepEqual(rowsWithoutEvidence(registerRows), []);
  const tracked = new Set(gitText(["ls-files"]).split("\n").filter(Boolean));
  assert.equal(assertTraceable(repoRoot, registerRows, { isTracked: (path) => tracked.has(path) }).rows, 375);
});

check("proof-record-and-walkthrough", () => {
  assert.match(proofRecord, /^# D-05 - restore removed sheets$/m);
    assert.match(proofRecord, /Jev review pending/);
  assert.match(h1Walkthrough, /D-05 restore removed sheets proven, 23 to 24 verified/);
  assert.match(h1Walkthrough, /24 \/ 375 \(6\.4%\)/);
  assert.match(currentSteps, new RegExp(proofCommit));
  assert.match(currentSteps, /Commit-pinned verification/);
  assert.match(currentWalkthrough, new RegExp("Proof commit: `" + proofCommit + "`"));
  assert.match(currentWalkthrough, /verification\.log/);
  for (const [label, text] of [["proof record", proofRecord], ["addendum record", currentSteps]]) assert.equal(asciiOnly(text), true, label + " contains non-ASCII");
});

check("addendum-scope", () => {
  const scoped = gitText(["diff", "--name-only", proofCommit, "--", packageRel, "walkthrough.md"]).split("\n").filter(Boolean);
  const untracked = gitText(["ls-files", "--others", "--exclude-standard", "--", packageRel]).split("\n").filter(Boolean);
  const addendumPaths = [...new Set([...scoped, ...untracked])].sort();
  const allowed = [stepsPath, packageRel + "/verification.log", packageRel + "/verify.mjs", "walkthrough.md"];
  for (const path of addendumPaths) assert.ok(allowed.includes(path), "unexpected addendum path " + path);
  for (const path of [stepsPath, packageRel + "/verify.mjs", "walkthrough.md"]) assert.ok(addendumPaths.includes(path), "addendum is missing " + path);
  assert.equal(existsSync(resolve(packageDir, "verify.mjs")), true);
});

const summary = {
  result: failures ? "FAIL" : "PASS",
  checks: checks.length,
  failures,
  source: { proofCommit, proofSubject: subject(proofCommit), browserRunCommit: evidence.source.commit },
  browser: { runs: evidence.runs.map((entry) => ({ name: entry.name, checks: entry.checks.length, screenshots: entry.screenshots.length })), browserErrors: evidence.browserErrors.length },
  register: { verifiedAtProofCommit: 24, partial: 90, notAssessed: 7, coverage: "114 / 375", completion: "24 / 375 (6.4%)" },
  checksList: checks,
};
console.log(JSON.stringify(summary, null, 2));
process.exitCode = failures ? 1 : 0;
