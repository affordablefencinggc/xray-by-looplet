import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { assertTraceable, rowsWithoutEvidence, unresolvedPaths } from "../../../planning/professional-coverage/evidence-paths.mjs";

const packageDir = import.meta.dirname;
const repoRoot = resolve(packageDir, "..", "..", "..");
const packageRel = "proof/growth/2026-10-22-t03-sheet-set-totals";
const codeCommit = "7ccde7998ebafba41da45a3bad4a17ab9574ebd7";
const codeCommit2 = "6837d02e2e4ffd5bae28179ae5b0f65f91b5291c";
const impactPath = "src/studio/MarkupQuantity.tsx";
const componentPath = "src/studio/SourceAreaEditor.tsx";
const testPath = "src/studio/MarkupQuantity.test.ts";
const proofCommit = "af6331a5ed10173ee6af4b335b305633bd8bcecc";
const stepsPath = packageRel + "/steps/T-03.md";
const evidencePath = packageRel + "/browser/t03-sheet-set-totals.json";
const registerPaths = [
  "PROFESSIONAL-A-Z-CHECKLIST.md",
  "planning/professional-coverage/validation.json",
  "planning/professional-coverage/audit-crosswalk.test.mjs",
  "public/industry-coverage/index.html",
  "public/industry-coverage/catalogue.json",
  "public/industry-coverage/requirements.csv",
];
const visits = ["01-sheet-1-measured", "02-sheet-2-measured", "03-sheet-3-measured", "04-item-totals", "05-after-reload"];
const runNames = ["desktop-1280x800", "tablet-834x1112"];
const captures = runNames.flatMap((run) => visits.map((visit) => `${packageRel}/runs/${run}/${visit}.png`));
const expectedProofFiles = [
  ...registerPaths,
  packageRel + "/browser/t03-sheet-set-totals.json",
  packageRel + "/browser/t03-sheet-set-totals.log",
  packageRel + "/browser/t03-sheet-set-totals.mjs",
  packageRel + "/fixture/Synthetic-T03-Sheet-Set.pdf",
  packageRel + "/fixture/geometry.mjs",
  packageRel + "/fixture/make-fixture.mjs",
  ...runNames.map((run) => `${packageRel}/runs/${run}/takeoff-items-Synthetic-T03-Sheet-Set.csv`),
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
  assert.equal(subject(codeCommit), "fix(t03): show a measured area to two decimals in the measurements list");
  assert.equal(subject(codeCommit2), "fix(t03): report classified source areas to two decimals in the area panel");
  assert.deepEqual(names(codeCommit).filter((path) => !path.startsWith(packageRel + "/")), [impactPath, testPath].sort());
  assert.deepEqual(names(codeCommit2).filter((path) => !path.startsWith(packageRel + "/")), [componentPath]);
  assert.ok(isAncestor(codeCommit, codeCommit2) && isAncestor(codeCommit2, proofCommit));
  for (const path of [impactPath, testPath, componentPath]) assert.equal(rootText(path), showText(codeCommit2, path), path + " changed after the code commits");
  assert.match(showText(codeCommit, impactPath), /areaQuantity\.toFixed\(2\)\} m²/);
  assert.doesNotMatch(showText(codeCommit + "^", impactPath), /areaQuantity\.toFixed/, "the parent printed the raw float");
  assert.match(showText(codeCommit2, componentPath), /projectedAreaM2\.toFixed\(2\)/);
  assert.match(showText(codeCommit2, componentPath), /measured\.value\.toFixed\(2\)/);
  assert.doesNotMatch(showText(codeCommit2 + "^", componentPath), /projectedAreaM2\.toFixed/, "the parent printed the raw float");
});

