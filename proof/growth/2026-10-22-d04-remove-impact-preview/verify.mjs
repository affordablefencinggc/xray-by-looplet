import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { assertTraceable, rowsWithoutEvidence, unresolvedPaths } from "../../../planning/professional-coverage/evidence-paths.mjs";

const packageDir = import.meta.dirname;
const repoRoot = resolve(packageDir, "..", "..", "..");
const packageRel = "proof/growth/2026-10-22-d04-remove-impact-preview";
const codeCommit = "dc4657b6a95009dad5b578813b3a3fd184a9d0ca";
const impactPath = "src/studio/sheetLifecycle.ts";
const testPath = "src/studio/sheetLifecycle.test.ts";
const proofCommit = "da0eedab6beb123e633946e766923a7f2fe711cd";
const stepsPath = packageRel + "/steps/D-04.md";
const evidencePath = packageRel + "/browser/d04-impact-preview.json";
const registerPaths = [
  "PROFESSIONAL-A-Z-CHECKLIST.md",
  "planning/professional-coverage/validation.json",
  "planning/professional-coverage/audit-crosswalk.test.mjs",
  "public/industry-coverage/index.html",
  "public/industry-coverage/catalogue.json",
  "public/industry-coverage/requirements.csv",
];
const visits = ["01-sheet-register", "02-preview-page-1", "03-after-cancel", "04-preview-page-2-empty", "05-archived-list", "06-after-reload"];
const runNames = ["desktop-1280x800", "tablet-834x1112"];
const captures = runNames.flatMap((run) => visits.map((visit) => `${packageRel}/runs/${run}/${visit}.png`));
const expectedProofFiles = [
  ...registerPaths,
  packageRel + "/browser/d04-impact-preview.json",
  packageRel + "/browser/d04-impact-preview.log",
  packageRel + "/browser/d04-impact-preview.mjs",
  packageRel + "/fixture/Synthetic-D04-Plan.pdf",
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

check("code-commit-scope", () => {
  assert.equal(subject(codeCommit), "fix(d04): archive review lists only calibration work, not the blank per-page record");
  assert.deepEqual(names(codeCommit).filter((path) => !path.startsWith(packageRel + "/")), [impactPath, testPath].sort());
  assert.ok(isAncestor(codeCommit, proofCommit));
  for (const path of [impactPath, testPath]) assert.equal(rootText(path), showText(codeCommit, path), path + " changed after the code commit");
  const source = showText(codeCommit, impactPath);
  assert.match(source, /function hasCalibrationWork/);
  assert.match(source, /c\.sheet === pageIndex && hasCalibrationWork\(c\)/);
  assert.ok(showText(codeCommit + "^", impactPath).includes("c.sheet === pageIndex).length"), "the parent counted every record");
});

check("live-sheet-suites", () => {
  const output = run(process.execPath, ["--experimental-strip-types", "--test", "--test-reporter=tap", testPath, "src/studio/sheetBookmarkNavigation.test.ts", "src/studio/sheetBookmarks.test.ts"], { stdio: ["ignore", "pipe", "pipe"] });
  assert.match(output, /^# pass 21$/m);
  assert.match(output, /^# fail 0$/m);
});

check("h0-logs", () => {
  const read = (name) => showText(codeCommit, packageRel + "/h0/" + name);
  const mutation = read("mutation.log");
  assert.match(mutation, /D-04: archive review does not count the blank calibration record/);
  assert.match(mutation, /^\S fail 1$/m);
  assert.match(mutation, /actual: 1,/);
  assert.match(mutation, /expected: 0,/);
  assert.match(read("lifecycle-tests.log"), /^\S pass 21$/m);
  assert.match(read("typecheck.log"), /^EXIT=0$/m);
  assert.match(read("src-tests.log"), /^EXIT=0$/m);
});

check("proof-commit-scope", () => {
  assert.equal(subject(proofCommit), "proof(d04): tick remove with impact preview with desktop and tablet browser evidence");
  assert.deepEqual(names(proofCommit), expectedProofFiles);
  assert.ok(names(proofCommit).every((path) => !/LEDGER|master-plan|^src\//.test(path)), "the proof commit changes no source");
});

check("browser-evidence", () => {
  assert.equal(evidence.schema, "xray.d04.impact-preview/v1");
  assert.deepEqual(evidence.browserErrors, []);
  assert.equal(evidence.source.srcChanges, "");
  assert.ok(isAncestor(codeCommit, evidence.source.commit), "the harness ran on or after the code commit");
  assert.equal(sha256(gitBytes(proofCommit, packageRel + "/fixture/Synthetic-D04-Plan.pdf")), evidence.fixture.sha256);
  assert.deepEqual(evidence.runs.map((entry) => entry.name), runNames);
  for (const entry of evidence.runs) {
    assert.deepEqual(entry.checks.map((item) => item.id), ["dependent-work-created", "preview-lists-dependents", "cancel-changes-nothing", "preview-is-per-sheet", "confirm-archives-and-keeps-work", "reload"], entry.name);
    assert.equal(entry.screenshots.length, 6, entry.name);
    const created = entry.checks.find((item) => item.id === "dependent-work-created");
    assert.equal(created.runs.length, 1);
    assert.equal(created.runs[0].sheet, 0);
    assert.ok(Math.abs(created.runs[0].lengthM - 4) < 0.3);
    assert.deepEqual(entry.checks.find((item) => item.id === "preview-lists-dependents").impact, { "Calibrations retained": 1, "Measured traces retained": 1, "Located items retained": 0, "Annotations retained": 0, "Linked photos retained": 0, "Saved views retained": 1 });
    assert.ok(Object.values(entry.checks.find((item) => item.id === "preview-is-per-sheet").impact).every((value) => value === 0));
    assert.deepEqual(entry.checks.find((item) => item.id === "confirm-archives-and-keeps-work").runs, created.runs);
    assert.deepEqual(entry.checks.find((item) => item.id === "reload").runs, created.runs);
    for (const shot of entry.screenshots) {
      assert.ok(captures.includes(packageRel + "/" + shot.file), "unexpected capture " + shot.file);
      assert.equal(sha256(gitBytes(proofCommit, packageRel + "/" + shot.file)), shot.sha256, shot.file + " bytes differ from the evidence");
    }
  }
});

check("coverage-log", () => {
  const coverage = showText(proofCommit, packageRel + "/tests/coverage-tests.log");
  assert.match(coverage, /^# tests 34$/m);
  assert.match(coverage, /^# pass 34$/m);
  assert.match(coverage, /^# fail 0$/m);
  assert.match(showText(proofCommit, packageRel + "/browser/d04-impact-preview.log"), /D-04 acceptance passed at desktop-1280x800 and tablet-834x1112\./);
});

check("h1-checklist-row", () => {
  const row = checklist.match(/^- \[( |x)\] \*\*D-04\b[^\n]*$/m);
  assert.ok(row, "missing D-04 row");
  assert.equal(row[1], "x");
  assert.match(row[0], /State: verified/);
  assert.match(row[0], /Jev review pending/);
  assert.match(row[0], /proof\/growth\/2026-10-22-d04-remove-impact-preview\/steps\/D-04\.md/);
  assert.equal(row[0].includes("not-assessed"), false);
});

check("register-counts-at-proof-commit", () => {
  assert.equal(checklistRows.length, 375);
  const count = (state) => checklistRows.filter((row) => row.state === state).length;
  assert.equal(count("verified"), 23);
  assert.equal(count("partial"), 90);
  assert.equal(count("not-assessed"), 8);
  assert.equal(checklistRows.filter((row) => row.checked).length, 23);
  assert.match(checklist, /113 \/ 375 state coverage = 23 verified \+ 90 partial\*\*; planned 1, gaps 233, in-progress 0, dependency-blocked 19, failed 1, not-assessed 8\./);
  assert.equal(validation.verifiedRequirements, 23);
  assert.match(crosswalk, /assert\.equal\(verified\.length, 23\)/);
  assert.match(crosswalk, /"D-01", "D-02", "D-03", "D-04"/);
  assert.equal(catalogueItems.length, 375);
  assert.equal(catalogueItems.filter((item) => item.state === "verified").length, 23);
  assert.equal(catalogueItems.filter((item) => item.state === "not-assessed").length, 8);
  const d04 = registerRows.get("D-04");
  assert.equal(d04.state, "verified");
  assert.equal(d04.checked, true);
  assert.ok(d04.evidence.includes(stepsPath));
  assert.match(report, /<strong>23<\/strong><span>Acceptance rows checked<\/span>/);
  assert.match(report, /8<\/strong><span>Not assessed<\/span>/);
});

check("register-traceability", () => {
  assert.deepEqual(unresolvedPaths(repoRoot, registerRows), []);
  assert.deepEqual(rowsWithoutEvidence(registerRows), []);
  const tracked = new Set(gitText(["ls-files"]).split("\n").filter(Boolean));
  assert.equal(assertTraceable(repoRoot, registerRows, { isTracked: (path) => tracked.has(path) }).rows, 375);
});

check("proof-record-and-walkthrough", () => {
  assert.match(proofRecord, /^# D-04 - remove with impact preview$/m);
    assert.match(proofRecord, /`dc4657b6`/);
  assert.match(proofRecord, /Jev review pending/);
  assert.match(h1Walkthrough, /D-04 remove with impact preview proven, 22 to 23 verified/);
  assert.match(h1Walkthrough, /23 \/ 375 \(6\.1%\)/);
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
  source: { codeCommit, proofCommit, proofSubject: subject(proofCommit), browserRunCommit: evidence.source.commit },
  browser: { runs: evidence.runs.map((entry) => ({ name: entry.name, checks: entry.checks.length, screenshots: entry.screenshots.length })), browserErrors: evidence.browserErrors.length },
  register: { verifiedAtProofCommit: 23, partial: 90, notAssessed: 8, coverage: "113 / 375", completion: "23 / 375 (6.1%)" },
  checksList: checks,
};
console.log(JSON.stringify(summary, null, 2));
process.exitCode = failures ? 1 : 0;
