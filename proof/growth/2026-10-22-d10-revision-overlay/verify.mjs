import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { assertTraceable, rowsWithoutEvidence, unresolvedPaths } from "../../../planning/professional-coverage/evidence-paths.mjs";

const packageDir = import.meta.dirname;
const repoRoot = resolve(packageDir, "..", "..", "..");
const packageRel = "proof/growth/2026-10-22-d10-revision-overlay";
const codeCommit = "3c44a6db1b601d123f30dcb7eefb0ceb131fb73b";
const impactPath = "src/studio/architect/revisionOverlayGeometry.ts";
const componentPath = "src/studio/architect/RevisionOverlay.tsx";
const testPath = "src/studio/architect/revisionOverlay.test.ts";
const proofCommit = "74f741fc117002f73e74f168d9c754a7b7ef8970";
const stepsPath = packageRel + "/steps/D-10.md";
const evidencePath = packageRel + "/browser/d10-revision-overlay.json";
const registerPaths = [
  "PROFESSIONAL-A-Z-CHECKLIST.md",
  "planning/professional-coverage/validation.json",
  "planning/professional-coverage/audit-crosswalk.test.mjs",
  "public/industry-coverage/index.html",
  "public/industry-coverage/catalogue.json",
  "public/industry-coverage/requirements.csv",
];
const visits = ["01-added-removed-changed", "02-changed-only", "03-aligned-x-y", "04-aligned-rotated", "05-after-reload"];
const runNames = ["desktop-1280x800", "tablet-834x1112"];
const captures = runNames.flatMap((run) => visits.map((visit) => `${packageRel}/runs/${run}/${visit}.png`));
const expectedProofFiles = [
  ...registerPaths,
  packageRel + "/browser/d10-revision-overlay.json",
  packageRel + "/browser/d10-revision-overlay.log",
  packageRel + "/browser/d10-revision-overlay.mjs",
  packageRel + "/browser/d10-seed.mjs",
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
  assert.equal(subject(codeCommit), "fix(d10): revision overlay alignment fields accept negative values typed by keyboard");
  assert.deepEqual(names(codeCommit).filter((path) => !path.startsWith(packageRel + "/")), [componentPath, impactPath, testPath].sort());
  assert.ok(isAncestor(codeCommit, proofCommit));
  for (const path of [componentPath, impactPath, testPath]) assert.equal(rootText(path), showText(codeCommit, path), path + " changed after the code commit");
  assert.match(showText(codeCommit, componentPath), /function AlignmentInput/);
  assert.match(showText(codeCommit, componentPath), /onBlur=\{\(\) => setDraft\(null\)\}/);
  assert.match(showText(codeCommit, impactPath), /export function clampAlignmentValue/);
  assert.doesNotMatch(showText(codeCommit + "^", componentPath), /function AlignmentInput/, "the parent had the dropped-minus input");
});

