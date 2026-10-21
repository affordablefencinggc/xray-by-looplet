import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { assertTraceable, rowsWithoutEvidence, unresolvedPaths } from "../../../planning/professional-coverage/evidence-paths.mjs";

const packageDir = import.meta.dirname;
const repoRoot = resolve(packageDir, "..", "..", "..");
const packageRel = "proof/growth/2026-10-22-t07-deterministic-walls";
const codeCommit = "7a5907f5";
const proofCommit = "d148be89";
const stepsPath = packageRel + "/steps/T-07-ordering.md";
const expectedAreas = { "Wall 1 / Brickwork": "21.075", "Wall 2 / Brickwork": "16.335", "Wall 3 / Brickwork": "20.115", "Wall 4 / Brickwork": "16.335", "Wall 5 / Internal lining": "13.941", "Ground slab / Concrete": "54.000", "Main roof / covering build-up unspecified": "73.938", "Main roof / fascia authored profile": "4.704", "Main roof / gutter authored profile": "10.343" };
const runNames = ["desktop-1280x800", "tablet-834x1112"];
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
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const asciiOnly = (text) => [...text].every((character) => character.codePointAt(0) <= 126);
const isAncestor = (older, newer) => { try { run("git", ["merge-base", "--is-ancestor", older, newer]); return true; } catch { return false; } };
const fullCode = gitText(["rev-parse", codeCommit]);
const fullProof = gitText(["rev-parse", proofCommit]);

check("code-commit-scope", () => {
  assert.equal(subject(codeCommit), "fix(t07): order wall junction overlap by plan position so per-wall areas do not depend on generated ids");
  const outside = names(codeCommit).filter((path) => !path.startsWith("proof/growth/2026-10-22-t07-assembly-breakdown/h0-ordering/") && path !== "scripts/src-test-files.json");
  assert.deepEqual(outside, ["src/studio/architect/assemblyBreakdown.test.ts", "src/studio/architect/geometry.ts"]);
  assert.ok(isAncestor(codeCommit, proofCommit));
  assert.match(showText(codeCommit, "src/studio/architect/geometry.ts"), /\.sort\(compareWallsByPlan\)/);
  assert.doesNotMatch(showText(codeCommit, "src/studio/architect/geometry.ts"), /a\.id\.localeCompare\(b\.id\)\),\s*cuts/);
  assert.match(showText(codeCommit + "^", "src/studio/architect/geometry.ts"), /\.sort\(\(a, b\) => a\.id\.localeCompare\(b\.id\)\)/, "the parent ordered walls by generated id");
});

