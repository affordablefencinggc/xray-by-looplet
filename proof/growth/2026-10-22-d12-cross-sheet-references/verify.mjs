import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { assertTraceable, rowsWithoutEvidence, unresolvedPaths } from "../../../planning/professional-coverage/evidence-paths.mjs";

const packageDir = import.meta.dirname;
const repoRoot = resolve(packageDir, "..", "..", "..");
const packageRel = "proof/growth/2026-10-22-d12-cross-sheet-references";
const proofCommit = "d9db56c2845e798ecc37b856004737053bfc4e26";
const stepsPath = packageRel + "/steps/D-12.md";
const evidencePath = packageRel + "/browser/d12-observation.json";
const registerPaths = [
  "PROFESSIONAL-A-Z-CHECKLIST.md",
  "planning/professional-coverage/validation.json",
  "planning/professional-coverage/audit-crosswalk.test.mjs",
  "public/industry-coverage/index.html",
  "public/industry-coverage/catalogue.json",
  "public/industry-coverage/requirements.csv",
];
const visits = ["01-drawing-tools", "02-sheets-three"];
const runNames = ["desktop-1280x800", "tablet-834x1112"];
const captures = runNames.flatMap((run) => visits.map((visit) => `${packageRel}/runs/${run}/${visit}.png`));
const expectedProofFiles = [
  ...registerPaths.filter((path) => !path.endsWith("validation.json")),
  packageRel + "/browser/d12-observation.json",
  packageRel + "/browser/d12-observation.log",
  packageRel + "/browser/d12-observation.mjs",
  ...runNames.map((run) => `${packageRel}/runs/${run}/sheet.pdf`),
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
  assert.equal(subject(proofCommit), "proof(d12): assess cross-sheet references and hyperlinks as a gap, with a browser observation");
  assert.deepEqual(names(proofCommit), expectedProofFiles);
  assert.ok(names(proofCommit).every((path) => !/LEDGER|master-plan|^src\//.test(path)), "the proof commit changes no source");
});

check("browser-evidence", () => {
  assert.equal(evidence.schema, "xray.d12.observation/v1");
  assert.deepEqual(evidence.browserErrors, []);
  assert.ok(isAncestor(evidence.source.commit, proofCommit), "the observation ran before the proof commit");
  assert.deepEqual(evidence.runs.map((entry) => entry.name), runNames);
  const pattern = new RegExp(evidence.pattern, "i");
  for (const entry of evidence.runs) {
    assert.deepEqual(entry.checks.map((item) => item.id), ["no-callout-or-link"], entry.name);
    assert.equal(entry.screenshots.length, 2, entry.name);
    const observed = entry.checks[0];
    assert.ok(observed.drawingTools.length >= 8 && observed.drawingTools.includes("Section"));
    assert.ok(observed.toolControlsRead > 20 && observed.sheetControlsRead > 20, "many controls were read");
    assert.equal(observed.activeSheetUnchanged, true);
    assert.equal(observed.pdfAnnotations, 0);
    assert.ok(!observed.drawingTools.some((tool) => pattern.test(tool)));
    const bytes = gitBytes(proofCommit, `${packageRel}/runs/${entry.name}/sheet.pdf`);
    assert.equal(sha256(bytes), observed.pdfSha256);
    const raw = bytes.toString("latin1");
    assert.ok(raw.startsWith("%PDF-") && !/\/Subtype\s*\/Link|\/Annots/.test(raw), "the committed PDF carries no link annotation");
    for (const shot of entry.screenshots) {
      assert.ok(captures.includes(packageRel + "/" + shot.file), "unexpected capture " + shot.file);
      assert.equal(sha256(gitBytes(proofCommit, packageRel + "/" + shot.file)), shot.sha256, shot.file + " bytes differ from the evidence");
    }
  }
});

check("source-search", () => {
  // No source file contains drawing callout, hyperlink or cross-sheet reference code; the model's section is a cut line only.
  const hits = gitText(["grep", "-l", "-i", "-E", "hyperlink|cross-?sheet|goToSheet|sheetReference|detailCallout", "--", "src/studio/architect", "src/studio/SheetManager.tsx", "src/studio/sheetLifecycle.ts"]).split("\n").filter(Boolean);
  assert.deepEqual(hits.filter((path) => !/\.test\.ts$/.test(path)), [], "no callout or cross-sheet code in the architect or sheet sources");
  assert.match(showText(proofCommit, "src/studio/architect/model.ts"), /section: z\.object\(\{ a: point, b: point \}\)\.strict\(\)/);
});

check("coverage-log", () => {
  const coverage = showText(proofCommit, packageRel + "/tests/coverage-tests.log");
  assert.match(coverage, /^# tests 34$/m);
  assert.match(coverage, /^# pass 34$/m);
  assert.match(coverage, /^# fail 0$/m);
  assert.match(showText(proofCommit, packageRel + "/browser/d12-observation.log"), /D-12 observation done at desktop-1280x800 and tablet-834x1112/);
});

check("h1-checklist-row", () => {
  const row = checklist.match(/^- \[( |x)\] \*\*D-12\b[^\n]*$/m);
  assert.ok(row, "missing D-12 row");
  assert.equal(row[1], " ", "a gap row is not ticked");
  assert.match(row[0], /State: gap \(assessed 2026-10-22\)/);
  assert.match(row[0], /proof\/growth\/2026-10-22-d12-cross-sheet-references\/steps\/D-12\.md/);
});

check("register-counts-at-proof-commit", () => {
  assert.equal(checklistRows.length, 375);
  const count = (state) => checklistRows.filter((row) => row.state === state).length;
  assert.equal(count("verified"), 28);
  assert.equal(count("partial"), 90);
  assert.equal(count("gap"), 235);
  assert.equal(count("not-assessed"), 1);
  assert.equal(checklistRows.filter((row) => row.checked).length, 28, "no row was ticked");
  assert.match(checklist, /118 \/ 375 state coverage = 28 verified \+ 90 partial\*\*; planned 1, gaps 235, in-progress 0, dependency-blocked 19, failed 1, not-assessed 1\./);
  assert.equal(validation.verifiedRequirements, 28);
  assert.match(crosswalk, /documentItems\.get\("D-12"\)\?\.state, "gap"/);
  assert.equal(catalogueItems.length, 375);
  const d12 = registerRows.get("D-12");
  assert.equal(d12.state, "gap");
  assert.equal(d12.checked, false);
  assert.equal(catalogueItems.filter((item) => item.state === "gap").length, 235);
  assert.equal(catalogueItems.filter((item) => item.state === "not-assessed").length, 1);
  assert.match(report, /<strong>28<\/strong><span>Acceptance rows checked<\/span>/);
  assert.match(report, /1<\/strong><span>Not assessed<\/span>/);
});

check("register-traceability", () => {
  assert.deepEqual(unresolvedPaths(repoRoot, registerRows), []);
  assert.deepEqual(rowsWithoutEvidence(registerRows), []);
  const tracked = new Set(gitText(["ls-files"]).split("\n").filter(Boolean));
  assert.equal(assertTraceable(repoRoot, registerRows, { isTracked: (path) => tracked.has(path) }).rows, 375);
});

check("proof-record-and-walkthrough", () => {
  assert.match(proofRecord, /^# D-12 - cross-sheet references and hyperlinks$/m);
    assert.match(proofRecord, /Jev review pending/);
  assert.match(h1Walkthrough, /D-12 cross-sheet references and hyperlinks assessed as a gap/);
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
  register: { verifiedAtProofCommit: 28, partial: 90, gap: 235, notAssessed: 1, coverage: "118 / 375", completion: "28 / 375 (7.5%)" },
  checksList: checks,
};
console.log(JSON.stringify(summary, null, 2));
process.exitCode = failures ? 1 : 0;
