import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { assertTraceable, rowsWithoutEvidence, unresolvedPaths } from "../../../planning/professional-coverage/evidence-paths.mjs";

const packageDir = import.meta.dirname;
const repoRoot = resolve(packageDir, "..", "..", "..");
const packageRel = "proof/growth/2026-10-22-t04-area-deductions";
const codeCommit = "1d6d4061d2bdb087078773a46d88646804bec32c";
const proofCommit = "e61d6944de5573015196cc6ac8124812e8c562be";
const codePaths = ["src/studio/SourceAreaEditor.tsx", "src/studio/sourceAreaChanges.test.ts", "src/studio/sourceAreaChanges.ts", "src/studio/store.ts"];
const stepsPath = packageRel + "/steps/T-04.md";
const evidencePath = packageRel + "/browser/t04-area-deductions.json";
const registerPaths = [
  "PROFESSIONAL-A-Z-CHECKLIST.md",
  "planning/professional-coverage/validation.json",
  "planning/professional-coverage/audit-crosswalk.test.mjs",
  "public/industry-coverage/index.html",
  "public/industry-coverage/catalogue.json",
  "public/industry-coverage/requirements.csv",
];
const visits = ["01-self-crossing-refused", "02-opening-a", "03-both-openings", "04-refused-opening", "05-item-total", "06-after-reload"];
const runNames = ["desktop-1280x800", "tablet-834x1112"];
const captures = runNames.flatMap((run) => visits.map((visit) => `${packageRel}/runs/${run}/${visit}.png`));
const expectedProofFiles = [
  ...registerPaths,
  packageRel + "/browser/t04-area-deductions.json",
  packageRel + "/browser/t04-area-deductions.log",
  packageRel + "/browser/t04-area-deductions.mjs",
  packageRel + "/fixture/Synthetic-T04-Room.pdf",
  packageRel + "/fixture/geometry.mjs",
  packageRel + "/fixture/make-fixture.mjs",
  ...runNames.map((run) => `${packageRel}/runs/${run}/takeoff-items-Synthetic-T04-Room.csv`),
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
  assert.equal(subject(codeCommit), "feat(t04): draw openings inside a traced area and subtract each once");
  assert.deepEqual(names(codeCommit).filter((path) => !path.startsWith(packageRel + "/")), codePaths);
  assert.deepEqual(names(codeCommit).filter((path) => path.startsWith(packageRel + "/")), ["area-tests.log", "mutation.log", "src-tests.log", "typecheck.log"].map((name) => `${packageRel}/h0/${name}`));
  assert.ok(isAncestor(codeCommit, proofCommit));
  for (const path of codePaths) assert.equal(rootText(path), showText(proofCommit, path), path + " changed after the proof commit");
  const changes = showText(codeCommit, "src/studio/sourceAreaChanges.ts");
  assert.match(changes, /kind: "hole"/);
  assert.match(changes, /kind: "remove-hole"/);
  assert.match(changes, /The deduction could not be measured\./);
  assert.doesNotMatch(showText(codeCommit + "^", "src/studio/sourceAreaChanges.ts"), /remove-hole/, "the parent had no way to draw an opening");
  assert.match(showText(codeCommit, "src/studio/store.ts"), /beginAreaDeduction/);
  assert.match(showText(codeCommit, "src/studio/SourceAreaEditor.tsx"), /Add deduction \(opening\)/);
});