check("live-ordering-test", () => {
  const output = run(process.execPath, ["--experimental-strip-types", "--test", "--test-reporter=tap", "src/studio/architect/assemblyBreakdown.test.ts", "src/studio/architect/architect.test.ts"], { stdio: ["ignore", "pipe", "pipe"] });
  assert.match(output, /^# fail 0$/m);
  assert.match(output, /two loads of the same plan give identical per-wall areas/);
});

check("h0-logs", () => {
  const read = (name) => showText(codeCommit, "proof/growth/2026-10-22-t07-assembly-breakdown/h0-ordering/" + name);
  assert.match(read("mutation.log"), /✖ T-07: two loads of the same plan give identical per-wall areas/);
  assert.match(read("mutation.log"), /ℹ pass 3/);
  assert.match(read("mutation.log"), /ℹ fail 1/);
  assert.match(read("after-fix.log"), /ℹ pass 4/);
  assert.match(read("typecheck.log"), /^EXIT=0$/m);
  assert.match(read("src-tests.log"), /^EXIT=0$/m);
});

check("proof-commit-scope", () => {
  assert.equal(subject(proofCommit), "proof(t07): pin exact per-wall areas at both viewports and re-run the T-03 and T-04 harnesses");
  const files = names(proofCommit);
  for (const path of files) assert.ok(/^proof\/growth\/2026-10-22-t07-(deterministic-walls|regression-t03|regression-t04)\//.test(path) || ["PROFESSIONAL-A-Z-CHECKLIST.md", "walkthrough.md", "public/industry-coverage/catalogue.json", "public/industry-coverage/index.html", "public/industry-coverage/requirements.csv"].includes(path), "unexpected file " + path);
  assert.ok(files.every((path) => !path.startsWith("src/")), "the proof commit changes no source");
});

check("browser-evidence", () => {
  const evidence = JSON.parse(showText(proofCommit, packageRel + "/browser/t07-deterministic-walls.json"));
  assert.equal(evidence.source.commit, fullCode);
  assert.equal(evidence.source.srcChanges, "");
  assert.deepEqual(evidence.browserErrors, []);
  assert.deepEqual(evidence.runs.map((entry) => entry.name), runNames);
  for (const entry of evidence.runs) {
    assert.equal(entry.screenshots.length, 3);
    assert.deepEqual(entry.checks.find((item) => item.id === "breakdown-covers-the-design").lineAreas, expectedAreas, entry.name + " per-wall areas");
    for (const shot of entry.screenshots) assert.equal(sha256(gitBytes(proofCommit, packageRel + "/" + shot.file)), shot.sha256, shot.file);
  }
  assert.deepEqual(evidence.runs[0].checks.find((item) => item.id === "breakdown-covers-the-design").lineAreas, evidence.runs[1].checks.find((item) => item.id === "breakdown-covers-the-design").lineAreas, "both viewports agree");
  assert.match(showText(proofCommit, packageRel + "/browser/t07-deterministic-walls.log"), /T-07 deterministic-walls acceptance passed at desktop-1280x800 and tablet-834x1112\./);
});

check("regression-reruns", () => {
  for (const [folder, file, checksPerRun, shots] of [["t07-regression-t03", "t03-sheet-set-totals", 4, 5], ["t07-regression-t04", "t04-area-deductions", 6, 6]]) {
    const base = `proof/growth/2026-10-22-${folder}/browser/`;
    const evidence = JSON.parse(showText(proofCommit, base + file + ".json"));
    assert.equal(evidence.source.commit, fullCode, folder);
    assert.equal(evidence.source.srcChanges, "", folder);
    assert.deepEqual(evidence.browserErrors, [], folder);
    assert.deepEqual(evidence.runs.map((entry) => entry.name), runNames, folder);
    for (const entry of evidence.runs) {
      assert.equal(entry.checks.length, checksPerRun, folder);
      assert.ok(entry.checks.every((item) => item.pass), folder + " has a failed check");
      assert.equal(entry.screenshots.length, shots, folder);
    }
    assert.match(showText(proofCommit, base + "rerun.log"), /acceptance passed at desktop-1280x800 and tablet-834x1112/, folder);
  }
});

check("coverage-log-and-row", () => {
  const coverage = showText(proofCommit, packageRel + "/tests/coverage-tests.log");
  assert.match(coverage, /^# tests 39$/m); assert.match(coverage, /^# pass 39$/m); assert.match(coverage, /^# fail 0$/m);
  const checklist = showText(proofCommit, "PROFESSIONAL-A-Z-CHECKLIST.md");
  const row = checklist.match(/^- \[x\] \*\*T-07\b[^\n]*$/m);
  assert.ok(row, "T-07 stays checked");
  assert.match(row[0], /State: verified/);
  assert.match(row[0], /Closed defect: per-wall areas/);
  assert.doesNotMatch(row[0], /Open defect/);
  assert.match(row[0], /t07-deterministic-walls\/steps\/T-07-ordering\.md/);
  assert.match(checklist, /128 \/ 375 state coverage = 40 verified \+ 88 partial/);
});

check("register-traceability", () => {
  const catalogue = JSON.parse(showText(proofCommit, "public/industry-coverage/catalogue.json"));
  const rows = new Map(catalogue.categories.flatMap((category) => category.items).map((item) => [item.id, item]));
  assert.deepEqual(unresolvedPaths(repoRoot, rows), []);
  assert.deepEqual(rowsWithoutEvidence(rows), []);
  const tracked = new Set(gitText(["ls-files"]).split("\n").filter(Boolean));
  assert.equal(assertTraceable(repoRoot, rows, { isTracked: (path) => tracked.has(path) }).rows, 375);
});

check("proof-record", () => {
  const record = readFileSync(resolve(repoRoot, stepsPath), "utf8");
  assert.equal(asciiOnly(record), true, "the record contains non-ASCII");
  assert.match(record, /7a5907f5/);
  assert.match(record, /Jev review pending/);
  assert.match(showText(proofCommit, "walkthrough.md"), /T-07 follow-up: wall junction overlap no longer depends on generated ids/);
});

console.log(JSON.stringify({ result: failures ? "FAIL" : "PASS", checks: checks.length, failures, source: { codeCommit: fullCode, proofCommit: fullProof }, checksList: checks }, null, 2));
process.exitCode = failures ? 1 : 0;
