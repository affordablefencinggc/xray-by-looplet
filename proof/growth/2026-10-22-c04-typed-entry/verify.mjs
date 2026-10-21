import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { assertTraceable, rowsWithoutEvidence, unresolvedPaths } from "../../../planning/professional-coverage/evidence-paths.mjs";

const packageDir = import.meta.dirname;
const repoRoot = resolve(packageDir, "..", "..", "..");
const packageRel = "proof/growth/2026-10-22-c04-typed-entry";
const codeCommit = "bad345ca488171f17bc197b0859a1baad4009e90";
const impactPath = "src/studio/architect/precision.ts";
const componentPath = "src/studio/architect/ArchitectWorkspace.tsx";
const testPath = "src/studio/architect/typedEntry.test.ts";
const proofCommit = "2a004b0d717d5d02a2f989535b19c6ad069ae3e6";
const stepsPath = packageRel + "/steps/C-04.md";
const evidencePath = packageRel + "/browser/c04-typed-entry.json";
const registerPaths = [
  "PROFESSIONAL-A-Z-CHECKLIST.md",
  "planning/professional-coverage/validation.json",
  "planning/professional-coverage/audit-crosswalk.test.mjs",
  "public/industry-coverage/index.html",
  "public/industry-coverage/catalogue.json",
  "public/industry-coverage/requirements.csv",
];
const visits = ["01-length-and-angle", "02-relative-offset", "03-refused-entry", "04-aimed-length", "05-after-reload"];
const runNames = ["desktop-1280x800", "tablet-834x1112"];
const captures = runNames.flatMap((run) => visits.map((visit) => `${packageRel}/runs/${run}/${visit}.png`));
const expectedProofFiles = [
  ...registerPaths,
  packageRel + "/browser/c04-typed-entry.json",
  packageRel + "/browser/c04-typed-entry.log",
  packageRel + "/browser/c04-typed-entry.mjs",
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
  assert.equal(subject(codeCommit), "feat(c04): typed length<angle, absolute and relative coordinate entry in the drawing entry field");
  assert.deepEqual(names(codeCommit).filter((path) => !path.startsWith(packageRel + "/")), [componentPath, impactPath, testPath, "scripts/src-test-files.json"].sort());
  assert.ok(isAncestor(codeCommit, proofCommit));
  for (const path of [componentPath, impactPath, testPath]) assert.equal(rootText(path), showText(codeCommit, path), path + " changed after the code commit");
  assert.match(showText(codeCommit, impactPath), /export function parseTypedEntry/);
  assert.match(showText(codeCommit, componentPath), /parseTypedEntry\(length, anchor\)/);
  assert.ok(JSON.parse(showText(codeCommit, "scripts/src-test-files.json")).includes(testPath), "the new suite is registered in the commit that adds it");
  assert.doesNotMatch(showText(codeCommit + "^", impactPath), /parseTypedEntry/, "the parent had no typed entry parser");
});

