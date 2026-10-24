import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { assertTraceable, rowsWithoutEvidence, unresolvedPaths } from "../../../planning/professional-coverage/evidence-paths.mjs";

const packageDir = import.meta.dirname;
const repoRoot = resolve(packageDir, "..", "..", "..");
const packageRel = "proof/growth/2026-10-22-t07-assembly-breakdown";
const codeCommit = "f448223d629dd7a267c3d360a413ed2245b457d1";
const proofCommit = "17222c70ff4d0ff81d6f22e3126161e13823b514";
// Re-proof: the harness and suite were run again on the code at reproofCode, and the evidence committed at reproofCommit under reproof/.
const reproofCode = "70cf0a4b41860dbee007b7af9ef25ab9e269da6b";
const reproofCommit = "f3705d69a0885d4fa28c016581fc5f3fa726301c";
const reproofPaths = ["src/studio/architect/assemblyBreakdown.ts", "src/studio/architect/assemblyBreakdown.test.ts", "src/studio/architect/ArchitectWorkspace.tsx", "src/studio/architect/materialBridge.ts", "src/studio/architect/geometry.ts"];
const codePaths = ["scripts/src-test-files.json", "src/studio/architect/ArchitectWorkspace.tsx", "src/studio/architect/assemblyBreakdown.test.ts", "src/studio/architect/assemblyBreakdown.ts"];
const ownPaths = ["src/studio/architect/assemblyBreakdown.test.ts", "src/studio/architect/assemblyBreakdown.ts"];
const stepsPath = packageRel + "/steps/T-07.md";
const evidencePath = packageRel + "/browser/t07-assembly-breakdown.json";
const registerPaths = [
  "PROFESSIONAL-A-Z-CHECKLIST.md",
  "planning/professional-coverage/validation.json",
  "planning/professional-coverage/audit-crosswalk.test.mjs",
  "public/industry-coverage/index.html",
  "public/industry-coverage/catalogue.json",
  "public/industry-coverage/requirements.csv",
];
const visits = ["01-breakdown-unresolved", "02-breakdown-after-declaring", "03-after-reload"];
const runNames = ["desktop-1280x800", "tablet-834x1112"];
const captures = runNames.flatMap((run) => visits.map((visit) => `${packageRel}/runs/${run}/${visit}.png`));
const expectedProofFiles = [
  ...registerPaths,
  packageRel + "/browser/t07-assembly-breakdown.json",
  packageRel + "/browser/t07-assembly-breakdown.log",
  packageRel + "/browser/t07-assembly-breakdown.mjs",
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
  assert.equal(subject(codeCommit), "feat(t07): present each element as a reviewable assembly breakdown with its assumptions");
  assert.deepEqual(names(codeCommit).filter((path) => !path.startsWith(packageRel + "/")), codePaths);
  assert.deepEqual(names(codeCommit).filter((path) => path.startsWith(packageRel + "/")), ["architect-tests.log", "mutation.log", "typecheck.log"].map((name) => `${packageRel}/h0/${name}`));
  assert.ok(isAncestor(codeCommit, proofCommit));
  for (const path of ownPaths) assert.equal(rootText(path), showText(reproofCommit, path), path + " changed after the re-proof commit");
  assert.match(showText(codeCommit, "src/studio/architect/assemblyBreakdown.ts"), /export function designAssemblyBreakdown/);
  assert.match(showText(codeCommit, "src/studio/architect/ArchitectWorkspace.tsx"), /aria-label="Assembly breakdown"/);
  assert.doesNotMatch(showText(codeCommit + "^", "src/studio/architect/ArchitectWorkspace.tsx"), /Assembly breakdown/, "the parent had no assembly breakdown");
  assert.match(showText(codeCommit, "scripts/src-test-files.json"), /"src\/studio\/architect\/assemblyBreakdown\.test\.ts"/);
});

