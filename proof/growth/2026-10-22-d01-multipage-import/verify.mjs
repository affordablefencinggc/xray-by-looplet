import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { assertTraceable, rowsWithoutEvidence, unresolvedPaths } from "../../../planning/professional-coverage/evidence-paths.mjs";

const packageDir = import.meta.dirname;
const repoRoot = resolve(packageDir, "..", "..", "..");
const packageRel = "proof/growth/2026-10-22-d01-multipage-import";
const proofCommit = "2b6c9949a80e68284e5322186d1c44274a346172";
const stepsPath = packageRel + "/steps/D-01.md";
const evidencePath = packageRel + "/browser/d01-multipage-import.json";
const fixtures = {
  mixed: { path: packageRel + "/fixture/Synthetic-D01-Mixed-Sizes.pdf", sha256: "ff0932586c28ab65bd406457df6e1feb7708f276b891f53ec4532b9f9cd62867" },
  second: { path: packageRel + "/fixture/Synthetic-D01-Second-File.pdf", sha256: "b240099337bef54a321f5227c6e0fc7a5fa9048ee194ef6c1a0167a48c4a7222" },
};
const registerPaths = [
  "PROFESSIONAL-A-Z-CHECKLIST.md",
  "planning/professional-coverage/validation.json",
  "planning/professional-coverage/audit-crosswalk.test.mjs",
  "public/industry-coverage/index.html",
  "public/industry-coverage/catalogue.json",
  "public/industry-coverage/requirements.csv",
];
const visits = ["01-mixed-p1", "01-mixed-p2", "01-mixed-p3", "01-mixed-p4", "02-reload-p1", "02-reload-p2", "02-reload-p3", "02-reload-p4", "03-second-p1", "03-second-p2", "04-switched-back-p1", "04-switched-back-p2", "04-switched-back-p3", "04-switched-back-p4"];
const runNames = ["desktop-1280x800", "tablet-834x1112"];
const captures = runNames.flatMap((run) => visits.flatMap((visit) => [`${packageRel}/runs/${run}/${visit}.png`, `${packageRel}/runs/${run}/${visit}-drawing.png`]));
const expectedProofFiles = [
  ...registerPaths,
  packageRel + "/browser/d01-multipage-import.json",
  packageRel + "/browser/d01-multipage-import.log",
  packageRel + "/browser/d01-multipage-import.mjs",
  fixtures.mixed.path,
  fixtures.second.path,
  packageRel + "/fixture/make-fixture.mjs",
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
  assert.equal(subject(proofCommit), "proof(d01): tick multi-page import with desktop and tablet browser evidence");
  assert.deepEqual(names(proofCommit), expectedProofFiles);
  assert.ok(names(proofCommit).every((path) => !/LEDGER|master-plan|^src\//.test(path)), "the proof commit changes no source");
});

check("fixtures", () => {
  for (const fixture of Object.values(fixtures)) assert.equal(sha256(gitBytes(proofCommit, fixture.path)), fixture.sha256, fixture.path);
  const generated = JSON.parse(run(process.execPath, [resolve(packageDir, "fixture", "make-fixture.mjs")]).trim());
  assert.deepEqual(generated.map((entry) => entry.sha256), [fixtures.mixed.sha256, fixtures.second.sha256], "the fixture generator is not deterministic");
  assert.equal(gitText(["status", "--porcelain", "--", fixtures.mixed.path, fixtures.second.path]), "", "regenerating the fixtures changed the committed files");
  assert.deepEqual(evidence.fixtures.map((entry) => entry.sha256), [fixtures.mixed.sha256, fixtures.second.sha256]);
  assert.deepEqual(evidence.fixtures[0].pages.map((page) => [page.w, page.h, page.rotate]), [[1191, 842, 0], [595, 842, 0], [2384, 1684, 0], [595, 842, 90]]);
});

check("browser-evidence", () => {
  assert.equal(evidence.schema, "xray.d01.multipage-import/v1");
  assert.deepEqual(evidence.browserErrors, []);
  assert.equal(evidence.source.srcChanges, "");
  assert.ok(isAncestor(evidence.source.commit, proofCommit), "the harness ran on a commit before the proof commit");
  assert.deepEqual(evidence.runs.map((entry) => entry.name), runNames);
  for (const entry of evidence.runs) {
    assert.deepEqual(entry.checks.map((item) => item.id), ["imported-four-pages", "each-page-matches-original", "after-reload", "second-file", "switch-back", "browser-errors"], entry.name);
    assert.equal(entry.screenshots.length, 28, entry.name);
    const imported = entry.checks.find((item) => item.id === "imported-four-pages");
    assert.equal(imported.pageCount, 4);
    assert.equal(imported.sha256, fixtures.mixed.sha256);
    for (const id of ["each-page-matches-original", "after-reload", "switch-back"]) {
      const pages = entry.checks.find((item) => item.id === id).pages;
      assert.deepEqual(pages.map((page) => page.page), [1, 2, 3, 4], `${entry.name} ${id}`);
      for (const page of pages) {
        assert.ok(Math.abs(page.naturalAspect / page.expectedAspect - 1) < 0.01, `${entry.name} ${id} p${page.page} aspect`);
        assert.ok(Math.abs(page.shownAspect / page.expectedAspect - 1) < 0.02, `${entry.name} ${id} p${page.page} shown aspect`);
        assert.equal(page.markerIsRed, true, `${entry.name} ${id} p${page.page} marker`);
      }
      assert.ok(pages[3].natural.width > pages[3].natural.height, "the rotated page is landscape");
      assert.ok(pages[1].natural.width < pages[1].natural.height, "the A4 page is portrait");
    }
    const second = entry.checks.find((item) => item.id === "second-file");
    assert.equal(second.pages.length, 2);
    assert.ok(second.pages.every((page) => page.markerIsRed));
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
  assert.match(showText(proofCommit, packageRel + "/browser/d01-multipage-import.log"), /D-01 acceptance passed at desktop-1280x800 and tablet-834x1112\./);
});

check("h1-checklist-row", () => {
  const row = checklist.match(/^- \[( |x)\] \*\*D-01\b[^\n]*$/m);
  assert.ok(row, "missing D-01 row");
  assert.equal(row[1], "x");
  assert.match(row[0], /State: verified/);
  assert.match(row[0], /Jev review pending/);
  assert.match(row[0], /proof\/growth\/2026-10-22-d01-multipage-import\/steps\/D-01\.md/);
  assert.equal(row[0].includes("not-assessed"), false);
});

check("register-counts-at-proof-commit", () => {
  assert.equal(checklistRows.length, 375);
  const count = (state) => checklistRows.filter((row) => row.state === state).length;
  assert.equal(count("verified"), 21);
  assert.equal(count("partial"), 90);
  assert.equal(count("not-assessed"), 10);
  assert.equal(checklistRows.filter((row) => row.checked).length, 21);
  assert.match(checklist, /111 \/ 375 state coverage = 21 verified \+ 90 partial\*\*; planned 1, gaps 233, in-progress 0, dependency-blocked 19, failed 1, not-assessed 10\./);
  assert.equal(validation.verifiedRequirements, 21);
  assert.match(crosswalk, /assert\.equal\(verified\.length, 21\)/);
  assert.match(crosswalk, /"C-14", "D-01", "D-02"/);
  assert.equal(catalogueItems.length, 375);
  assert.equal(catalogueItems.filter((item) => item.state === "verified").length, 21);
  assert.equal(catalogueItems.filter((item) => item.state === "not-assessed").length, 10);
  const d01 = registerRows.get("D-01");
  assert.equal(d01.state, "verified");
  assert.equal(d01.checked, true);
  assert.ok(d01.evidence.includes(stepsPath));
  assert.match(report, /<strong>21<\/strong><span>Acceptance rows checked<\/span>/);
  assert.match(report, /10<\/strong><span>Not assessed<\/span>/);
});

check("register-traceability", () => {
  assert.deepEqual(unresolvedPaths(repoRoot, registerRows), []);
  assert.deepEqual(rowsWithoutEvidence(registerRows), []);
  const tracked = new Set(gitText(["ls-files"]).split("\n").filter(Boolean));
  assert.equal(assertTraceable(repoRoot, registerRows, { isTracked: (path) => tracked.has(path) }).rows, 375);
});

check("proof-record-and-walkthrough", () => {
  assert.match(proofRecord, /^# D-01 - multi-file and multi-page import$/m);
  assert.match(proofRecord, new RegExp(fixtures.mixed.sha256));
  assert.match(proofRecord, /Jev review pending/);
  assert.match(h1Walkthrough, /D-01 multi-page import proven, 20 to 21 verified/);
  assert.match(h1Walkthrough, /21 \/ 375 \(5\.6%\)/);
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
  register: { verifiedAtProofCommit: 21, partial: 90, notAssessed: 10, coverage: "111 / 375", completion: "21 / 375 (5.6%)" },
  checksList: checks,
};
console.log(JSON.stringify(summary, null, 2));
process.exitCode = failures ? 1 : 0;