check("live-markup-suite", () => {
  const output = run(process.execPath, ["--experimental-strip-types", "--test", "--test-reporter=tap", testPath, "src/studio/takeoffItems.test.ts", "src/studio/TakeoffItemsView.test.ts"], { stdio: ["ignore", "pipe", "pipe"] });
  assert.match(output, /^# fail 0$/m);
  assert.match(output, /T-03: shows a measured area to two decimals/);
});

check("h0-logs", () => {
  const read = (commit, name) => showText(commit, packageRel + "/h0/" + name);
  const mutation = read(codeCommit, "mutation.log");
  assert.match(mutation, /✖ T-03: shows a measured area to two decimals/);
  assert.match(mutation, /^\S fail 1$/m);
  assert.match(read(codeCommit, "takeoff-tests.log"), /^\S pass 66$/m);
  assert.match(read(codeCommit, "typecheck.log"), /^EXIT=0$/m);
  assert.match(read(codeCommit, "src-tests.log"), /^EXIT=0$/m);
  assert.match(read(codeCommit2, "before-fix-area-panel.log"), /areas are reported to two decimals: 62\.5 m² \| 62\.5 m²/);
  assert.match(read(codeCommit2, "typecheck-area-panel.log"), /^EXIT=0$/m);
  assert.match(read(codeCommit2, "src-tests-area-panel.log"), /^EXIT=0$/m);
});

check("proof-commit-scope", () => {
  assert.equal(subject(proofCommit), "proof(t03): tick lengths, perimeters and counts with desktop and tablet browser evidence");
  assert.deepEqual(names(proofCommit), expectedProofFiles);
  assert.ok(names(proofCommit).every((path) => !/LEDGER|master-plan|^src\//.test(path)), "the proof commit changes no source");
});

check("browser-evidence", () => {
  assert.equal(evidence.schema, "xray.t03.sheet-set-totals/v1");
  assert.deepEqual(evidence.browserErrors, []);
  assert.equal(evidence.source.srcChanges, "");
  assert.ok(isAncestor(codeCommit2, evidence.source.commit), "the harness ran on or after the second code commit");
  assert.ok(isAncestor(evidence.source.commit, proofCommit), "the harness ran before the proof commit");
  assert.equal(sha256(gitBytes(proofCommit, packageRel + "/fixture/Synthetic-T03-Sheet-Set.pdf")), evidence.fixture.sha256);
  assert.deepEqual(evidence.fixture.expected.rows.map((row) => [row.runM, row.perimeterM, row.areaM2, row.count]), [[32.5, 32.5, 62.5, 3], [25, 25, 37.5, 2], [47.5, 0, 0, 4]]);
  assert.equal(evidence.fixture.expected.lengthM, 105); assert.equal(evidence.fixture.expected.areaM2, 100); assert.equal(evidence.fixture.expected.count, 9);
  assert.deepEqual(evidence.runs.map((entry) => entry.name), runNames);
  const within = (a, b, rel) => Math.abs(a - b) <= Math.max(0.01, b * rel);
  for (const entry of evidence.runs) {
    assert.deepEqual(entry.checks.map((item) => item.id), ["per-sheet-measurements-match-fixture", "item-totals-on-screen", "summary-csv", "reload"], entry.name);
    assert.equal(entry.screenshots.length, 5, entry.name);
    const sheets = entry.checks.find((item) => item.id === "per-sheet-measurements-match-fixture").sheets;
    assert.deepEqual(sheets.map((sheet) => sheet.mPerPt), [0.025, 0.025, 0.05], "each sheet calibrated to its own scale bar exactly");
    sheets.forEach((sheet) => {
      assert.ok(within(sheet.measured.lengthM, sheet.expected.lengthM, 0.001));
      assert.ok(within(sheet.measured.areaM2, sheet.expected.areaM2, 0.002));
      assert.equal(sheet.measured.count, sheet.expected.count);
    });
    const items = entry.checks.find((item) => item.id === "item-totals-on-screen").items;
    assert.ok(within(items["Boundary fence"].total, 105, 0.001) && within(items["Slab edge"].total, 57.5, 0.001) && within(items["Floor slab"].total, 100, 0.002) && items["Posts"].total === 9);
    const csvPath = `${packageRel}/runs/${entry.name}/takeoff-items-Synthetic-T03-Sheet-Set.csv`;
    const lines = showText(proofCommit, csvPath).replace(/^﻿/, "").split("\n").filter(Boolean);
    const header = lines[0].split(",").map((c) => c.replace(/"/g, ""));
    const rows = lines.slice(1).map((line) => Object.fromEntries(line.split(",").map((c, k) => [header[k], c.replace(/^"|"$/g, "")])));
    const total = (item) => Number(rows.find((r) => r.Item === item && r.Sheet === "all").Quantity);
    assert.ok(within(total("Boundary fence"), 105, 0.001) && within(total("Slab edge"), 57.5, 0.001) && within(total("Floor slab"), 100, 0.002) && total("Posts") === 9, "the committed summary CSV carries the totals");
    assert.deepEqual(entry.checks.find((item) => item.id === "summary-csv").totals, { "Boundary fence": total("Boundary fence"), "Slab edge": total("Slab edge"), "Floor slab": total("Floor slab"), Posts: 9 });
    for (const shot of entry.screenshots) {
      assert.ok(captures.includes(packageRel + "/" + shot.file), "unexpected capture " + shot.file);
      assert.equal(sha256(gitBytes(proofCommit, packageRel + "/" + shot.file)), shot.sha256, shot.file + " bytes differ from the evidence");
    }
  }
});

check("fixture-regenerates", () => {
  const generated = JSON.parse(run(process.execPath, [resolve(packageDir, "fixture", "make-fixture.mjs")]).trim());
  assert.equal(generated.sha256, evidence.fixture.sha256, "the fixture generator is deterministic");
  assert.equal(gitText(["status", "--porcelain", "--", packageRel + "/fixture/Synthetic-T03-Sheet-Set.pdf"]), "", "regenerating the fixture changed the committed file");
});

check("coverage-log", () => {
  const coverage = showText(proofCommit, packageRel + "/tests/coverage-tests.log");
  assert.match(coverage, /^# tests 34$/m);
  assert.match(coverage, /^# pass 34$/m);
  assert.match(coverage, /^# fail 0$/m);
  assert.match(showText(proofCommit, packageRel + "/browser/t03-sheet-set-totals.log"), /T-03 acceptance passed at desktop-1280x800 and tablet-834x1112\./);
});

check("h1-checklist-row", () => {
  const row = checklist.match(/^- \[( |x)\] \*\*T-03\b[^\n]*$/m);
  assert.ok(row, "missing T-03 row");
  assert.equal(row[1], "x");
  assert.match(row[0], /State: verified/);
  assert.match(row[0], /Jev review pending/);
  assert.match(row[0], /proof\/growth\/2026-10-22-t03-sheet-set-totals\/steps\/T-03\.md/);
  assert.equal(row[0].includes("not-assessed"), false);
});

check("register-counts-at-proof-commit", () => {
  assert.equal(checklistRows.length, 375);
  const count = (state) => checklistRows.filter((row) => row.state === state).length;
  assert.equal(count("verified"), 31);
  assert.equal(count("partial"), 88);
  assert.equal(count("not-assessed"), 0);
  assert.equal(checklistRows.filter((row) => row.checked).length, 31);
  assert.match(checklist, /119 \/ 375 state coverage = 31 verified \+ 88 partial\*\*; planned 1, gaps 235, in-progress 0, dependency-blocked 19, failed 1, not-assessed 0\./);
  assert.equal(validation.verifiedRequirements, 31);
  assert.match(crosswalk, /assert\.equal\(verified\.length, 31\)/);
  assert.match(crosswalk, /"T-01", "T-03", "T-09"/);
  assert.equal(catalogueItems.length, 375);
  assert.equal(catalogueItems.filter((item) => item.state === "verified").length, 31);
  assert.equal(catalogueItems.filter((item) => item.state === "not-assessed").length, 0);
  const t03 = registerRows.get("T-03");
  assert.equal(t03.state, "verified");
  assert.equal(t03.checked, true);
  assert.ok(t03.evidence.includes(stepsPath));
  assert.match(report, /<strong>31<\/strong><span>Acceptance rows checked<\/span>/);
  assert.match(report, /0<\/strong><span>Not assessed<\/span>/);
});

check("register-traceability", () => {
  assert.deepEqual(unresolvedPaths(repoRoot, registerRows), []);
  assert.deepEqual(rowsWithoutEvidence(registerRows), []);
  const tracked = new Set(gitText(["ls-files"]).split("\n").filter(Boolean));
  assert.equal(assertTraceable(repoRoot, registerRows, { isTracked: (path) => tracked.has(path) }).rows, 375);
});

check("proof-record-and-walkthrough", () => {
  assert.match(proofRecord, /^# T-03 - lengths, perimeters and counts$/m);
    assert.match(proofRecord, /`7ccde799`/);
  assert.match(proofRecord, /Jev review pending/);
  assert.match(h1Walkthrough, /T-03 lengths, perimeters and counts proven, 30 to 31 verified/);
  assert.match(h1Walkthrough, /31 \/ 375 \(8\.3%\)/);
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
  source: { codeCommit, codeCommit2, proofCommit, proofSubject: subject(proofCommit), browserRunCommit: evidence.source.commit },
  browser: { runs: evidence.runs.map((entry) => ({ name: entry.name, checks: entry.checks.length, screenshots: entry.screenshots.length })), browserErrors: evidence.browserErrors.length },
  register: { verifiedAtProofCommit: 31, partial: 88, notAssessed: 0, coverage: "119 / 375", completion: "31 / 375 (8.3%)" },
  checksList: checks,
};
console.log(JSON.stringify(summary, null, 2));
process.exitCode = failures ? 1 : 0;
