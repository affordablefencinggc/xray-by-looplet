import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { assertTraceable, rowsWithoutEvidence, unresolvedPaths } from "../../../planning/professional-coverage/evidence-paths.mjs";

const packageDir = import.meta.dirname;
const repoRoot = resolve(packageDir, "..", "..", "..");
const packageRel = "proof/growth/2026-10-22-d15-revision-delta";
const codeCommit = "8be7b0c26ba61cd52a46415eb6deb906255b8f18";
const proofCommit = "1b01fba8ba77be2047ca1dc9030df3e1eb57f4fc";
const deltaPath = "src/studio/architect/revisionDelta.ts";
const testPath = "src/studio/architect/revisionDeltaIssues.test.ts";
const stepsPath = packageRel + "/steps/D-15.md";
const evidencePath = packageRel + "/browser/d15-revision-delta.json";
const registerPaths = [
  "PROFESSIONAL-A-Z-CHECKLIST.md",
  "planning/professional-coverage/validation.json",
  "planning/professional-coverage/audit-crosswalk.test.mjs",
  "public/industry-coverage/index.html",
  "public/industry-coverage/catalogue.json",
  "public/industry-coverage/requirements.csv",
];
const shotNames = ["01-default-rev-a-vs-working", "02-rev-a-vs-rev-b", "02b-rev-a-vs-rev-b-wall-run", "03-overlay-clouds-aligned", "04-rev-a-vs-working-draft", "05-rev-b-vs-working-draft", "06-after-reload-rev-a-vs-b"];
const runNames = ["desktop-1280x800", "tablet-834x1112"];
const captures = runNames.flatMap((run) => shotNames.map((name) => `${packageRel}/runs/${run}/${name}.png`));
const expectedCodeFiles = ["scripts/src-test-files.json", deltaPath, testPath].sort();
const expectedProofFiles = [
  ...registerPaths.filter((path) => path !== "walkthrough.md"),
  packageRel + "/browser/d15-revision-delta.json",
  packageRel + "/browser/d15-revision-delta.log",
  packageRel + "/browser/d15-revision-delta.mjs",
  packageRel + "/browser/d15-seed.mjs",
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

const deltaSource = showText(codeCommit, deltaPath);
const testSource = showText(codeCommit, testPath);
const testList = JSON.parse(showText(codeCommit, "scripts/src-test-files.json"));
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
let liveSuite = null;

check("code-commit-scope", () => {
  assert.equal(subject(codeCommit), "fix(d15): compare revision elements by canonical JSON, not key order");
  assert.deepEqual(names(codeCommit), expectedCodeFiles);
  assert.ok(isAncestor(codeCommit, proofCommit), "the code commit is an ancestor of the proof commit");
  for (const path of [deltaPath, testPath]) assert.equal(rootText(path), showText(codeCommit, path), path + " changed after the code commit");
});

check("key-order-fix", () => {
  assert.match(deltaSource, /canonical/i);
  assert.ok(testList.includes(testPath), "the new suite is registered in scripts/src-test-files.json");
  for (const name of [
    "two issued revisions report added, removed and changed geometry by element",
    "the quantity variance table carries exact baseline, target, variance and status per row",
    "comparing the working design ignores key order in otherwise identical elements",
    "comparing issues leaves both stored issue records unchanged",
  ]) assert.ok(testSource.includes(name), "missing test: " + name);
});

check("live-delta-suites", () => {
  const output = run(process.execPath, ["--experimental-strip-types", "--test", "--test-reporter=tap", testPath, "src/studio/architect/revisionDelta.test.ts"], { stdio: ["ignore", "pipe", "pipe"] });
  const total = Number(output.match(/^# tests (\d+)$/m)?.[1]), pass = Number(output.match(/^# pass (\d+)$/m)?.[1]), fail = Number(output.match(/^# fail (\d+)$/m)?.[1]);
  liveSuite = { tests: total, pass, fail };
  assert.equal(total, 14);
  assert.equal(pass, 14);
  assert.equal(fail, 0);
});

check("h0-gate-and-mutation-logs", () => {
  const read = (name) => showText(proofCommit, packageRel + "/h0/" + name);
  const mutation = read("mutation.log");
  assert.match(mutation, /✖ comparing the working design ignores key order in otherwise identical elements/);
  assert.match(mutation, /^ℹ pass 3$/m);
  assert.match(mutation, /^ℹ fail 1$/m);
  assert.match(mutation, /\+\s+11\n/);
  const delta = read("delta-tests.log");
  assert.match(delta, /^ℹ pass 14$/m);
  assert.match(delta, /^ℹ fail 0$/m);
  assert.match(delta, /^EXIT=0$/m);
  assert.match(read("src-tests.log"), /^EXIT=0$/m);
  assert.match(read("typecheck.log"), /^EXIT=0$/m);
});

check("proof-commit-scope", () => {
  assert.equal(subject(proofCommit), "proof(d15): tick revision delta with desktop and tablet browser evidence");
  assert.deepEqual(names(proofCommit), expectedProofFiles);
  assert.ok(names(proofCommit).every((path) => !/LEDGER|master-plan|^src\//.test(path)));
});

check("browser-evidence", () => {
  assert.equal(evidence.schema, "xray.d15.revision-delta/v1");
  assert.deepEqual(evidence.browserErrors, []);
  assert.equal(evidence.source.srcChanges, "");
  assert.ok(isAncestor(codeCommit, evidence.source.commit), "the harness ran on or after the code commit");
  assert.equal(gitText(["diff", "--name-only", codeCommit, evidence.source.commit, "--", "src/studio/architect"]), "", "the architect source changed between the fix and the browser run");
  assert.deepEqual(evidence.runs.map((entry) => entry.name), runNames);
  for (const entry of evidence.runs) {
    assert.equal(entry.checks.length, 6, entry.name);
    assert.equal(entry.screenshots.length, 7, entry.name);
    assert.deepEqual(entry.checks.map((item) => item.id), ["default-baseline-target", "rev-a-vs-b", "overlay", "rev-a-vs-working", "rev-b-vs-working", "reload-and-records"], entry.name);
    const ab = entry.checks.find((item) => item.id === "rev-a-vs-b");
    assert.equal(ab.kpis["Sheet changes"], "+1 / -0 / 0");
    assert.equal(ab.kpis["Geometry elements"], "+1 / -1 / 1");
    assert.equal(ab.added.length, 1);
    assert.equal(ab.removed.length, 1);
    assert.equal(ab.modified.length, 1);
    assert.match(ab.added[0], /Internal Partition/);
    assert.match(ab.removed[0], /Temporary Screen/);
    assert.match(ab.wallRun, /38\.00 42\.00 \+4\.00/);
    const overlay = entry.checks.find((item) => item.id === "overlay");
    assert.ok(overlay.clouds >= 3 && overlay.changedOnlyInk < overlay.laterInk && overlay.transformBefore !== overlay.transformAfter);
    assert.equal(entry.checks.find((item) => item.id === "rev-b-vs-working").kpis["Geometry elements"], "+0 / -0 / 1");
    assert.deepEqual(entry.checks.find((item) => item.id === "reload-and-records").kpis, ab.kpis);
    for (const shot of entry.screenshots) {
      assert.ok(captures.includes(packageRel + "/" + shot.file), "unexpected capture " + shot.file);
      assert.equal(sha256(gitBytes(proofCommit, packageRel + "/" + shot.file)), shot.sha256, shot.file + " bytes differ from the evidence");
    }
  }
  const [desktop, tablet] = evidence.runs;
  assert.deepEqual(desktop.checks.find((item) => item.id === "rev-a-vs-b").kpis, tablet.checks.find((item) => item.id === "rev-a-vs-b").kpis, "desktop and tablet agree");
});

check("coverage-log", () => {
  const coverage = showText(proofCommit, packageRel + "/tests/coverage-tests.log");
  assert.match(coverage, /^# tests 34$/m);
  assert.match(coverage, /^# pass 34$/m);
  assert.match(coverage, /^# fail 0$/m);
});

check("h1-checklist-row", () => {
  const row = checklist.match(/^- \[( |x)\] \*\*D-15\b[^\n]*$/m);
  assert.ok(row, "missing D-15 row");
  assert.equal(row[1], "x");
  assert.match(row[0], /State: verified/);
  assert.match(row[0], /Jev review pending/);
  assert.match(row[0], /Code commit `8be7b0c2`/);
  assert.match(row[0], /src\/studio\/architect\/revisionDeltaIssues\.test\.ts/);
  assert.match(row[0], /proof\/growth\/2026-10-22-d15-revision-delta\/steps\/D-15\.md/);
  assert.equal(row[0].includes("not-assessed"), false);
});

check("register-counts", () => {
  assert.equal(checklistRows.length, 375);
  const count = (state) => checklistRows.filter((row) => row.state === state).length;
  assert.equal(count("verified"), 20);
  assert.equal(count("partial"), 90);
  assert.equal(count("not-assessed"), 11);
  assert.equal(checklistRows.filter((row) => row.checked).length, 20);
  assert.match(checklist, /110 \/ 375 state coverage = 20 verified \+ 90 partial\*\*; planned 1, gaps 233, in-progress 0, dependency-blocked 19, failed 1, not-assessed 11\./);
  assert.match(checklist, /D-01, D-03.D-08 and D-10.D-13 require fresh row-specific review/);
  assert.equal(validation.verifiedRequirements, 20);
  assert.match(crosswalk, /assert\.equal\(verified\.length, 20\)/);
  assert.match(crosswalk, /"D-14", "D-15", "E-03"/);
  assert.equal(catalogueItems.length, 375);
  assert.equal(catalogueItems.filter((item) => item.state === "verified").length, 20);
  assert.equal(catalogueItems.filter((item) => item.state === "not-assessed").length, 11);
  const d15 = registerRows.get("D-15");
  assert.equal(d15.state, "verified");
  assert.equal(d15.checked, true);
  assert.ok(d15.evidence.includes(stepsPath));
  assert.ok(d15.code.includes(testPath));
  assert.match(report, /<strong>20<\/strong><span>Acceptance rows checked<\/span>/);
  assert.match(report, /11<\/strong><span>Not assessed<\/span>/);
});

check("register-traceability", () => {
  assert.deepEqual(unresolvedPaths(repoRoot, registerRows), []);
  assert.deepEqual(rowsWithoutEvidence(registerRows), []);
  const tracked = new Set(gitText(["ls-files"]).split("\n").filter(Boolean));
  assert.equal(assertTraceable(repoRoot, registerRows, { isTracked: (path) => tracked.has(path) }).rows, 375);
});

check("h1-proof-record-and-walkthrough", () => {
  assert.match(proofRecord, /^# D-15 - visual and vector revision delta$/m);
  assert.match(proofRecord, /`8be7b0c2`/);
  assert.match(proofRecord, /Jev review pending/);
  assert.match(h1Walkthrough, /D-15 revision delta proven, 19 to 20 verified/);
  assert.match(h1Walkthrough, /20 \/ 375 \(5\.3%\)/);
  assert.match(currentSteps, new RegExp(proofCommit));
  assert.match(currentSteps, /Commit-pinned verification/);
  assert.match(currentWalkthrough, new RegExp("Proof commit: `" + proofCommit + "`"));
  assert.match(currentWalkthrough, /verification\.log/);
  for (const [label, text] of [["proof record", proofRecord], ["addendum record", currentSteps]]) assert.equal(asciiOnly(text), true, label + " contains non-ASCII");
});

check("addendum-scope", () => {
  for (const path of registerPaths) assert.equal(rootText(path), showText(proofCommit, path), "addendum changed " + path);
  const scoped = gitText(["diff", "--name-only", proofCommit, "--", packageRel, deltaPath, testPath, "PROFESSIONAL-A-Z-CHECKLIST.md", "planning/professional-coverage", "public/industry-coverage", "walkthrough.md"]).split("\n").filter(Boolean);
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
  browser: { runs: evidence.runs.map((entry) => ({ name: entry.name, checks: entry.checks.length, screenshots: entry.screenshots.length })), browserErrors: evidence.browserErrors.length },
  register: {
    verified: checklistRows.filter((row) => row.state === "verified").length,
    partial: checklistRows.filter((row) => row.state === "partial").length,
    notAssessed: checklistRows.filter((row) => row.state === "not-assessed").length,
    checked: checklistRows.filter((row) => row.checked).length,
    coverage: "110 / 375",
    completion: "20 / 375 (5.3%)",
  },
  checksList: checks,
};
console.log(JSON.stringify(summary, null, 2));
process.exitCode = failures ? 1 : 0;
