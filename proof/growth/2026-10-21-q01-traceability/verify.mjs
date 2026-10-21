import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { assertTraceable, rowsWithoutEvidence, unresolvedPaths } from "../../../planning/professional-coverage/evidence-paths.mjs";

const packageDir = import.meta.dirname;
const repoRoot = resolve(packageDir, "..", "..", "..");
const packageRel = "proof/growth/2026-10-21-q01-traceability";
const codeCommit = "6bac7b47aef6ddd1f277573e71d24101765b801d";
const proofCommit = "1d206c9285917b38339d36617c80df6c2beddbd9";
const modulePath = "planning/professional-coverage/evidence-paths.mjs";
const testPath = "planning/professional-coverage/evidence-paths.test.mjs";
const stepsPath = packageRel + "/steps/Q-01.md";
const registerPaths = [
  "PROFESSIONAL-A-Z-CHECKLIST.md",
  "planning/professional-coverage/validation.json",
  "planning/professional-coverage/audit-crosswalk.test.mjs",
  "public/industry-coverage/index.html",
  "public/industry-coverage/catalogue.json",
  "public/industry-coverage/requirements.csv",
];
const expectedCodeFiles = [
  "PROFESSIONAL-A-Z-CHECKLIST.md",
  "package.json",
  "planning/professional-coverage/assessment.mjs",
  modulePath,
  testPath,
  "planning/professional-coverage/generate.mjs",
  "public/industry-coverage/catalogue.json",
  "public/industry-coverage/index.html",
  "public/industry-coverage/requirements.csv",
].sort();
const expectedProofFiles = [
  "PROFESSIONAL-A-Z-CHECKLIST.md",
  "planning/professional-coverage/audit-crosswalk.test.mjs",
  "planning/professional-coverage/validation.json",
  packageRel + "/steps/Q-01.md",
  packageRel + "/tests/coverage-tests-h0.log",
  packageRel + "/tests/coverage-tests.log",
  packageRel + "/tests/typecheck-and-build.log",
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

function gitText(args) {
  return execFileSync("git", args, {
    cwd: repoRoot,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
    timeout: 120_000,
  })
    .replace(/\r\n/g, "\n")
    .trim();
}

function showText(commit, path) {
  return gitText(["show", commit + ":" + path]);
}

function subject(commit) {
  return gitText(["show", "-s", "--format=%s", commit]);
}

function parent(commit) {
  return gitText(["rev-parse", commit + "^"]);
}

function names(commit) {
  return gitText(["show", "--name-only", "--format=", commit])
    .split("\n")
    .filter(Boolean)
    .sort();
}

function rootText(path) {
  return readFileSync(resolve(repoRoot, path), "utf8").replace(/\r\n/g, "\n").trim();
}

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function asciiOnly(text) {
  return [...text].every((character) => character.codePointAt(0) <= 126);
}

const moduleSource = showText(codeCommit, modulePath);
const testSource = showText(codeCommit, testPath);
const generatorSource = showText(codeCommit, "planning/professional-coverage/generate.mjs");
const assessmentSource = showText(codeCommit, "planning/professional-coverage/assessment.mjs");
const packageJson = JSON.parse(showText(codeCommit, "package.json"));
const h0CoverageLog = showText(proofCommit, packageRel + "/tests/coverage-tests-h0.log");
const h0BuildLog = showText(proofCommit, packageRel + "/tests/typecheck-and-build.log");
const h1CoverageLog = showText(proofCommit, packageRel + "/tests/coverage-tests.log");
const proofRecord = showText(proofCommit, stepsPath);
const checklist = showText(proofCommit, "PROFESSIONAL-A-Z-CHECKLIST.md");
const validation = JSON.parse(showText(proofCommit, "planning/professional-coverage/validation.json"));
const crosswalk = showText(proofCommit, "planning/professional-coverage/audit-crosswalk.test.mjs");
const report = showText(proofCommit, "public/industry-coverage/index.html");
const catalogue = JSON.parse(showText(proofCommit, "public/industry-coverage/catalogue.json"));
const requirementsCsv = showText(proofCommit, "public/industry-coverage/requirements.csv");
const h1Walkthrough = showText(proofCommit, "walkthrough.md");
const currentSteps = rootText(stepsPath);
const currentWalkthrough = rootText("walkthrough.md");
const catalogueItems = catalogue.categories.flatMap((category) => category.items);
const registerRows = new Map(catalogueItems.map((item) => [item.id, item]));
const checklistRows = [
  ...checklist.matchAll(/^- \[( |x)\] \*\*([A-Z]{1,2}-\d{2})\b[^\n]*?State: ([a-z-]+)/gm),
].map((match) => ({ checked: match[1] === "x", id: match[2], state: match[3] }));

check("code-commit-scope", () => {
  assert.equal(subject(codeCommit), "build(q01): enforce register traceability and correct stale row pointers");
  assert.deepEqual(names(codeCommit), expectedCodeFiles);
  assert.ok(names(codeCommit).every((path) => !/LEDGER|master-plan/.test(path)));
});

check("proof-commit-scope", () => {
  assert.equal(subject(proofCommit), "proof(q01): tick register traceability with enforced gate");
  assert.equal(parent(proofCommit), codeCommit);
  assert.deepEqual(names(proofCommit), expectedProofFiles);
  assert.ok(names(proofCommit).every((path) => !/LEDGER|master-plan/.test(path)));
});

check("gate-module", () => {
  assert.match(moduleSource, /export function assertTraceable/);
  assert.match(moduleSource, /export function unresolvedPaths/);
  assert.match(moduleSource, /export function rowsWithoutEvidence/);
  assert.match(moduleSource, /Register traceability failed - unresolved path\(s\)/);
  assert.match(moduleSource, /checked rows without code or proof/);
  assert.match(moduleSource, /checked rows name untracked path\(s\)/);
  assert.match(moduleSource, /existsSync\(resolve\(root, path\)\)/);
  assert.equal(asciiOnly(moduleSource), true);
  assert.equal(rootText(modulePath), moduleSource, "the gate module changed after the H0 commit");
});

check("generator-and-extractor-wiring", () => {
  assert.match(generatorSource, /import \{ assertTraceable \} from '\.\/evidence-paths\.mjs'/);
  assert.match(generatorSource, /if\(reviewed\)assertTraceable\(root, reviewed\.rows\)/);
  assert.match(assessmentSource, /\(\?:src-tauri\|src\|scripts\|planning\|proof\|screenshots\)/);
  assert.match(assessmentSource, /src-tauri\|src\|scripts\|planning/);
  assert.match(packageJson.scripts.test, /planning\/professional-coverage\/evidence-paths\.test\.mjs/);
});

check("gate-test", () => {
  assert.match(testSource, /every path a register row names resolves on disk/);
  assert.match(testSource, /every checked register row names both code and evidence/);
  assert.match(testSource, /fails closed on a missing path/);
  assert.match(testSource, /the gate fails closed when a checked row names no evidence/);
  assert.match(testSource, /the gate fails closed when a checked row names an untracked path/);
  assert.equal(asciiOnly(testSource), true);
  assert.equal(rootText(testPath), testSource, "the gate test changed after the H0 commit");
});

check("h0-coverage-log", () => {
  assert.match(h0CoverageLog, /^Q-01 H0 register traceability gates$/m);
  assert.match(h0CoverageLog, /^source\.commit: 6bac7b47aef6ddd1f277573e71d24101765b801d$/m);
  assert.match(h0CoverageLog, /^source\.changes: \(clean\)$/m);
  assert.match(h0CoverageLog, /^# tests 34$/m);
  assert.match(h0CoverageLog, /^# pass 34$/m);
  assert.match(h0CoverageLog, /^# fail 0$/m);
  assert.match(h0CoverageLog, /^exit: 0$/m);
  assert.equal(asciiOnly(h0CoverageLog), true);
});

check("h0-typecheck-and-build-log", () => {
  assert.match(h0BuildLog, /^Q-01 H0 register traceability gates$/m);
  assert.match(h0BuildLog, /^\$ npm run typecheck$/m);
  assert.match(h0BuildLog, /^\$ npm run build$/m);
  assert.match(h0BuildLog, /^exit: 0$/m);
  assert.match(h0BuildLog, /vite v8\.2\.2 building client environment/);
  assert.match(h0BuildLog, /DATABASE_URL not set/);
  assert.equal(asciiOnly(h0BuildLog), true);
});

check("h1-coverage-log", () => {
  assert.match(h1CoverageLog, /^Q-01 H1 register traceability suite$/m);
  assert.match(h1CoverageLog, /^code commit: 6bac7b47aef6ddd1f277573e71d24101765b801d \(H0\)$/m);
  assert.match(h1CoverageLog, /^# tests 34$/m);
  assert.match(h1CoverageLog, /^# pass 34$/m);
  assert.match(h1CoverageLog, /^# fail 0$/m);
  assert.match(h1CoverageLog, /^exit: 0$/m);
  assert.equal(asciiOnly(h1CoverageLog), true);
});

check("gate-runs-against-the-register", () => {
  assert.deepEqual(unresolvedPaths(repoRoot, registerRows), []);
  assert.deepEqual(rowsWithoutEvidence(registerRows), []);
  assert.equal(assertTraceable(repoRoot, registerRows).rows, 375);
  const tracked = new Set(gitText(["ls-files"]).split("\n").filter(Boolean));
  assert.equal(assertTraceable(repoRoot, registerRows, { isTracked: (path) => tracked.has(path) }).rows, 375);
  for (const item of catalogueItems.filter((entry) => entry.checked)) {
    for (const path of [...item.code, ...item.evidence]) {
      assert.ok(tracked.has(path), `${item.id} names an untracked path ${path}`);
    }
  }
});

check("gate-refuses-a-missing-path", () => {
  const rows = new Map([["QA-01", { checked: true, code: [modulePath], evidence: ["proof/growth/2026-10-21-q01-traceability/steps/absent.md"] }]]);
  assert.throws(() => assertTraceable(repoRoot, rows), /unresolved path/);
  const noEvidence = new Map([["QA-02", { checked: true, code: [modulePath], evidence: [] }]]);
  assert.throws(() => assertTraceable(repoRoot, noEvidence), /checked rows without code or proof/);
  const tracked = new Map([["QA-03", { checked: true, code: [modulePath], evidence: [modulePath] }]]);
  assert.throws(() => assertTraceable(repoRoot, tracked, { isTracked: () => false }), /untracked path/);
});

check("h1-checklist-row", () => {
  const row = checklist.match(/^- \[( |x)\] \*\*Q-01\b[^\n]*$/m);
  assert.ok(row, "missing Q-01 row");
  assert.equal(row[1], "x");
  assert.match(row[0], /State: verified/);
  assert.match(row[0], /reviewed by Codex 2026-10-21/);
  assert.match(row[0], /Jev review pending/);
  assert.match(row[0], /evidence-paths\.mjs/);
  assert.match(row[0], /evidence-paths\.test\.mjs/);
  assert.match(row[0], /22 unresolved pointers/);
  assert.match(row[0], /Code commit `6bac7b47`/);
  assert.match(row[0], /proof\/growth\/2026-10-21-q01-traceability\/steps\/Q-01\.md/);
  assert.equal(row[0].includes("Remaining:"), false);
});

check("register-counts", () => {
  assert.equal(checklistRows.length, 375);
  assert.equal(checklistRows.filter((row) => row.state === "verified").length, 18);
  assert.equal(checklistRows.filter((row) => row.state === "partial").length, 90);
  assert.equal(checklistRows.filter((row) => row.checked).length, 18);
  assert.equal(checklistRows.find((row) => row.id === "Q-01").checked, true);
  assert.equal(checklistRows.find((row) => row.id === "Q-01").state, "verified");
  assert.match(checklist, /^\| verified \| 18 \|/m);
  assert.match(checklist, /^\| partial \| 90 \|/m);
  assert.match(checklist, /108 \/ 375 state coverage = 18 verified \+ 90 partial/);
  assert.match(checklist, /^\*\*18 A.Z rows carry a verified state, and 18 rows are ticked:/m);
  assert.match(checklist, /`Q-01`/);
  assert.equal(validation.verifiedRequirements, 18);
  assert.match(crosswalk, /assert\.equal\(verified\.length, 18\)/);
  assert.match(crosswalk, /"Q-01"/);
  assert.match(crosswalk, /assert\.equal\(validation\.verifiedRequirements, 18\)/);
  assert.match(crosswalk, /<strong>18<\/strong><span>Acceptance rows checked<\/span>/);
  assert.equal(catalogueItems.length, 375);
  assert.equal(catalogueItems.filter((item) => item.state === "verified").length, 18);
  assert.equal(catalogueItems.filter((item) => item.state === "partial").length, 90);
  assert.equal(catalogueItems.filter((item) => item.checked).length, 18);
  const q01 = catalogueItems.find((item) => item.id === "Q-01");
  assert.equal(q01.state, "verified");
  assert.equal(q01.checked, true);
  assert.ok(q01.evidence.includes(stepsPath));
  const q05 = catalogueItems.find((item) => item.id === "Q-05");
  assert.equal(q05.state, "planned");
  assert.equal(q05.checked, false);
  assert.match(report, /<strong>18<\/strong><span>Acceptance rows checked<\/span>/);
  assert.match(report, /<strong>18<\/strong><span>Rows assessed as verified<\/span>/);
  assert.match(report, /<div class="state-count" data-state="partial"><div><strong>90<\/strong><span>Partial<\/span>/);
  assert.ok(requirementsCsv.includes('"Q-01"'));
  assert.ok(requirementsCsv.includes('"verified"'));
});

check("h1-proof-record", () => {
  assert.match(proofRecord, /^# Q-01 - register traceability enforced by a fail-closed tool$/m);
  assert.match(proofRecord, /6bac7b47aef6ddd1f277573e71d24101765b801d/);
  assert.match(proofRecord, /34\/34/);
  assert.match(proofRecord, /18 verified \+ 90 partial/);
  assert.match(proofRecord, /108 \/ 375 state coverage/);
  assert.match(proofRecord, /0 unresolved/);
  assert.match(proofRecord, /Jev review remains pending/);
  assert.match(currentSteps, /1d206c9285917b38339d36617c80df6c2beddbd9/);
  assert.match(currentSteps, /Commit-pinned verification/);
  assert.match(currentSteps, /verify\.mjs/);
  assert.match(currentSteps, /verification\.log/);
  assert.equal(asciiOnly(proofRecord), true);
  assert.equal(asciiOnly(currentSteps), true);
});

check("h1-walkthrough-and-addendum", () => {
  assert.match(h1Walkthrough, /Q-01 register traceability enforced, 17 to 18 verified/);
  assert.match(h1Walkthrough, /Code commit `6bac7b47`/);
  assert.match(h1Walkthrough, /18 \/ 375 \(4\.8%\)/);
  assert.match(h1Walkthrough, /proof\/growth\/2026-10-21-q01-traceability/);
  assert.match(h1Walkthrough, /Jev review remains pending/);
  assert.match(currentWalkthrough, /Proof commit: `1d206c9285917b38339d36617c80df6c2beddbd9`/);
  assert.match(currentWalkthrough, /verification\.log/);
});

check("addendum-scope", () => {
  for (const path of registerPaths) {
    assert.equal(rootText(path), showText(proofCommit, path), "addendum changed " + path);
  }
  const scoped = gitText([
    "diff",
    "--name-only",
    proofCommit,
    "--",
    packageRel,
    "PROFESSIONAL-A-Z-CHECKLIST.md",
    "planning/professional-coverage",
    "public/industry-coverage",
    "walkthrough.md",
    "package.json",
  ])
    .split("\n")
    .filter(Boolean);
  const untracked = gitText(["ls-files", "--others", "--exclude-standard", "--", packageRel])
    .split("\n")
    .filter(Boolean);
  const addendumPaths = [...new Set([...scoped, ...untracked])].sort();
  const allowed = [stepsPath, packageRel + "/verification.log", packageRel + "/verify.mjs", "walkthrough.md"];
  for (const path of addendumPaths) assert.ok(allowed.includes(path), "unexpected addendum path " + path);
  for (const path of [stepsPath, packageRel + "/verify.mjs", "walkthrough.md"]) {
    assert.ok(addendumPaths.includes(path), "addendum is missing " + path);
  }
  assert.equal(existsSync(resolve(repoRoot, packageRel, "verify.mjs")), true);
  assert.equal(gitText(["status", "--porcelain", "--", "planning", "public", "package.json"]), "");
});

check("ascii-proof-files", () => {
  for (const [label, text] of [
    ["proof record", proofRecord],
    ["h0 coverage log", h0CoverageLog],
    ["h1 coverage log", h1CoverageLog],
    ["build log", h0BuildLog],
    ["addendum record", currentSteps],
  ]) {
    assert.equal(asciiOnly(text), true, label + " contains non-ASCII");
  }
});

const summary = {
  result: failures ? "FAIL" : "PASS",
  checks: checks.length,
  failures,
  source: {
    codeCommit,
    codeSubject: subject(codeCommit),
    proofCommit,
    proofSubject: subject(proofCommit),
  },
  gate: {
    module: modulePath,
    moduleSha256: sha256(Buffer.from(moduleSource, "utf8")),
    rows: registerRows.size,
    unresolved: unresolvedPaths(repoRoot, registerRows).length,
    checkedWithoutEvidence: rowsWithoutEvidence(registerRows).length,
  },
  register: {
    verified: checklistRows.filter((row) => row.state === "verified").length,
    partial: checklistRows.filter((row) => row.state === "partial").length,
    checked: checklistRows.filter((row) => row.checked).length,
    coverage: "108 / 375",
    completion: "18 / 375 (4.8%)",
  },
  checksList: checks,
};
console.log(JSON.stringify(summary, null, 2));
process.exitCode = failures ? 1 : 0;
