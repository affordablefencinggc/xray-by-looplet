import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { assertTraceable, rowsWithoutEvidence, unresolvedPaths } from "../../../planning/professional-coverage/evidence-paths.mjs";

const packageDir = import.meta.dirname;
const repoRoot = resolve(packageDir, "..", "..", "..");
const packageRel = "proof/growth/2026-10-22-t12-model-origin";
const codeCommit = "175120a26a1664462c929f69fdd1a092aee83240";
const proofCommit = "552d1e31c59e8d06d5d9cd63a316d44589deac3f";
const codePaths = ["scripts/src-test-files.json", "src/studio/architect/ArchitectWorkspace.tsx", "src/studio/architect/SyncDesignMaterials.tsx", "src/studio/architect/quantityProvenance.test.ts", "src/studio/architect/quantityProvenance.ts"];
const ownPaths = ["src/studio/architect/quantityProvenance.test.ts", "src/studio/architect/quantityProvenance.ts"];
const stepsPath = packageRel + "/steps/T-12.md";
const evidencePath = packageRel + "/browser/t12-model-origin.json";
const registerPaths = [
  "PROFESSIONAL-A-Z-CHECKLIST.md",
  "planning/professional-coverage/validation.json",
  "planning/professional-coverage/audit-crosswalk.test.mjs",
  "public/industry-coverage/index.html",
  "public/industry-coverage/catalogue.json",
  "public/industry-coverage/requirements.csv",
];
const visits = ["01-before-sync", "02-after-sync", "03-out-of-date", "04-one-reviewed-after-reload"];
const runNames = ["desktop-1280x800", "tablet-834x1112"];
const captures = runNames.flatMap((run) => visits.map((visit) => `${packageRel}/runs/${run}/${visit}.png`));
const expectedProofFiles = [
  ...registerPaths,
  packageRel + "/browser/t12-model-origin.json",
  packageRel + "/browser/t12-model-origin.mjs",
  stepsPath,
  packageRel + "/tests/coverage-tests.log",
  ...captures,
  "walkthrough.md",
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
  assert.equal(subject(codeCommit), "feat(t12): show the origin and register review status of every model-derived design quantity");
  assert.deepEqual(names(codeCommit).filter((path) => !path.startsWith(packageRel + "/")), codePaths);
  assert.deepEqual(names(codeCommit).filter((path) => path.startsWith(packageRel + "/")), ["architect-tests.log", "mutation.log", "src-tests.log", "typecheck.log"].map((name) => `${packageRel}/h0/${name}`));
  assert.ok(isAncestor(codeCommit, proofCommit));
  for (const path of ownPaths) assert.equal(rootText(path), showText(proofCommit, path), path + " changed after the proof commit");
  assert.match(showText(codeCommit, "src/studio/architect/quantityProvenance.ts"), /export function modelLineProvenance/);
  assert.match(showText(codeCommit, "src/studio/architect/ArchitectWorkspace.tsx"), /data-testid="register-status-summary"/);
  assert.doesNotMatch(showText(codeCommit + "^", "src/studio/architect/ArchitectWorkspace.tsx"), /register-status-summary/, "the parent had no origin or register status");
  assert.match(showText(codeCommit, "scripts/src-test-files.json"), /"src\/studio\/architect\/quantityProvenance\.test\.ts"/);
});