check("live-source-area-suites", () => {
  const output = run(process.execPath, ["--experimental-strip-types", "--test", "--test-reporter=tap", "src/studio/sourceAreaChanges.test.ts"], { stdio: ["ignore", "pipe", "pipe"] });
  assert.match(output, /^# fail 0$/m);
  assert.match(output, /T-04: a drawn opening is subtracted once/);
  assert.match(output, /T-04: an opening that touches or crosses the outline/);
});

check("h0-logs", () => {
  const read = (name) => showText(codeCommit, packageRel + "/h0/" + name);
  const mutation = read("mutation.log");
  assert.match(mutation, /✖ T-04: an opening that touches or crosses the outline/);
  assert.match(mutation, /ℹ pass 5/);
  assert.match(mutation, /ℹ fail 1/);
  assert.match(read("area-tests.log"), /ℹ pass 60/);
  assert.match(read("area-tests.log"), /ℹ fail 0/);
  assert.match(read("typecheck.log"), /^EXIT=0$/m);
  assert.match(read("src-tests.log"), /^EXIT=0$/m);
});

check("proof-commit-scope", () => {
  assert.equal(subject(proofCommit), "proof(t04): tick areas, holes and net deductions with desktop and tablet browser evidence");
  assert.deepEqual(names(proofCommit), expectedProofFiles);
  assert.ok(names(proofCommit).every((path) => !/LEDGER|master-plan|^src\//.test(path)), "the proof commit changes no source");
});

check("browser-evidence", () => {
  assert.equal(evidence.schema, "xray.t04.area-deductions/v1");
  assert.deepEqual(evidence.browserErrors, []);
  assert.equal(evidence.source.srcChanges, "");
  assert.equal(evidence.source.commit, codeCommit);
  assert.equal(sha256(gitBytes(proofCommit, packageRel + "/fixture/Synthetic-T04-Room.pdf")), evidence.fixture.sha256);
  assert.deepEqual(evidence.fixture.expected, { grossM2: 75, openingAM2: 1, openingBM2: 1.5, netAfterAM2: 74, netM2: 72.5, perimeterM: 35 });
  assert.deepEqual(evidence.runs.map((entry) => entry.name), runNames);
  const refusalA = /Holes must not overlap, touch, or contain one another/;
  const refusalB = /Every hole must be strictly inside the outer boundary/;
  for (const entry of evidence.runs) {
    assert.deepEqual(entry.checks.map((item) => item.id), ["self-crossing-outline-refused", "room-traced", "openings-subtract-once", "invalid-openings-refused", "item-total-and-csv", "remove-and-reload"], entry.name);
    assert.ok(entry.checks.every((item) => item.pass), entry.name + " has a failed check");
    assert.equal(entry.screenshots.length, 6, entry.name);
    const byId = Object.fromEntries(entry.checks.map((item) => [item.id, item]));
    assert.equal(byId["self-crossing-outline-refused"].areas, 0);
    assert.match(byId["self-crossing-outline-refused"].message, /crosses itself/);
    assert.ok(Math.abs(byId["room-traced"].grossM2 - 75) <= 75 * 0.002);
    assert.ok(Math.abs(byId["openings-subtract-once"].afterA - 74) <= 74 * 0.002);
    assert.ok(Math.abs(byId["openings-subtract-once"].net - 72.5) <= 72.5 * 0.002);
    assert.equal(byId["openings-subtract-once"].holes, 2);
    assert.match(byId["invalid-openings-refused"].refusals.overlapsA, refusalA);
    assert.match(byId["invalid-openings-refused"].refusals.crossesOutline, refusalB);
    assert.match(byId["invalid-openings-refused"].refusals.outsideOutline, refusalB);
    assert.equal(byId["item-total-and-csv"].itemTotal, "72.50");
    assert.equal(byId["remove-and-reload"].holesAfterReload, 2);
    assert.ok(Math.abs(byId["remove-and-reload"].restoredAfterRemovingA - 73.5) <= 73.5 * 0.002);
    assert.ok(Math.abs(byId["remove-and-reload"].netBeforeReload - 72.5) <= 72.5 * 0.002);
    const csvPath = `${packageRel}/runs/${entry.name}/takeoff-items-Synthetic-T04-Room.csv`;
    const lines = showText(proofCommit, csvPath).replace(/^﻿/, "").split("\n").filter(Boolean);
    const header = lines[0].split(",").map((c) => c.replace(/"/g, ""));
    const rows = lines.slice(1).map((line) => Object.fromEntries(line.split(",").map((c, k) => [header[k], c.replace(/^"|"$/g, "")])));
    const floor = rows.find((r) => r.Item === "Floor" && r.Sheet === "all");
    assert.ok(floor, "the committed summary CSV has a Floor total row");
    assert.ok(Math.abs(Number(floor.Quantity) - 72.5) <= 72.5 * 0.002, "the committed summary CSV carries 72.5 m2");
    assert.equal(byId["item-total-and-csv"].csvQuantity, Number(floor.Quantity));
    for (const shot of entry.screenshots) {
      assert.ok(captures.includes(packageRel + "/" + shot.file), "unexpected capture " + shot.file);
      assert.equal(sha256(gitBytes(proofCommit, packageRel + "/" + shot.file)), shot.sha256, shot.file + " bytes differ from the evidence");
    }
  }
});

check("fixture-regenerates", () => {
  const generated = JSON.parse(run(process.execPath, [resolve(packageDir, "fixture", "make-fixture.mjs")]).trim());
  assert.equal(generated.sha256, evidence.fixture.sha256, "the fixture generator is deterministic");
  assert.equal(gitText(["status", "--porcelain", "--", packageRel + "/fixture/Synthetic-T04-Room.pdf"]), "", "regenerating the fixture changed the committed file");
});

check("coverage-log", () => {
  const coverage = showText(proofCommit, packageRel + "/tests/coverage-tests.log");
  assert.match(coverage, /^# tests 34$/m);
  assert.match(coverage, /^# pass 34$/m);
  assert.match(coverage, /^# fail 0$/m);
  assert.match(showText(proofCommit, packageRel + "/browser/t04-area-deductions.log"), /T-04 acceptance passed at desktop-1280x800 and tablet-834x1112\./);
});

check("h1-checklist-row", () => {
  const row = checklist.match(/^- \[( |x)\] \*\*T-04\b[^\n]*$/m);
  assert.ok(row, "missing T-04 row");
  assert.equal(row[1], "x");
  assert.match(row[0], /State: verified/);
  assert.match(row[0], /Jev review pending/);
  assert.match(row[0], /proof\/growth\/2026-10-22-t04-area-deductions\/steps\/T-04\.md/);
  assert.equal(row[0].includes("not-assessed"), false);
});

check("register-counts-at-proof-commit", () => {
  assert.equal(checklistRows.length, 375);
  const count = (state) => checklistRows.filter((row) => row.state === state).length;
  assert.equal(count("verified"), 32);
  assert.equal(count("partial"), 87);
  assert.equal(count("not-assessed"), 0);
  assert.equal(checklistRows.filter((row) => row.checked).length, 32);
  assert.match(checklist, /119 \/ 375 state coverage = 32 verified \+ 87 partial\*\*; planned 1, gaps 235, in-progress 0, dependency-blocked 19, failed 1, not-assessed 0\./);
  assert.equal(validation.verifiedRequirements, 32);
  assert.match(crosswalk, /assert\.equal\(verified\.length, 32\)/);
  assert.match(crosswalk, /"T-03", "T-04", "T-09"/);
  assert.equal(catalogueItems.length, 375);
  assert.equal(catalogueItems.filter((item) => item.state === "verified").length, 32);
  assert.equal(catalogueItems.filter((item) => item.state === "not-assessed").length, 0);
  const t04 = registerRows.get("T-04");
  assert.equal(t04.state, "verified");
  assert.equal(t04.checked, true);
  assert.ok(t04.evidence.includes(stepsPath));
  assert.match(report, /<strong>32<\/strong><span>Acceptance rows checked<\/span>/);
  assert.match(report, /0<\/strong><span>Not assessed<\/span>/);
});

check("register-traceability", () => {
  assert.deepEqual(unresolvedPaths(repoRoot, registerRows), []);
  assert.deepEqual(rowsWithoutEvidence(registerRows), []);
  const tracked = new Set(gitText(["ls-files"]).split("\n").filter(Boolean));
  assert.equal(assertTraceable(repoRoot, registerRows, { isTracked: (path) => tracked.has(path) }).rows, 375);
});

check("proof-record-and-walkthrough", () => {
  assert.match(proofRecord, /^# T-04 - areas, holes and net deductions$/m);
  assert.match(proofRecord, /`1d6d4061`/);
  assert.match(proofRecord, /Jev review pending/);
  assert.match(h1Walkthrough, /T-04 areas, holes and net deductions proven, 31 to 32 verified/);
  assert.match(h1Walkthrough, /32 \/ 375 \(8\.5%\)/);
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

const summary = {
  result: failures ? "FAIL" : "PASS",
  checks: checks.length,
  failures,
  source: { codeCommit, proofCommit, proofSubject: subject(proofCommit), browserRunCommit: evidence.source.commit },
  browser: { runs: evidence.runs.map((entry) => ({ name: entry.name, checks: entry.checks.length, screenshots: entry.screenshots.length })), browserErrors: evidence.browserErrors.length },
  register: { verifiedAtProofCommit: 32, partial: 87, notAssessed: 0, coverage: "119 / 375", completion: "32 / 375 (8.5%)" },
  checksList: checks,
};
console.log(JSON.stringify(summary, null, 2));
process.exitCode = failures ? 1 : 0;
