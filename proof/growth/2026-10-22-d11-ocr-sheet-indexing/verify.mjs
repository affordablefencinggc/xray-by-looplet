import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { assertTraceable, rowsWithoutEvidence, unresolvedPaths } from "../../../planning/professional-coverage/evidence-paths.mjs";

const packageDir = import.meta.dirname;
const repoRoot = resolve(packageDir, "..", "..", "..");
const packageRel = "proof/growth/2026-10-22-d11-ocr-sheet-indexing";
const proofCommit = "39b5ce5a83e939b523ecd0989d7499a105b8e421";
const stepsPath = packageRel + "/steps/D-11.md";
const evidencePath = packageRel + "/browser/d11-observation.json";
const registerPaths = [
  "PROFESSIONAL-A-Z-CHECKLIST.md",
  "planning/professional-coverage/validation.json",
  "planning/professional-coverage/audit-crosswalk.test.mjs",
  "public/industry-coverage/index.html",
  "public/industry-coverage/catalogue.json",
  "public/industry-coverage/requirements.csv",
];
const visits = ["01-measure-page-1", "02-sheet-register", "03-rename-form"];
const runNames = ["desktop-1280x800", "tablet-834x1112"];
const captures = runNames.flatMap((run) => visits.map((visit) => `${packageRel}/runs/${run}/${visit}.png`));
const expectedProofFiles = [
  ...registerPaths.filter((path) => !path.endsWith("validation.json")),
  packageRel + "/browser/d11-observation.json",
  packageRel + "/browser/d11-observation.log",
  packageRel + "/browser/d11-observation.mjs",
  packageRel + "/fixture/Synthetic-D11-Plan.pdf",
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
  assert.equal(subject(proofCommit), "proof(d11): assess OCR and sheet indexing as a gap, with a browser observation");
  assert.deepEqual(names(proofCommit), expectedProofFiles);
  assert.ok(names(proofCommit).every((path) => !/LEDGER|master-plan|^src\//.test(path)), "the proof commit changes no source");
});

check("browser-evidence", () => {
  assert.equal(evidence.schema, "xray.d11.observation/v1");
  assert.deepEqual(evidence.browserErrors, []);
  assert.ok(isAncestor(evidence.source.commit, proofCommit), "the observation ran before the proof commit");
  assert.equal(sha256(gitBytes(proofCommit, packageRel + "/fixture/Synthetic-D11-Plan.pdf")), evidence.fixture.sha256);
  assert.equal(evidence.fixture.printedTitles.length, 3);
  assert.deepEqual(evidence.runs.map((entry) => entry.name), runNames);
  for (const entry of evidence.runs) {
    assert.deepEqual(entry.checks.map((item) => item.id), ["no-suggestion-controls"], entry.name);
    assert.equal(entry.screenshots.length, 3, entry.name);
    const check = entry.checks[0];
    assert.deepEqual(check.sheetNames, ["Sheet 1", "Sheet 2", "Sheet 3"]);
    const suggest = /suggest|ocr|detect|read (the )?(title|text)|recogni[sz]e|confidence|uncertain/i;
    assert.ok(check.managerControls.length > 5 && !check.managerControls.some((c) => suggest.test(c)), "the register controls were read and none is a suggestion control");
    assert.ok(!check.formControls.some((c) => suggest.test(c)));
    for (const shot of entry.screenshots) {
      assert.ok(captures.includes(packageRel + "/" + shot.file), "unexpected capture " + shot.file);
      assert.equal(sha256(gitBytes(proofCommit, packageRel + "/" + shot.file)), shot.sha256, shot.file + " bytes differ from the evidence");
    }
  }
});

check("source-search", () => {
  // The only OCR module reads material inventories, and no source file offers sheet-name suggestions.
  const ocrFiles = gitText(["grep", "-l", "-i", "-E", "tesseract|createWorker", "--", "src"]).split("\n").filter(Boolean);
  assert.deepEqual(ocrFiles.filter((path) => /SheetManager|sheetLifecycle|ArchitectSheets/.test(path)), []);
  assert.ok(ocrFiles.includes("src/studio/materialOcr.ts"));
  const suggestLines = gitText(["grep", "-n", "-i", "suggest", "--", "src/studio/SheetManager.tsx", "src/studio/sheetLifecycle.ts"]).split("\n").filter(Boolean);
  assert.ok(suggestLines.every((line) => /discipline/i.test(line)), "the only suggestion in the sheet manager is the discipline name list: " + suggestLines.join(" | ").slice(0, 300));
});

check("coverage-log", () => {
  const coverage = showText(proofCommit, packageRel + "/tests/coverage-tests.log");
  assert.match(coverage, /^# tests 34$/m);
  assert.match(coverage, /^# pass 34$/m);
  assert.match(coverage, /^# fail 0$/m);
  assert.match(showText(proofCommit, packageRel + "/browser/d11-observation.log"), /D-11 observation done at desktop-1280x800 and tablet-834x1112/);
});

check("h1-checklist-row", () => {
  const row = checklist.match(/^- \[( |x)\] \*\*D-11\b[^\n]*$/m);
  assert.ok(row, "missing D-11 row");
  assert.equal(row[1], " ", "a gap row is not ticked");
  assert.match(row[0], /State: gap \(assessed 2026-10-22\)/);
  assert.match(row[0], /proof\/growth\/2026-10-22-d11-ocr-sheet-indexing\/steps\/D-11\.md/);
});

check("register-counts-at-proof-commit", () => {
  assert.equal(checklistRows.length, 375);
  const count = (state) => checklistRows.filter((row) => row.state === state).length;
  assert.equal(count("verified"), 28);
  assert.equal(count("partial"), 90);
  assert.equal(count("gap"), 234);
  assert.equal(count("not-assessed"), 2);
  assert.equal(checklistRows.filter((row) => row.checked).length, 28, "no row was ticked");
  assert.match(checklist, /118 \/ 375 state coverage = 28 verified \+ 90 partial\*\*; planned 1, gaps 234, in-progress 0, dependency-blocked 19, failed 1, not-assessed 2\./);
  assert.equal(validation.verifiedRequirements, 28);
  assert.match(crosswalk, /documentItems\.get\("D-11"\)\?\.state, "gap"/);
  assert.equal(catalogueItems.length, 375);
  const d11 = registerRows.get("D-11");
  assert.equal(d11.state, "gap");
  assert.equal(d11.checked, false);
  assert.equal(catalogueItems.filter((item) => item.state === "gap").length, 234);
  assert.equal(catalogueItems.filter((item) => item.state === "not-assessed").length, 2);
  assert.match(report, /<strong>28<\/strong><span>Acceptance rows checked<\/span>/);
  assert.match(report, /2<\/strong><span>Not assessed<\/span>/);
});

check("register-traceability", () => {
  assert.deepEqual(unresolvedPaths(repoRoot, registerRows), []);
  assert.deepEqual(rowsWithoutEvidence(registerRows), []);
  const tracked = new Set(gitText(["ls-files"]).split("\n").filter(Boolean));
  assert.equal(assertTraceable(repoRoot, registerRows, { isTracked: (path) => tracked.has(path) }).rows, 375);
});

check("proof-record-and-walkthrough", () => {
  assert.match(proofRecord, /^# D-11 - OCR and sheet indexing$/m);
    assert.match(proofRecord, /Jev review pending/);
  assert.match(h1Walkthrough, /D-11 OCR and sheet indexing assessed as a gap/);
  assert.match(h1Walkthrough, /verified stays at 28 \/ 375 \(7\.5%\)/);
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
  register: { verifiedAtProofCommit: 28, partial: 90, gap: 234, notAssessed: 2, coverage: "118 / 375", completion: "28 / 375 (7.5%)" },
  checksList: checks,
};
console.log(JSON.stringify(summary, null, 2));
process.exitCode = failures ? 1 : 0;