check("live-provenance-suite", () => {
  const output = run(process.execPath, ["--experimental-strip-types", "--test", "--test-reporter=tap", "src/studio/architect/quantityProvenance.test.ts", "src/studio/architect/assemblyBreakdown.test.ts"], { stdio: ["ignore", "pipe", "pipe"] });
  assert.match(output, /^# fail 0$/m);
  assert.match(output, /T-12: a design line is model-derived/);
  assert.match(output, /T-12: after a sync every line is review-pending/);
  assert.match(output, /T-12: a changed design makes the registered rows out of date/);
});

check("h0-logs", () => {
  const read = (name) => showText(codeCommit, packageRel + "/h0/" + name);
  assert.match(read("mutation.log"), /✖ T-12: a changed design makes the registered rows out of date/);
  assert.match(read("mutation.log"), /ℹ pass 2/);
  assert.match(read("mutation.log"), /ℹ fail 1/);
  assert.match(read("architect-tests.log"), /ℹ pass 30/);
  assert.match(read("typecheck.log"), /^EXIT=0$/m);
  assert.match(read("src-tests.log"), /^EXIT=0$/m);
});

check("proof-commit-scope", () => {
  assert.equal(subject(proofCommit), "proof(t12): tick manual, model and AI quantity provenance with desktop and tablet browser evidence");
  assert.deepEqual(names(proofCommit), expectedProofFiles);
  assert.ok(names(proofCommit).every((path) => !/LEDGER|master-plan|^src\//.test(path)), "the proof commit changes no source");
});

check("browser-evidence", () => {
  assert.equal(evidence.schema, "xray.t12.model-origin/v1");
  assert.deepEqual(evidence.browserErrors, []);
  assert.equal(evidence.source.srcChanges, "");
  assert.equal(evidence.source.commit, codeCommit);
  assert.deepEqual(evidence.runs.map((entry) => entry.name), runNames);
  for (const entry of evidence.runs) {
    assert.deepEqual(entry.checks.map((item) => item.id), ["before-sync", "after-sync", "out-of-date-after-edit", "resync", "review-in-register-and-reload"], entry.name);
    assert.ok(entry.checks.every((item) => item.pass), entry.name + " has a failed check");
    assert.equal(entry.screenshots.length, 4, entry.name);
    const [before, after, stale, resync, reviewed] = entry.checks;
    assert.equal(before.lines, 9);
    assert.match(before.summary, /9 not synced · 0 out of date · 0 review pending · 0 reviewed/);
    assert.match(before.firstLine, /Model-derived from authored geometry, design revision \d+ · Not in the material register yet/);
    assert.match(after.summary, /0 not synced · 0 out of date · 9 review pending · 0 reviewed/);
    assert.ok(stale.designRevisionAfter > stale.designRevisionBefore, "the edit moved the design revision on");
    assert.match(stale.summary, /0 not synced · 9 out of date · 0 review pending · 0 reviewed/);
    assert.match(resync.summary, /9 review pending/);
    assert.match(reviewed.summary, /0 not synced · 0 out of date · 8 review pending · 1 reviewed/);
    for (const shot of entry.screenshots) {
      assert.ok(captures.includes(packageRel + "/" + shot.file), "unexpected capture " + shot.file);
      assert.equal(sha256(gitBytes(proofCommit, packageRel + "/" + shot.file)), shot.sha256, shot.file + " bytes differ from the evidence");
    }
  }
  assert.match(rootText(packageRel + "/browser/t12-model-origin.log"), /^T-12 acceptance passed at desktop-1280x800 and tablet-834x1112\.$/);
});

check("coverage-log", () => {
  const coverage = showText(proofCommit, packageRel + "/tests/coverage-tests.log");
  assert.match(coverage, /^# tests 39$/m); assert.match(coverage, /^# pass 39$/m); assert.match(coverage, /^# fail 0$/m);
});

check("h1-checklist-row", () => {
  const row = checklist.match(/^- \[( |x)\] \*\*T-12\b[^\n]*$/m);
  assert.ok(row, "missing T-12 row");
  assert.equal(row[1], "x");
  assert.match(row[0], /State: verified/);
  assert.match(row[0], /Jev review pending/);
  assert.match(row[0], /proof\/growth\/2026-10-22-t12-model-origin\/steps\/T-12\.md/);
  assert.equal(row[0].includes("not-assessed"), false);
});

check("register-counts-at-proof-commit", () => {
  assert.equal(checklistRows.length, 375);
  const count = (state) => checklistRows.filter((row) => row.state === state).length;
  assert.equal(count("verified"), 45);
  assert.equal(count("partial"), 84);
  assert.equal(count("not-assessed"), 0);
  assert.equal(checklistRows.filter((row) => row.checked).length, 45);
  assert.match(checklist, /129 \/ 375 state coverage = 45 verified \+ 84 partial\*\*/);
  assert.equal(validation.verifiedRequirements, 45);
  assert.match(crosswalk, /assert\.equal\(verified\.length, 45\)/);
  assert.match(crosswalk, /"T-11", "T-12", "T-13"/);
  assert.equal(catalogueItems.length, 375);
  assert.equal(catalogueItems.filter((item) => item.state === "verified").length, 45);
  const t12 = registerRows.get("T-12");
  assert.equal(t12.state, "verified");
  assert.equal(t12.checked, true);
  assert.ok(t12.evidence.includes(stepsPath));
  assert.match(report, /<strong>45<\/strong><span>Acceptance rows checked<\/span>/);
});

check("register-traceability", () => {
  assert.deepEqual(unresolvedPaths(repoRoot, registerRows), []);
  assert.deepEqual(rowsWithoutEvidence(registerRows), []);
  const tracked = new Set(gitText(["ls-files"]).split("\n").filter(Boolean));
  assert.equal(assertTraceable(repoRoot, registerRows, { isTracked: (path) => tracked.has(path) }).rows, 375);
});

check("proof-record-and-walkthrough", () => {
  assert.match(proofRecord, /^# T-12 - manual, model and AI quantity provenance$/m);
  assert.match(proofRecord, /`175120a2`/);
  assert.match(proofRecord, /Jev review pending/);
  assert.match(h1Walkthrough, /T-12 manual, model and AI quantity provenance proven, 44 to 45 verified/);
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
  const allowed = [stepsPath, packageRel + "/verification.log", packageRel + "/verify.mjs", packageRel + "/browser/t12-model-origin.log"];
  for (const path of addendumPaths) assert.ok(allowed.includes(path), "unexpected addendum path " + path);
  for (const path of [stepsPath, packageRel + "/verify.mjs"]) assert.ok(addendumPaths.includes(path), "addendum is missing " + path);
  assert.equal(existsSync(resolve(packageDir, "verify.mjs")), true);
});

console.log(JSON.stringify({
  result: failures ? "FAIL" : "PASS", checks: checks.length, failures,
  source: { codeCommit, proofCommit, proofSubject: subject(proofCommit), browserRunCommit: evidence.source.commit },
  browser: { runs: evidence.runs.map((entry) => ({ name: entry.name, checks: entry.checks.length, screenshots: entry.screenshots.length })), browserErrors: evidence.browserErrors.length },
  register: { verifiedAtProofCommit: 45, partial: 84, notAssessed: 0, coverage: "129 / 375", completion: "45 / 375 (12.0%)" },
  checksList: checks,
}, null, 2));
process.exitCode = failures ? 1 : 0;
