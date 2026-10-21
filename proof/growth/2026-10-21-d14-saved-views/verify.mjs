import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { assertTraceable, rowsWithoutEvidence, unresolvedPaths } from "../../../planning/professional-coverage/evidence-paths.mjs";

const packageDir = import.meta.dirname;
const repoRoot = resolve(packageDir, "..", "..", "..");
const packageRel = "proof/growth/2026-10-21-d14-saved-views";
const codeCommit = "bde087ba7b4527f8cb1f55bc9ef4424b2831d586";
const proofCommit = "b32020724733a3ec41d3d28d504f83be91308d36";
const lifecyclePath = "src/studio/sheetLifecycle.ts";
const testPath = "src/studio/sheetBookmarkNavigation.test.ts";
const stepsPath = packageRel + "/steps/D-14.md";
const evidencePath = packageRel + "/browser/d14-saved-views.json";
const fixturePath = packageRel + "/fixture/Synthetic-D14-Plan.pdf";
const fixtureSha256 = "775fc67cf55e0e43073aa76237a70145403d30cad1e8e3403536f10a18396045";
const registerPaths = [
  "PROFESSIONAL-A-Z-CHECKLIST.md",
  "planning/professional-coverage/validation.json",
  "planning/professional-coverage/audit-crosswalk.test.mjs",
  "public/industry-coverage/index.html",
  "public/industry-coverage/catalogue.json",
  "public/industry-coverage/requirements.csv",
];
const steps = ["01-measure-page1-empty", "02-saved-stair-page2", "03-saved-drainage-page3", "04-opened-stair", "05-resized-drainage", "06-reload-opened-drainage", "07-after-remove"];
const runNames = ["desktop-1280x800", "tablet-834x1112"];
const captures = runNames.flatMap((run) => steps.flatMap((step) => [`${packageRel}/runs/${run}/${step}.png`, `${packageRel}/runs/${run}/${step}-drawing.png`]));
const expectedCodeFiles = ["scripts/src-test-files.json", lifecyclePath, testPath].sort();
const expectedProofFiles = [
  "PROFESSIONAL-A-Z-CHECKLIST.md",
  "planning/professional-coverage/audit-crosswalk.test.mjs",
  "planning/professional-coverage/validation.json",
  packageRel + "/browser/d14-saved-views.json",
  packageRel + "/browser/d14-saved-views.log",
  packageRel + "/browser/d14-saved-views.mjs",
  fixturePath,
  packageRel + "/fixture/make-fixture.mjs",
  stepsPath,
  packageRel + "/tests/coverage-tests.log",
  packageRel + "/tests/saved-view-tests.log",
  packageRel + "/tests/typecheck-and-build.log",
  ...captures,
  "public/industry-coverage/catalogue.json",
  "public/industry-coverage/index.html",
  "public/industry-coverage/requirements.csv",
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
const parent = (commit) => gitText(["rev-parse", commit + "^"]);
const names = (commit) => gitText(["show", "--name-only", "--format=", commit]).split("\n").filter(Boolean).sort();
const rootText = (path) => readFileSync(resolve(repoRoot, path), "utf8").replace(/\r\n/g, "\n").trim();
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const asciiOnly = (text) => [...text].every((character) => character.codePointAt(0) <= 126);

const lifecycleSource = showText(codeCommit, lifecyclePath);
const lifecycleBefore = showText(parent(codeCommit), lifecyclePath);
const testSource = showText(codeCommit, testPath);
const testList = JSON.parse(showText(codeCommit, "scripts/src-test-files.json"));
const evidence = JSON.parse(showText(proofCommit, evidencePath));
const savedViewLog = showText(proofCommit, packageRel + "/tests/saved-view-tests.log");
const buildLog = showText(proofCommit, packageRel + "/tests/typecheck-and-build.log");
const coverageLog = showText(proofCommit, packageRel + "/tests/coverage-tests.log");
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
let liveSuite = null;

check("code-commit-scope", () => {
  assert.equal(subject(codeCommit), "fix(d14): keep saved views editable after a sheet change and test restore");
  assert.deepEqual(names(codeCommit), expectedCodeFiles);
  for (const path of expectedCodeFiles) assert.equal(showText(proofCommit, path), showText(codeCommit, path), path + " changed between the code and proof commits");
  for (const path of [lifecyclePath, testPath]) assert.equal(rootText(path), showText(codeCommit, path), path + " changed after the code commit");
});

check("stale-window-fix", () => {
  assert.match(lifecycleSource, /return lifecycleSchema\.parse\(\{\.\.\.value,revision:value\.revision\+1,pages\}\);/);
  assert.match(lifecycleSource, /return lifecycleSchema\.parse\(next\);/);
  assert.match(lifecycleSource, /if \(JSON\.stringify\(current\) !== JSON\.stringify\(previous\)\) throw Error\("Sheet organisation changed in another window/);
  assert.doesNotMatch(lifecycleBefore, /lifecycleSchema\.parse\(next\)/, "the parent already carried the fix");
});

check("navigation-test", () => {
  assert.ok(testList.includes(testPath), "the new suite is registered in scripts/src-test-files.json");
  for (const name of [
    "restores views on two different pages after a reload, a reorder and a grouping, at a different window size",
    "removing one view leaves the other page's view restorable and survives a reload",
    "refuses saved views that belong to a different source revision",
    "refuses tampered or duplicated saved views and does not overwrite the stored text",
  ]) assert.ok(testSource.includes(name), "missing test: " + name);
  assert.match(testSource, /\[2, 0, 1\]/);
  assert.match(testSource, /duplicate identities/);
  assert.match(testSource, /different source/);
});

check("live-saved-view-suite", () => {
  const output = run(process.execPath, ["--experimental-strip-types", "--test", "--test-reporter=tap", testPath, "src/studio/sheetBookmarks.test.ts", "src/studio/sheetLifecycle.test.ts"], { stdio: ["ignore", "pipe", "pipe"] });
  const total = Number(output.match(/^# tests (\d+)$/m)?.[1]), pass = Number(output.match(/^# pass (\d+)$/m)?.[1]), fail = Number(output.match(/^# fail (\d+)$/m)?.[1]);
  liveSuite = { tests: total, pass, fail };
  assert.equal(total, 20);
  assert.equal(pass, 20);
  assert.equal(fail, 0);
});

check("proof-commit-scope", () => {
  assert.equal(subject(proofCommit), "proof(d14): tick saved views with desktop and tablet browser evidence");
  assert.equal(parent(proofCommit), codeCommit);
  assert.deepEqual(names(proofCommit), expectedProofFiles);
  assert.ok(names(proofCommit).every((path) => !/LEDGER|master-plan|^src\//.test(path)));
});

check("fixture", () => {
  assert.equal(sha256(gitBytes(proofCommit, fixturePath)), fixtureSha256);
  const generated = JSON.parse(run(process.execPath, [resolve(packageDir, "fixture", "make-fixture.mjs")]).trim());
  assert.equal(generated.sha256, fixtureSha256, "the fixture generator is not deterministic");
  assert.equal(gitText(["status", "--porcelain", "--", fixturePath]), "", "regenerating the fixture changed the committed file");
  assert.equal(evidence.fixture.sha256, fixtureSha256);
  assert.equal(evidence.fixture.pages, 3);
});

check("browser-evidence", () => {
  assert.equal(evidence.schema, "xray.d14.saved-views/v1");
  assert.equal(evidence.result, "PASS");
  assert.equal(evidence.source.commit, codeCommit);
  assert.equal(evidence.source.srcChanges, "");
  assert.deepEqual(evidence.browserErrors, []);
  assert.deepEqual(evidence.runs.map((entry) => entry.name), runNames);
  for (const entry of evidence.runs) {
    assert.equal(entry.result, "PASS", entry.name);
    assert.equal(entry.profileRemoved, true, entry.name);
    assert.equal(entry.checks.length, 14, entry.name);
    assert.equal(entry.screenshots.length, 14, entry.name);
    const ids = entry.checks.map((item) => item.id);
    for (const id of ["source-opened-in-measure", "save-Stair detail", "save-Drainage pit", "navigated-away-and-reset", "open-stair-from-page1", "open-drainage-from-page2", "resize-back-keeps-drainage", "reload-keeps-both-views", "reload-open-stair", "reload-open-drainage", "remove-persists-after-reload", "after-remove-open-drainage", "browser-errors"]) {
      assert.ok(ids.includes(id), `${entry.name} is missing ${id}`);
    }
    for (const item of entry.checks.filter((row) => row.id.startsWith("save-"))) {
      assert.ok(item.zoom > 1.2, `${entry.name} ${item.id} zoom`);
      assert.ok(Math.abs(item.storedCentre.x - item.detail.x) < 0.02 && Math.abs(item.storedCentre.y - item.detail.y) < 0.02, `${entry.name} ${item.id} is centred on its detail`);
    }
    assert.deepEqual(entry.checks.filter((row) => row.id.startsWith("save-")).map((row) => row.pageIndex), [1, 2]);
    for (const item of entry.checks.filter((row) => row.error)) {
      assert.ok(item.error.x < 0.003 && item.error.y < 0.003, `${entry.name} ${item.id} restore error`);
    }
    assert.equal(entry.checks.find((row) => row.id === "navigated-away-and-reset").zoom, 1);
    for (const shot of entry.screenshots) {
      assert.ok(captures.includes(shot.file.startsWith("runs/") ? packageRel + "/" + shot.file : shot.file), "unexpected capture " + shot.file);
      assert.equal(sha256(gitBytes(proofCommit, packageRel + "/" + shot.file)), shot.sha256, shot.file + " bytes differ from the evidence");
    }
  }
});

check("gate-logs", () => {
  assert.match(savedViewLog, /^ℹ tests 20$/m);
  assert.match(savedViewLog, /^ℹ pass 20$/m);
  assert.match(savedViewLog, /^ℹ fail 0$/m);
  assert.match(savedViewLog, /^EXIT=0$/m);
  assert.match(buildLog, /^# npx tsc --noEmit$/m);
  assert.match(buildLog, /^# npm run build$/m);
  assert.equal([...buildLog.matchAll(/^EXIT=(\d+)$/gm)].map((match) => match[1]).join(","), "0,0");
  assert.match(coverageLog, /^ℹ tests 34$/m);
  assert.match(coverageLog, /^ℹ pass 34$/m);
  assert.match(coverageLog, /^ℹ fail 0$/m);
  assert.match(coverageLog, /^EXIT=0$/m);
});

check("h1-checklist-row", () => {
  const row = checklist.match(/^- \[( |x)\] \*\*D-14\b[^\n]*$/m);
  assert.ok(row, "missing D-14 row");
  assert.equal(row[1], "x");
  assert.match(row[0], /State: verified/);
  assert.match(row[0], /Jev review pending/);
  assert.match(row[0], /Code commit `bde087ba`/);
  assert.match(row[0], /src\/studio\/sheetBookmarkNavigation\.test\.ts/);
  assert.match(row[0], /proof\/growth\/2026-10-21-d14-saved-views\/steps\/D-14\.md/);
  assert.equal(row[0].includes("not-assessed"), false);
});

check("register-counts", () => {
  assert.equal(checklistRows.length, 375);
  const count = (state) => checklistRows.filter((row) => row.state === state).length;
  assert.equal(count("verified"), 19);
  assert.equal(count("partial"), 90);
  assert.equal(count("not-assessed"), 12);
  assert.equal(checklistRows.filter((row) => row.checked).length, 19);
  assert.match(checklist, /^\| verified \| 19 \|/m);
  assert.match(checklist, /^\| not-assessed \| 12 \|/m);
  assert.match(checklist, /109 \/ 375 state coverage = 19 verified \+ 90 partial\*\*; planned 1, gaps 233, in-progress 0, dependency-blocked 19, failed 1, not-assessed 12\./);
  assert.match(checklist, /^\*\*19 A.Z rows carry a verified state, and 19 rows are ticked:[^\n]*`D-14`/m);
  assert.match(checklist, /D-01, D-03.D-08, D-10.D-13 and D-15 require fresh row-specific review/);
  assert.equal(validation.verifiedRequirements, 19);
  assert.match(crosswalk, /assert\.equal\(verified\.length, 19\)/);
  assert.match(crosswalk, /"D-09", "D-14", "E-03"/);
  assert.match(crosswalk, /12<\/strong><span>Not assessed<\/span>/);
  assert.equal(catalogueItems.length, 375);
  assert.equal(catalogueItems.filter((item) => item.state === "verified").length, 19);
  assert.equal(catalogueItems.filter((item) => item.state === "not-assessed").length, 12);
  assert.equal(catalogueItems.filter((item) => item.checked).length, 19);
  const d14 = registerRows.get("D-14");
  assert.equal(d14.state, "verified");
  assert.equal(d14.checked, true);
  assert.ok(d14.evidence.includes(stepsPath));
  assert.ok(d14.code.includes(testPath));
  assert.match(report, /<strong>19<\/strong><span>Acceptance rows checked<\/span>/);
  assert.match(report, /<strong>19<\/strong><span>Rows assessed as verified<\/span>/);
  assert.match(report, /12<\/strong><span>Not assessed<\/span>/);
});

check("register-traceability", () => {
  assert.deepEqual(unresolvedPaths(repoRoot, registerRows), []);
  assert.deepEqual(rowsWithoutEvidence(registerRows), []);
  const tracked = new Set(gitText(["ls-files"]).split("\n").filter(Boolean));
  assert.equal(assertTraceable(repoRoot, registerRows, { isTracked: (path) => tracked.has(path) }).rows, 375);
});

check("h1-proof-record-and-walkthrough", () => {
  assert.match(proofRecord, /^# D-14 - bookmarks and saved views$/m);
  assert.match(proofRecord, /`bde087ba`/);
  assert.match(proofRecord, /20\/20/);
  assert.match(proofRecord, new RegExp(fixtureSha256));
  assert.match(proofRecord, /Jev review pending/);
  assert.match(h1Walkthrough, /D-14 saved views proven, 18 to 19 verified/);
  assert.match(h1Walkthrough, /19 \/ 375 \(5\.1%\)/);
  assert.match(currentSteps, new RegExp(proofCommit));
  assert.match(currentSteps, /Commit-pinned verification/);
  assert.match(currentWalkthrough, new RegExp("Proof commit: `" + proofCommit + "`"));
  assert.match(currentWalkthrough, /verification\.log/);
  for (const [label, text] of [["proof record", proofRecord], ["addendum record", currentSteps]]) assert.equal(asciiOnly(text), true, label + " contains non-ASCII");
});

check("addendum-scope", () => {
  for (const path of registerPaths) assert.equal(rootText(path), showText(proofCommit, path), "addendum changed " + path);
  const scoped = gitText(["diff", "--name-only", proofCommit, "--", packageRel, lifecyclePath, testPath, "src/studio/sheetBookmarks.ts", "src/studio/SourceSheetBookmarks.tsx", "PROFESSIONAL-A-Z-CHECKLIST.md", "planning/professional-coverage", "public/industry-coverage", "walkthrough.md"]).split("\n").filter(Boolean);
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
  source: { codeCommit, codeSubject: subject(codeCommit), proofCommit, proofSubject: subject(proofCommit) },
  liveSuite,
  browser: { runs: evidence.runs.map((entry) => ({ name: entry.name, result: entry.result, checks: entry.checks.length, screenshots: entry.screenshots.length })), browserErrors: evidence.browserErrors.length },
  register: {
    verified: checklistRows.filter((row) => row.state === "verified").length,
    partial: checklistRows.filter((row) => row.state === "partial").length,
    notAssessed: checklistRows.filter((row) => row.state === "not-assessed").length,
    checked: checklistRows.filter((row) => row.checked).length,
    coverage: "109 / 375",
    completion: "19 / 375 (5.1%)",
  },
  checksList: checks,
};
console.log(JSON.stringify(summary, null, 2));
process.exitCode = failures ? 1 : 0;