check("live-breakdown-suites", () => {
  const output = run(process.execPath, ["--experimental-strip-types", "--test", "--test-reporter=tap", "src/studio/architect/assemblyBreakdown.test.ts", "src/studio/architect/architect.test.ts"], { stdio: ["ignore", "pipe", "pipe"] });
  assert.match(output, /^# fail 0$/m);
  assert.match(output, /T-07: an element decomposes into material lines/);
  assert.match(output, /T-07: a priced solid layer states thickness, density, waste and rate source/);
  assert.match(output, /T-07: unspecified contents, density and rate are listed as unresolved/);
});

check("h0-logs", () => {
  const read = (name) => showText(codeCommit, packageRel + "/h0/" + name);
  const mutation = read("mutation.log");
  assert.match(mutation, /✖ T-07: unspecified contents, density and rate are listed as unresolved/);
  assert.match(mutation, /ℹ pass 2/);
  assert.match(mutation, /ℹ fail 1/);
  assert.match(read("architect-tests.log"), /ℹ pass 26/);
  assert.match(read("architect-tests.log"), /ℹ tests 26/);
  assert.match(read("typecheck.log"), /plumbingForm\.ts/);
});

check("proof-commit-scope", () => {
  assert.equal(subject(proofCommit), "proof(t07): tick assembly breakdowns with desktop and tablet browser evidence");
  assert.deepEqual(names(proofCommit), expectedProofFiles);
  assert.ok(names(proofCommit).every((path) => !/LEDGER|master-plan|^src\//.test(path)), "the proof commit changes no source");
});

check("browser-evidence", () => {
  assert.equal(evidence.schema, "xray.t07.assembly-breakdown/v1");
  assert.deepEqual(evidence.browserErrors, []);
  assert.equal(evidence.source.srcChanges, "");
  assert.equal(evidence.source.commit, codeCommit);
  assert.deepEqual(evidence.runs.map((entry) => entry.name), runNames);
  for (const entry of evidence.runs) {
    assert.deepEqual(entry.checks.map((item) => item.id), ["breakdown-covers-the-design", "declared-assumptions-resolve", "reload"], entry.name);
    assert.ok(entry.checks.every((item) => item.pass), entry.name + " has a failed check");
    assert.equal(entry.screenshots.length, 3, entry.name);
    const [cover, declared, reload] = entry.checks;
    assert.equal(cover.elements, 7);
    assert.equal(cover.lines, 9);
    assert.ok(cover.lines >= cover.physicalLayers);
    assert.equal(cover.unresolved, 19);
    assert.equal(declared.unresolvedBefore, 19);
    assert.equal(declared.unresolvedAfter, 17);
    assert.ok(Math.abs(declared.order - declared.net * 1.05) <= 0.002, "order area is net plus 5% waste");
    assert.ok(Math.abs(declared.weight - declared.volume * 1800) <= 0.0005 * 1800 + 0.05, "weight is volume times the declared density");
    assert.equal(reload.stillDeclared, true);
    for (const shot of entry.screenshots) {
      assert.ok(captures.includes(packageRel + "/" + shot.file), "unexpected capture " + shot.file);
      assert.equal(sha256(gitBytes(proofCommit, packageRel + "/" + shot.file)), shot.sha256, shot.file + " bytes differ from the evidence");
    }
  }
});

check("coverage-log", () => {
  const coverage = showText(proofCommit, packageRel + "/tests/coverage-tests.log");
  assert.match(coverage, /^# tests 39$/m);
  assert.match(coverage, /^# pass 39$/m);
  assert.match(coverage, /^# fail 0$/m);
  assert.match(showText(proofCommit, packageRel + "/browser/t07-assembly-breakdown.log"), /T-07 acceptance passed at desktop-1280x800 and tablet-834x1112\./);
});

check("h1-checklist-row", () => {
  const row = checklist.match(/^- \[( |x)\] \*\*T-07\b[^\n]*$/m);
  assert.ok(row, "missing T-07 row");
  assert.equal(row[1], "x");
  assert.match(row[0], /State: verified/);
  assert.match(row[0], /Jev review pending/);
  assert.match(row[0], /proof\/growth\/2026-10-22-t07-assembly-breakdown\/steps\/T-07\.md/);
  assert.equal(row[0].includes("not-assessed"), false);
});

check("register-counts-at-proof-commit", () => {
  assert.equal(checklistRows.length, 375);
  const count = (state) => checklistRows.filter((row) => row.state === state).length;
  assert.equal(count("verified"), 40);
  assert.equal(count("partial"), 88);
  assert.equal(count("not-assessed"), 0);
  assert.equal(checklistRows.filter((row) => row.checked).length, 40);
  assert.match(checklist, /128 \/ 375 state coverage = 40 verified \+ 88 partial\*\*/);
  assert.equal(validation.verifiedRequirements, 40);
  assert.match(crosswalk, /assert\.equal\(verified\.length, 40\)/);
  assert.match(crosswalk, /"T-04", "T-07", "T-09"/);
  assert.equal(catalogueItems.length, 375);
  assert.equal(catalogueItems.filter((item) => item.state === "verified").length, 40);
  assert.equal(catalogueItems.filter((item) => item.state === "not-assessed").length, 0);
  const t07 = registerRows.get("T-07");
  assert.equal(t07.state, "verified");
  assert.equal(t07.checked, true);
  assert.ok(t07.evidence.includes(stepsPath));
  assert.match(report, /<strong>40<\/strong><span>Acceptance rows checked<\/span>/);
});

check("register-traceability", () => {
  assert.deepEqual(unresolvedPaths(repoRoot, registerRows), []);
  assert.deepEqual(rowsWithoutEvidence(registerRows), []);
  const tracked = new Set(gitText(["ls-files"]).split("\n").filter(Boolean));
  assert.equal(assertTraceable(repoRoot, registerRows, { isTracked: (path) => tracked.has(path) }).rows, 375);
});

check("proof-record-and-walkthrough", () => {
  assert.match(proofRecord, /^# T-07 - assembly breakdowns$/m);
  assert.match(proofRecord, /`f448223d`/);
  assert.match(proofRecord, /Jev review pending/);
  assert.match(h1Walkthrough, /T-07 assembly breakdowns proven, 39 to 40 verified/);
  assert.match(currentSteps, new RegExp(proofCommit));
  assert.match(currentSteps, /Commit-pinned verification/);
  assert.match(currentWalkthrough, new RegExp("Proof commit: `" + proofCommit + "`"));
  assert.match(currentWalkthrough, /verification\.log/);
  for (const [label, text] of [["proof record", proofRecord], ["addendum record", currentSteps]]) assert.equal(asciiOnly(text), true, label + " contains non-ASCII");
});

check("reproof", () => {
  assert.ok(isAncestor(proofCommit, reproofCommit));
  const again = JSON.parse(showText(reproofCommit, packageRel + "/reproof/browser/t07-assembly-breakdown.json"));
  assert.equal(again.source.commit, reproofCode, "the re-proof ran on the named code commit");
  assert.equal(again.source.srcChanges, "", "no uncommitted code change during the re-proof");
  assert.deepEqual(again.runs.map((entry) => entry.name), runNames);
  for (const entry of again.runs) { assert.equal(entry.checks.length, 3); assert.equal(entry.screenshots.length, 3); }
  assert.deepEqual(again.browserErrors, []);
  assert.match(showText(reproofCommit, packageRel + "/reproof/assembly-breakdown-suite.log"), /pass 4[\s\S]*?fail 0/);
  for (const path of reproofPaths) assert.equal(gitText(["diff", "--name-only", reproofCode, "HEAD", "--", path]), "", path + " changed since the re-proof code commit; re-prove again");
});

check("addendum-scope", () => {
  const scoped = gitText(["diff", "--name-only", proofCommit, "--", packageRel]).split("\n").filter(Boolean);
  const untracked = gitText(["ls-files", "--others", "--exclude-standard", "--", packageRel]).split("\n").filter(Boolean);
  const addendumPaths = [...new Set([...scoped, ...untracked])].sort();
  const allowed = [stepsPath, packageRel + "/verification.log", packageRel + "/verify.mjs", packageRel + "/browser/t07-assembly-breakdown.mjs"];
  for (const path of addendumPaths) assert.ok(allowed.includes(path) || path.startsWith(packageRel + "/reproof/") || path.startsWith(packageRel + "/h0-ordering/"), "unexpected addendum path " + path);
  for (const path of [stepsPath, packageRel + "/verify.mjs"]) assert.ok(addendumPaths.includes(path), "addendum is missing " + path);
  assert.equal(existsSync(resolve(packageDir, "verify.mjs")), true);
});

const summary = {
  result: failures ? "FAIL" : "PASS",
  checks: checks.length,
  failures,
  source: { codeCommit, proofCommit, proofSubject: subject(proofCommit), browserRunCommit: evidence.source.commit },
  browser: { runs: evidence.runs.map((entry) => ({ name: entry.name, checks: entry.checks.length, screenshots: entry.screenshots.length })), browserErrors: evidence.browserErrors.length },
  register: { verifiedAtProofCommit: 40, partial: 88, notAssessed: 0, coverage: "128 / 375", completion: "40 / 375 (10.7%)" },
  checksList: checks,
};
console.log(JSON.stringify(summary, null, 2));
process.exitCode = failures ? 1 : 0;
