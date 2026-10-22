import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { assertTraceable, rowsWithoutEvidence, unresolvedPaths } from "../../../planning/professional-coverage/evidence-paths.mjs";

const packageDir = import.meta.dirname;
const repoRoot = resolve(packageDir, "..", "..", "..");
const packageRel = "proof/growth/2026-10-22-t08-marker-duplicates";
const codeCommit = "fe4531032d7109a1e49d77f9cc54aab29039e987";
const toleranceCommit = "4c1847fca4a13c2e9871dc495073e0c910b12eba";
const proofCommit = "6bb5e92584fca4fbcd7136e6272598e9665dbaf9";
const stepsPath = packageRel + "/steps/T-08.md";
const evidencePath = packageRel + "/browser/t08-marker-duplicates.json";
const visits = ["01-held-pair", "02-one-excluded", "03-both-kept", "04-after-reload"];
const runNames = ["desktop-1280x800", "tablet-834x1112"];
const captures = runNames.flatMap((run) => visits.map((visit) => `${packageRel}/runs/${run}/${visit}.png`));
const csvNames = ["evidence-excluded.csv", "evidence-held.csv", "summary-excluded.csv", "summary-held.csv", "summary-included.csv", "summary-reopened.csv"];
const expectedProofFiles = [
  "PROFESSIONAL-A-Z-CHECKLIST.md",
  "public/industry-coverage/index.html",
  "public/industry-coverage/catalogue.json",
  "public/industry-coverage/requirements.csv",
  "walkthrough.md",
  packageRel + "/browser/t08-marker-duplicates.json",
  packageRel + "/browser/t08-marker-duplicates.log",
  packageRel + "/browser/t08-marker-duplicates.mjs",
  packageRel + "/fixture/Synthetic-T08-Room.pdf",
  packageRel + "/fixture/geometry.mjs",
  packageRel + "/fixture/make-fixture.mjs",
  ...runNames.flatMap((run) => csvNames.map((name) => `${packageRel}/runs/${run}/${name}`)),
  stepsPath,
  packageRel + "/tests/coverage-tests.log",
  ...captures,
].sort();
const checks = [];
let failures = 0;
function check(id, fn) {
  try { fn(); checks.push({ id, pass: true }); }
  catch (error) { checks.push({ id, pass: false, error: error instanceof Error ? error.message : String(error) }); failures += 1; }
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
const catalogue = JSON.parse(showText(proofCommit, "public/industry-coverage/catalogue.json"));
const h1Walkthrough = showText(proofCommit, "walkthrough.md");
const currentSteps = rootText(stepsPath);
const currentWalkthrough = rootText("walkthrough.md");
const registerRows = new Map(catalogue.categories.flatMap((category) => category.items).map((item) => [item.id, item]));

check("code-commit-scope", () => {
  assert.equal(subject(codeCommit), "feat(t08): hold duplicate count markers for operator review and show the decision in both exports");
  assert.equal(subject(toleranceCommit), "fix(t08): review markers within 5 source units and space the revision-comparison fixture markers apart");
  const outside = (commit) => names(commit).filter((path) => !path.startsWith(packageRel + "/"));
  assert.deepEqual(outside(codeCommit), ["scripts/src-test-files.json", "src/studio/TakeoffItemsView.test.ts", "src/studio/TakeoffItemsView.tsx", "src/studio/domain.ts", "src/studio/takeoffItems.ts", "src/studio/takeoffMarkerDuplicates.test.ts", "src/studio/takeoffOverlapReview.ts"]);
  assert.deepEqual(outside(toleranceCommit), ["src/studio/TakeoffItemsView.tsx", "src/studio/revisionQuantityComparison.test.ts", "src/studio/takeoffOverlapReview.ts"]);
  assert.ok(isAncestor(codeCommit, toleranceCommit) && isAncestor(toleranceCommit, proofCommit));
  assert.equal(rootText("src/studio/takeoffMarkerDuplicates.test.ts"), showText(proofCommit, "src/studio/takeoffMarkerDuplicates.test.ts"));
  assert.match(showText(codeCommit, "src/studio/takeoffItems.ts"), /function detectMarkerDuplicatePairs/);
  assert.doesNotMatch(showText(codeCommit + "^", "src/studio/takeoffItems.ts"), /detectMarkerDuplicatePairs/, "the parent held only line overlaps");
  assert.match(showText(codeCommit, "src/studio/domain.ts"), /z\.enum\(\["run", "sketch", "marker"\]\)/);
  assert.match(showText(toleranceCommit, "src/studio/takeoffOverlapReview.ts"), /MARKER_DUPLICATE_DISTANCE = 5;/);
  assert.match(showText(codeCommit, "scripts/src-test-files.json"), /"src\/studio\/takeoffMarkerDuplicates\.test\.ts"/);
});

check("live-suites", () => {
  const output = run(process.execPath, ["--experimental-strip-types", "--test", "--test-reporter=tap", "src/studio/takeoffMarkerDuplicates.test.ts", "src/studio/takeoffItems.test.ts", "src/studio/TakeoffItemsView.test.ts", "src/studio/revisionQuantityComparison.test.ts"], { stdio: ["ignore", "pipe", "pipe"] });
  assert.match(output, /^# fail 0$/m);
  assert.match(output, /holds two markers on the same spot until the operator decides/);
  assert.match(output, /an excluded marker drops out once and the other keeps its own count/);
  assert.match(output, /both CSV exports show the held and the decided state/);
});

check("h0-logs", () => {
  const read = (commit, name) => showText(commit, packageRel + "/h0/" + name);
  const mutation = read(toleranceCommit, "mutation.log");
  assert.match(mutation, /✖ holds two markers on the same spot until the operator decides/);
  assert.match(mutation, /ℹ pass 2/);
  assert.match(mutation, /ℹ fail 4/);
  assert.match(read(toleranceCommit, "takeoff-tests-tolerance.log"), /ℹ pass 92/);
  assert.match(read(toleranceCommit, "takeoff-tests-tolerance.log"), /ℹ fail 0/);
  assert.match(read(toleranceCommit, "src-tests-tolerance.log"), /^EXIT=0$/m);
  assert.match(read(toleranceCommit, "typecheck-tolerance.log"), /none in the takeoff files/);
  assert.match(read(codeCommit, "typecheck.log"), /^EXIT=0$/m);
});

check("proof-commit-scope", () => {
  assert.equal(subject(proofCommit), "proof(t08): record the count-marker duplicate review with desktop and tablet browser evidence (row stays partial)");
  assert.deepEqual(names(proofCommit), expectedProofFiles);
  assert.ok(names(proofCommit).every((path) => !/LEDGER|master-plan|^src\//.test(path)), "the proof commit changes no source");
});

check("browser-evidence", () => {
  assert.equal(evidence.schema, "xray.t08.marker-duplicates/v1");
  assert.deepEqual(evidence.browserErrors, []);
  assert.equal(evidence.source.srcChanges, "");
  assert.equal(evidence.source.commit, toleranceCommit);
  assert.equal(sha256(gitBytes(proofCommit, packageRel + "/fixture/Synthetic-T08-Room.pdf")), evidence.fixture.sha256);
  assert.deepEqual(evidence.runs.map((entry) => entry.name), runNames);
  for (const entry of evidence.runs) {
    assert.deepEqual(entry.checks.map((item) => item.id), ["held-until-reviewed", "excluded-once", "reopen-and-include-both", "reload"], entry.name);
    assert.ok(entry.checks.every((item) => item.pass), entry.name + " has a failed check");
    assert.equal(entry.screenshots.length, 4, entry.name);
    const [held, excluded, both, reload] = entry.checks;
    assert.ok(held.gapSourceUnits >= 0.5 && held.gapSourceUnits < 5, "the second click is past the tool's guard and inside the review distance");
    assert.deepEqual([held.summary.Quantity, held.summary.Held, held.summary.Excluded], [2, 2, 0]);
    assert.deepEqual([held.heldInEvidence, held.clearInEvidence], [2, 2]);
    assert.deepEqual([excluded.summary.Quantity, excluded.summary.Held, excluded.summary.Excluded, excluded.summary.ExcludedQuantity], [3, 0, 1, 1]);
    assert.equal(excluded.includedInEvidence, 3);
    assert.deepEqual([both.summary.Quantity, both.summary.Held, both.summary.Excluded], [4, 0, 0]);
    assert.deepEqual(both.saved, { decision: "include-both", kinds: ["marker", "marker"], fp: 64 });
    assert.deepEqual(reload.reviews, [{ decision: "include-both", kinds: ["marker", "marker"], fp: 64 }]);
    const summary = (name) => {
      const lines = showText(proofCommit, `${packageRel}/runs/${entry.name}/${name}`).replace(/^﻿/, "").split("\n").filter(Boolean);
      const head = lines[0].split(",").map((cell) => cell.replace(/"/g, ""));
      const cells = lines.slice(1).map((line) => line.split(",").map((cell) => cell.replace(/"/g, ""))).find((row) => row[1] === "Doors" && row[4] === "all");
      return Object.fromEntries(head.map((name, index) => [name, cells[index]]));
    };
    assert.deepEqual([summary("summary-held.csv").Quantity, summary("summary-held.csv").OverlapHeldMeasurements], ["2", "2"], "the committed held CSV");
    assert.deepEqual([summary("summary-excluded.csv").Quantity, summary("summary-excluded.csv").OverlapExcludedMeasurements, summary("summary-excluded.csv").OverlapExcludedQuantity], ["3", "1", "1"], "the committed excluded CSV");
    assert.match(showText(proofCommit, `${packageRel}/runs/${entry.name}/evidence-held.csv`), /Held pending operator review/);
    assert.match(showText(proofCommit, `${packageRel}/runs/${entry.name}/evidence-excluded.csv`), /Excluded by operator as duplicate/);
    for (const shot of entry.screenshots) {
      assert.ok(captures.includes(packageRel + "/" + shot.file), "unexpected capture " + shot.file);
      assert.equal(sha256(gitBytes(proofCommit, packageRel + "/" + shot.file)), shot.sha256, shot.file + " bytes differ from the evidence");
    }
  }
  assert.match(showText(proofCommit, packageRel + "/browser/t08-marker-duplicates.log"), /T-08 marker-duplicate acceptance passed at desktop-1280x800 and tablet-834x1112\./);
});

check("fixture-regenerates", () => {
  const generated = JSON.parse(run(process.execPath, [resolve(packageDir, "fixture", "make-fixture.mjs")]).trim());
  assert.equal(generated.sha256, evidence.fixture.sha256, "the fixture generator is deterministic");
  assert.equal(gitText(["status", "--porcelain", "--", packageRel + "/fixture/Synthetic-T08-Room.pdf"]), "", "regenerating the fixture changed the committed file");
});

check("coverage-log", () => {
  const coverage = showText(proofCommit, packageRel + "/tests/coverage-tests.log");
  assert.match(coverage, /^# tests 39$/m); assert.match(coverage, /^# pass 39$/m); assert.match(coverage, /^# fail 0$/m);
});

check("row-stays-partial-with-open-items-named", () => {
  const row = checklist.match(/^- \[( |x)\] \*\*T-08\b[^\n]*$/m);
  assert.ok(row, "missing T-08 row");
  assert.equal(row[1], " ", "T-08 is not ticked");
  assert.match(row[0], /State: partial/);
  assert.match(row[0], /Count markers are now reviewed too/);
  assert.match(row[0], /Remaining: area duplicate review, cross-view reconciliation and broader duplicate patterns/);
  assert.match(row[0], /proof\/growth\/2026-10-22-t08-marker-duplicates\/steps\/T-08\.md/);
  assert.equal(registerRows.get("T-08").state, "partial");
  assert.equal(registerRows.get("T-08").checked, false);
});

check("register-traceability", () => {
  assert.deepEqual(unresolvedPaths(repoRoot, registerRows), []);
  assert.deepEqual(rowsWithoutEvidence(registerRows), []);
  const tracked = new Set(gitText(["ls-files"]).split("\n").filter(Boolean));
  assert.equal(assertTraceable(repoRoot, registerRows, { isTracked: (path) => tracked.has(path) }).rows, 375);
});

check("proof-record-and-walkthrough", () => {
  assert.match(proofRecord, /^# T-08 - duplicate detection and exclusions \(count-marker slice\)$/m);
  assert.match(proofRecord, /`fe453103`/);
  assert.match(proofRecord, /Open on T-08/);
  assert.match(proofRecord, /Jev review pending/);
  assert.match(h1Walkthrough, /T-08 count-marker duplicate review \(row stays partial\)/);
  assert.match(currentSteps, new RegExp(proofCommit));
  assert.match(currentSteps, /Commit-pinned verification/);
  assert.match(currentWalkthrough, new RegExp("Proof commit: `" + proofCommit + "`"));
  assert.match(currentWalkthrough, /verification\.log/);
  for (const [label, text] of [["proof record", proofRecord], ["addendum record", currentSteps]]) assert.equal(asciiOnly(text), true, label + " contains non-ASCII");
});

check("addendum-scope", () => {
  const scoped = gitText(["diff", "--name-only", proofCommit, "--", packageRel]).split("\n").filter(Boolean);
  const untracked = gitText(["ls-files", "--others", "--exclude-standard", "--", packageRel]).split("\n").filter(Boolean);
  const addendumPaths = [...new Set([...scoped, ...untracked])].sort();
  const allowed = [stepsPath, packageRel + "/verification.log", packageRel + "/verify.mjs"];
  for (const path of addendumPaths) assert.ok(allowed.includes(path), "unexpected addendum path " + path);
  for (const path of [stepsPath, packageRel + "/verify.mjs"]) assert.ok(addendumPaths.includes(path), "addendum is missing " + path);
  assert.equal(existsSync(resolve(packageDir, "verify.mjs")), true);
});

console.log(JSON.stringify({
  result: failures ? "FAIL" : "PASS", checks: checks.length, failures,
  source: { codeCommit, toleranceCommit, proofCommit, proofSubject: subject(proofCommit), browserRunCommit: evidence.source.commit },
  browser: { runs: evidence.runs.map((entry) => ({ name: entry.name, checks: entry.checks.length, screenshots: entry.screenshots.length })), browserErrors: evidence.browserErrors.length },
  register: { t08: "partial, unchecked; area duplicate review, cross-view reconciliation and broader patterns open" },
  checksList: checks,
}, null, 2));
process.exitCode = failures ? 1 : 0;