check("live-overlay-suite", () => {
  const output = run(process.execPath, ["--experimental-strip-types", "--test", "--test-reporter=tap", testPath, "src/studio/architect/revisionDelta.test.ts", "src/studio/architect/revisionDeltaIssues.test.ts"], { stdio: ["ignore", "pipe", "pipe"] });
  assert.match(output, /^# fail 0$/m);
  assert.match(output, /D-10: alignment values keep their sign/);
});

check("h0-logs", () => {
  const read = (name) => showText(codeCommit, packageRel + "/h0/" + name);
  const before = read("before-fix.log");
  assert.match(before, /translate\(1500 800\) rotate\(0\)/);
  assert.match(before, /translate\(1500 -800\) rotate\(0\)/);
  assert.match(read("overlay-tests.log"), /^\S pass 5$/m);
  assert.match(read("typecheck.log"), /^EXIT=0$/m);
  assert.match(read("src-tests.log"), /^EXIT=0$/m);
});

check("proof-commit-scope", () => {
  assert.equal(subject(proofCommit), "proof(d10): tick revision overlay and slip-sheeting with desktop and tablet browser evidence");
  assert.deepEqual(names(proofCommit), expectedProofFiles);
  assert.ok(names(proofCommit).every((path) => !/LEDGER|master-plan|^src\//.test(path)), "the proof commit changes no source");
});

check("browser-evidence", () => {
  assert.equal(evidence.schema, "xray.d10.revision-overlay/v1");
  assert.deepEqual(evidence.browserErrors, []);
  assert.equal(evidence.source.srcChanges, "");
  assert.ok(isAncestor(codeCommit, evidence.source.commit), "the harness ran on or after the code commit");
  assert.deepEqual(evidence.runs.map((entry) => entry.name), runNames);
  for (const entry of evidence.runs) {
    assert.deepEqual(entry.checks.map((item) => item.id), ["added-deleted-changed-by-layer", "list-names-same-elements", "changed-only", "layer-toggles", "align-x-y", "align-rotation", "alignment-is-clamped", "reset-and-records", "reload"], entry.name);
    assert.equal(entry.screenshots.length, 5, entry.name);
    const layers = entry.checks.find((item) => item.id === "added-deleted-changed-by-layer");
    assert.ok(layers.removed.earlier.parts > 0 && layers.removed.later.parts === 0 && layers.removed.earlier.stroke === "rgb(179, 60, 104)");
    assert.ok(layers.added.later.parts > 0 && layers.added.earlier.parts === 0 && layers.added.later.stroke === "rgb(23, 106, 175)");
    assert.ok(layers.changed.earlier.parts > 0 && layers.changed.later.parts > 0 && layers.changed.earlier.width >= 28 && layers.changed.later.width >= 28);
    assert.ok(layers.unchanged.earlier.width < 28 && layers.unchanged.later.width < 28);
    const move = entry.checks.find((item) => item.id === "align-x-y");
    assert.equal(move.transform, "translate(1500 -800) rotate(0)");
    assert.ok(Math.abs(move.shift.x - 1500) < 1 && Math.abs(move.shift.y + 800) < 1);
    assert.equal(entry.checks.find((item) => item.id === "align-rotation").transform, "translate(1500 -800) rotate(15)");
    assert.equal(entry.checks.find((item) => item.id === "alignment-is-clamped").transform, "translate(1000000 -800) rotate(180)");
    assert.equal(entry.checks.find((item) => item.id === "reload").transform, "translate(0 0) rotate(0)");
    const cards = entry.checks.find((item) => item.id === "list-names-same-elements").cards;
    assert.ok(cards.some((c) => c.badge === "ADDED" && /Internal Partition/.test(c.text)) && cards.some((c) => c.badge === "REMOVED" && /Temporary Screen/.test(c.text)));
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
  assert.match(showText(proofCommit, packageRel + "/browser/d10-revision-overlay.log"), /D-10 acceptance passed at desktop-1280x800 and tablet-834x1112\./);
});

check("h1-checklist-row", () => {
  const row = checklist.match(/^- \[( |x)\] \*\*D-10\b[^\n]*$/m);
  assert.ok(row, "missing D-10 row");
  assert.equal(row[1], "x");
  assert.match(row[0], /State: verified/);
  assert.match(row[0], /Jev review pending/);
  assert.match(row[0], /proof\/growth\/2026-10-22-d10-revision-overlay\/steps\/D-10\.md/);
  assert.equal(row[0].includes("not-assessed"), false);
});

check("register-counts-at-proof-commit", () => {
  assert.equal(checklistRows.length, 375);
  const count = (state) => checklistRows.filter((row) => row.state === state).length;
  assert.equal(count("verified"), 28);
  assert.equal(count("partial"), 90);
  assert.equal(count("not-assessed"), 3);
  assert.equal(checklistRows.filter((row) => row.checked).length, 28);
  assert.match(checklist, /118 \/ 375 state coverage = 28 verified \+ 90 partial\*\*; planned 1, gaps 233, in-progress 0, dependency-blocked 19, failed 1, not-assessed 3\./);
  assert.equal(validation.verifiedRequirements, 28);
  assert.match(crosswalk, /assert\.equal\(verified\.length, 28\)/);
  assert.match(crosswalk, /"D-01", "D-02", "D-03", "D-04", "D-05", "D-06", "D-07", "D-08", "D-09", "D-10"/);
  assert.equal(catalogueItems.length, 375);
  assert.equal(catalogueItems.filter((item) => item.state === "verified").length, 28);
  assert.equal(catalogueItems.filter((item) => item.state === "not-assessed").length, 3);
  const d10 = registerRows.get("D-10");
  assert.equal(d10.state, "verified");
  assert.equal(d10.checked, true);
  assert.ok(d10.evidence.includes(stepsPath));
  assert.match(report, /<strong>28<\/strong><span>Acceptance rows checked<\/span>/);
  assert.match(report, /3<\/strong><span>Not assessed<\/span>/);
});

check("register-traceability", () => {
  assert.deepEqual(unresolvedPaths(repoRoot, registerRows), []);
  assert.deepEqual(rowsWithoutEvidence(registerRows), []);
  const tracked = new Set(gitText(["ls-files"]).split("\n").filter(Boolean));
  assert.equal(assertTraceable(repoRoot, registerRows, { isTracked: (path) => tracked.has(path) }).rows, 375);
});

check("proof-record-and-walkthrough", () => {
  assert.match(proofRecord, /^# D-10 - revision overlay and slip-sheeting$/m);
    assert.match(proofRecord, /`3c44a6db`/);
  assert.match(proofRecord, /Jev review pending/);
  assert.match(h1Walkthrough, /D-10 revision overlay and slip-sheeting proven, 27 to 28 verified/);
  assert.match(h1Walkthrough, /28 \/ 375 \(7\.5%\)/);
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
  register: { verifiedAtProofCommit: 28, partial: 90, notAssessed: 3, coverage: "118 / 375", completion: "28 / 375 (7.5%)" },
  checksList: checks,
};
console.log(JSON.stringify(summary, null, 2));
process.exitCode = failures ? 1 : 0;
