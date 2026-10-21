import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { assertTraceable, rowsWithoutEvidence, unresolvedPaths } from "../../../planning/professional-coverage/evidence-paths.mjs";

const packageDir = import.meta.dirname;
const repoRoot = resolve(packageDir, "..", "..", "..");
const packageRel = "proof/growth/2026-10-22-d06-reorder-group-sheets";
const proofCommit = "3c5d3e132d9c18d7cfb31d324e56a3a9fb067a2e";
const stepsPath = packageRel + "/steps/D-06.md";
const evidencePath = packageRel + "/browser/d06-reorder-group.json";
const registerPaths = [
  "PROFESSIONAL-A-Z-CHECKLIST.md",
  "planning/professional-coverage/validation.json",
  "planning/professional-coverage/audit-crosswalk.test.mjs",
  "public/industry-coverage/index.html",
  "public/industry-coverage/catalogue.json",
  "public/industry-coverage/requirements.csv",
];
const visits = ["01-disciplines-assigned", "02-grouped", "03-reordered", "04-after-browser-restart", "05-civil-filter"];
const runNames = ["desktop-1280x800", "tablet-834x1112"];
const captures = runNames.flatMap((run) => visits.map((visit) => `${packageRel}/runs/${run}/${visit}.png`));
const expectedProofFiles = [
  ...registerPaths,
  packageRel + "/browser/d06-reorder-group.json",
  packageRel + "/browser/d06-reorder-group.log",
  packageRel + "/browser/d06-reorder-group.mjs",
  packageRel + "/fixture/Synthetic-D06-Plan.pdf",
  ...runNames.map((run) => `${packageRel}/runs/${run}/Synthetic-D06-Plan_pdf.sheet-register.json`),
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
  assert.equal(subject(proofCommit), "proof(d06): tick reorder and group sheets with desktop and tablet browser evidence");
  assert.deepEqual(names(proofCommit), expectedProofFiles);
  assert.ok(names(proofCommit).every((path) => !/LEDGER|master-plan|^src\//.test(path)), "the proof commit changes no source");
});

check("browser-evidence", () => {
  assert.equal(evidence.schema, "xray.d06.reorder-group/v1");
  assert.deepEqual(evidence.browserErrors, []);
  assert.equal(evidence.source.srcChanges, "");
  assert.ok(isAncestor(evidence.source.commit, proofCommit), "the harness ran before the proof commit");
  assert.equal(sha256(gitBytes(proofCommit, packageRel + "/fixture/Synthetic-D06-Plan.pdf")), evidence.fixture.sha256);
  assert.deepEqual(evidence.runs.map((entry) => entry.name), runNames);
  for (const entry of evidence.runs) {
    assert.deepEqual(entry.checks.map((item) => item.id), ["grouped", "reordered", "export-matches-screen", "restart", "filter"], entry.name);
    assert.equal(entry.screenshots.length, 5, entry.name);
    assert.deepEqual(entry.checks.find((item) => item.id === "grouped").order, [2, 3, 1]);
    assert.deepEqual(entry.checks.find((item) => item.id === "grouped").headings, ["Architecture", "Civil", "Electrical"]);
    const reordered = entry.checks.find((item) => item.id === "reordered");
    assert.deepEqual(reordered.rows.map((row) => row.page), [2, 1, 3]);
    assert.deepEqual(reordered.rows.map((row) => row.discipline), ["Architecture", "Electrical", "Civil"]);
    const exported = entry.checks.find((item) => item.id === "export-matches-screen");
    assert.deepEqual(exported.sheets.map((sheet) => sheet.originalPage), [2, 1, 3]);
    assert.deepEqual(exported.sheets.map((sheet) => sheet.discipline), ["Architecture", "Electrical", "Civil"]);
    const file = gitBytes(proofCommit, `${packageRel}/runs/${entry.name}/Synthetic-D06-Plan_pdf.sheet-register.json`).toString("utf8");
    assert.equal(sha256(file), exported.exportSha256, "the committed export is the one the run recorded");
    assert.equal(JSON.parse(file).source.sha256, evidence.fixture.sha256);
    assert.equal(entry.checks.find((item) => item.id === "restart").exportSha256, exported.exportSha256, "the export is byte-identical after the restart");
    assert.deepEqual(entry.checks.find((item) => item.id === "restart").rows, reordered.rows);
    assert.deepEqual(entry.checks.find((item) => item.id === "filter").shown, [3]);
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
  assert.match(showText(proofCommit, packageRel + "/browser/d06-reorder-group.log"), /D-06 acceptance passed at desktop-1280x800 and tablet-834x1112\./);
});

check("h1-checklist-row", () => {
  const row = checklist.match(/^- \[( |x)\] \*\*D-06\b[^\n]*$/m);
  assert.ok(row, "missing D-06 row");
  assert.equal(row[1], "x");
  assert.match(row[0], /State: verified/);
  assert.match(row[0], /Jev review pending/);
  assert.match(row[0], /proof\/growth\/2026-10-22-d06-reorder-group-sheets\/steps\/D-06\.md/);
  assert.equal(row[0].includes("not-assessed"), false);
});

check("register-counts-at-proof-commit", () => {
  assert.equal(checklistRows.length, 375);
  const count = (state) => checklistRows.filter((row) => row.state === state).length;
  assert.equal(count("verified"), 25);
  assert.equal(count("partial"), 90);
  assert.equal(count("not-assessed"), 6);
  assert.equal(checklistRows.filter((row) => row.checked).length, 25);
  assert.match(checklist, /115 \/ 375 state coverage = 25 verified \+ 90 partial\*\*; planned 1, gaps 233, in-progress 0, dependency-blocked 19, failed 1, not-assessed 6\./);
  assert.equal(validation.verifiedRequirements, 25);
  assert.match(crosswalk, /assert\.equal\(verified\.length, 25\)/);
  assert.match(crosswalk, /"D-01", "D-02", "D-03", "D-04", "D-05", "D-06"/);
  assert.equal(catalogueItems.length, 375);
  assert.equal(catalogueItems.filter((item) => item.state === "verified").length, 25);
  assert.equal(catalogueItems.filter((item) => item.state === "not-assessed").length, 6);
  const d06 = registerRows.get("D-06");
  assert.equal(d06.state, "verified");
  assert.equal(d06.checked, true);
  assert.ok(d06.evidence.includes(stepsPath));
  assert.match(report, /<strong>25<\/strong><span>Acceptance rows checked<\/span>/);
  assert.match(report, /6<\/strong><span>Not assessed<\/span>/);
});

check("register-traceability", () => {
  assert.deepEqual(unresolvedPaths(repoRoot, registerRows), []);
  assert.deepEqual(rowsWithoutEvidence(registerRows), []);
  const tracked = new Set(gitText(["ls-files"]).split("\n").filter(Boolean));
  assert.equal(assertTraceable(repoRoot, registerRows, { isTracked: (path) => tracked.has(path) }).rows, 375);
});

check("proof-record-and-walkthrough", () => {
  assert.match(proofRecord, /^# D-06 - reorder and group sheets$/m);
    assert.match(proofRecord, /Jev review pending/);
  assert.match(h1Walkthrough, /D-06 reorder and group sheets proven, 24 to 25 verified/);
  assert.match(h1Walkthrough, /25 \/ 375 \(6\.7%\)/);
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
  register: { verifiedAtProofCommit: 25, partial: 90, notAssessed: 6, coverage: "115 / 375", completion: "25 / 375 (6.7%)" },
  checksList: checks,
};
console.log(JSON.stringify(summary, null, 2));
process.exitCode = failures ? 1 : 0;