check("live-typed-entry-suite", () => {
  const output = run(process.execPath, ["--experimental-strip-types", "--test", "--test-reporter=tap", testPath, "src/studio/architect/architect.test.ts"], { stdio: ["ignore", "pipe", "pipe"] });
  assert.match(output, /^# fail 0$/m);
  assert.match(output, /C-04: length and angle give the exact vector/);
});

check("h0-logs", () => {
  const read = (name) => showText(codeCommit, packageRel + "/h0/" + name);
  const mutation = read("mutation.log");
  assert.match(mutation, /✖ C-04: length and angle give the exact vector from the last point/);
  assert.match(mutation, /^\S pass 3$/m);
  assert.match(mutation, /^\S fail 1$/m);
  assert.match(read("typed-entry-tests.log"), /^\S pass 27$/m);
  assert.match(read("typecheck.log"), /^EXIT=0$/m);
  assert.match(read("src-tests.log"), /^EXIT=0$/m);
});

check("proof-commit-scope", () => {
  assert.equal(subject(proofCommit), "proof(c04): tick numeric and relative entry with desktop and tablet browser evidence");
  assert.deepEqual(names(proofCommit), expectedProofFiles);
  assert.ok(names(proofCommit).every((path) => !/LEDGER|master-plan|^src\//.test(path)), "the proof commit changes no source");
});

check("browser-evidence", () => {
  assert.equal(evidence.schema, "xray.c04.typed-entry/v1");
  assert.deepEqual(evidence.browserErrors, []);
  assert.equal(evidence.source.srcChanges, "");
  assert.ok(isAncestor(codeCommit, evidence.source.commit), "the harness ran on or after the code commit");
  assert.ok(isAncestor(evidence.source.commit, proofCommit), "the harness ran before the proof commit");
  assert.deepEqual(evidence.runs.map((entry) => entry.name), runNames);
  const rad = (d) => d * Math.PI / 180;
  for (const entry of evidence.runs) {
    assert.deepEqual(entry.checks.map((item) => item.id), ["length-and-angle", "relative-offset", "negative-angle-and-absolute", "refusals", "length-along-polar-aim", "reload"], entry.name);
    assert.equal(entry.screenshots.length, 5, entry.name);
    const first = entry.checks.find((item) => item.id === "length-and-angle");
    assert.deepEqual(first.wall.a, [0, 0]);
    assert.ok(Math.abs(first.wall.b[0] - 4500 * Math.cos(rad(30))) < 0.001 && Math.abs(first.wall.b[1] - 4500 * Math.sin(rad(30))) < 0.001);
    assert.ok(Math.abs(first.length - 4500) < 0.01 && Math.abs(first.angle - 30) < 1e-4);
    const rel = entry.checks.find((item) => item.id === "relative-offset").wall;
    assert.ok(Math.abs(rel.b[0] - rel.a[0] + 800) < 0.001 && Math.abs(rel.b[1] - rel.a[1] - 600) < 0.001);
    assert.deepEqual(entry.checks.find((item) => item.id === "negative-angle-and-absolute").walls[1].b, [1200, 3400]);
    assert.match(entry.checks.find((item) => item.id === "refusals").message, /Type a length/);
    assert.equal(entry.checks.find((item) => item.id === "refusals").walls, 4);
    const aimed = entry.checks.find((item) => item.id === "length-along-polar-aim");
    assert.ok(Math.abs(aimed.aimAngle - 40) < 0.01 && aimed.snappedTo === 30 && Math.abs(aimed.angle - 30) < 1e-3 && Math.abs(aimed.length - 2500) < 0.01);
    assert.equal(entry.checks.find((item) => item.id === "reload").walls, 5);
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
  assert.match(showText(proofCommit, packageRel + "/browser/c04-typed-entry.log"), /C-04 acceptance passed at desktop-1280x800 and tablet-834x1112\./);
});

check("h1-checklist-row", () => {
  const row = checklist.match(/^- \[( |x)\] \*\*C-04\b[^\n]*$/m);
  assert.ok(row, "missing C-04 row");
  assert.equal(row[1], "x");
  assert.match(row[0], /State: verified/);
  assert.match(row[0], /Jev review pending/);
  assert.match(row[0], /proof\/growth\/2026-10-22-c04-typed-entry\/steps\/C-04\.md/);
  assert.equal(row[0].includes("not-assessed"), false);
});

check("register-counts-at-proof-commit", () => {
  assert.equal(checklistRows.length, 375);
  const count = (state) => checklistRows.filter((row) => row.state === state).length;
  assert.equal(count("verified"), 30);
  assert.equal(count("partial"), 89);
  assert.equal(count("not-assessed"), 0);
  assert.equal(checklistRows.filter((row) => row.checked).length, 30);
  assert.match(checklist, /119 \/ 375 state coverage = 30 verified \+ 89 partial\*\*; planned 1, gaps 235, in-progress 0, dependency-blocked 19, failed 1, not-assessed 0\./);
  assert.equal(validation.verifiedRequirements, 30);
  assert.match(crosswalk, /assert\.equal\(verified\.length, 30\)/);
  assert.match(crosswalk, /"C-03", "C-04", "C-09"/);
  assert.equal(catalogueItems.length, 375);
  assert.equal(catalogueItems.filter((item) => item.state === "verified").length, 30);
  assert.equal(catalogueItems.filter((item) => item.state === "not-assessed").length, 0);
  const c04 = registerRows.get("C-04");
  assert.equal(c04.state, "verified");
  assert.equal(c04.checked, true);
  assert.ok(c04.evidence.includes(stepsPath));
  assert.match(report, /<strong>30<\/strong><span>Acceptance rows checked<\/span>/);
  assert.match(report, /0<\/strong><span>Not assessed<\/span>/);
});

check("register-traceability", () => {
  assert.deepEqual(unresolvedPaths(repoRoot, registerRows), []);
  assert.deepEqual(rowsWithoutEvidence(registerRows), []);
  const tracked = new Set(gitText(["ls-files"]).split("\n").filter(Boolean));
  assert.equal(assertTraceable(repoRoot, registerRows, { isTracked: (path) => tracked.has(path) }).rows, 375);
});

check("proof-record-and-walkthrough", () => {
  assert.match(proofRecord, /^# C-04 - numeric and relative entry$/m);
    assert.match(proofRecord, /`bad345ca`/);
  assert.match(proofRecord, /Jev review pending/);
  assert.match(h1Walkthrough, /C-04 numeric and relative entry proven, 29 to 30 verified/);
  assert.match(h1Walkthrough, /30 \/ 375 \(8\.0%\)/);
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
  register: { verifiedAtProofCommit: 30, partial: 89, notAssessed: 0, coverage: "119 / 375", completion: "30 / 375 (8.0%)" },
  checksList: checks,
};
console.log(JSON.stringify(summary, null, 2));
process.exitCode = failures ? 1 : 0;
