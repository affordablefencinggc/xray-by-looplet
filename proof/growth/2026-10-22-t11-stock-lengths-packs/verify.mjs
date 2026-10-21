import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { assertTraceable, rowsWithoutEvidence, unresolvedPaths } from "../../../planning/professional-coverage/evidence-paths.mjs";

const packageDir = import.meta.dirname;
const repoRoot = resolve(packageDir, "..", "..", "..");
const packageRel = "proof/growth/2026-10-22-t11-stock-lengths-packs";
const codeCommit = "0c02a8a0bf5cd91817359e73d94fd3c68f6147ce";
const fixCommit = "d1727422de643cebeba216e156c8fe8545c34743";
const proofCommit = "f0dbd73d17d3bbb0dfe52a7f0ccff4c0285bac14";
const stepsPath = packageRel + "/steps/T-11.md";
const evidencePath = packageRel + "/browser/t11-stock-lengths-packs.json";
const registerPaths = [
  "PROFESSIONAL-A-Z-CHECKLIST.md",
  "planning/professional-coverage/validation.json",
  "planning/professional-coverage/audit-crosswalk.test.mjs",
  "public/industry-coverage/index.html",
  "public/industry-coverage/catalogue.json",
  "public/industry-coverage/requirements.csv",
];
const visits = ["01-purchase-lines", "02-repacked-cleared-refused", "03-after-reload"];
const runNames = ["desktop-1280x800", "tablet-834x1112"];
const captures = runNames.flatMap((run) => visits.map((visit) => `${packageRel}/runs/${run}/${visit}.png`));
const expectedProofFiles = [
  ...registerPaths,
  packageRel + "/browser/t11-stock-lengths-packs.json",
  packageRel + "/browser/t11-stock-lengths-packs.log",
  packageRel + "/browser/t11-stock-lengths-packs.mjs",
  packageRel + "/fixture/Synthetic-T11-Room.pdf",
  packageRel + "/fixture/geometry.mjs",
  packageRel + "/fixture/make-fixture.mjs",
  ...runNames.flatMap((run) => ["takeoff-evidence.csv", "takeoff-items-summary.csv"].map((name) => `${packageRel}/runs/${run}/${name}`)),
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
  assert.equal(subject(codeCommit), "feat(t11): buy takeoff items in whole stock lengths or packs, distinct from net and order quantity");
  assert.equal(subject(fixCommit), "fix(t11): show the kept pack size again when an invalid one is refused");
  const outside = (commit) => names(commit).filter((path) => !path.startsWith(packageRel + "/"));
  assert.deepEqual(outside(codeCommit), ["scripts/src-test-files.json", "src/studio/TakeoffItemsView.tsx", "src/studio/domain.ts", "src/studio/store.ts", "src/studio/takeoffItems.test.ts", "src/studio/takeoffItems.ts", "src/studio/takeoffPurchase.test.ts"]);
  assert.deepEqual(outside(fixCommit), ["src/studio/TakeoffItemsView.tsx"]);
  assert.ok(isAncestor(codeCommit, fixCommit) && isAncestor(fixCommit, proofCommit));
  for (const path of ["src/studio/takeoffItems.ts", "src/studio/takeoffPurchase.test.ts", "src/studio/domain.ts"]) assert.equal(rootText(path), showText(proofCommit, path), path + " changed after the proof commit");
  assert.match(showText(codeCommit, "src/studio/takeoffItems.ts"), /Math\.ceil\(orderQuantity \/ packSize - 1e-9\)/);
  assert.match(showText(codeCommit, "src/studio/domain.ts"), /packSize: z\.number\(\)/);
  assert.doesNotMatch(showText(codeCommit + "^", "src/studio/takeoffItems.ts"), /purchaseQuantity/, "the parent had no purchased quantity");
  assert.match(showText(fixCommit, "src/studio/TakeoffItemsView.tsx"), /:pack:\$\{total\.item\.packSize \?\? ""\}:\$\{error \?\? ""\}/);
  assert.match(showText(codeCommit, "scripts/src-test-files.json"), /"src\/studio\/takeoffPurchase\.test\.ts"/);
});

check("live-takeoff-suites", () => {
  const output = run(process.execPath, ["--experimental-strip-types", "--test", "--test-reporter=tap", "src/studio/takeoffPurchase.test.ts", "src/studio/takeoffItems.test.ts", "src/studio/TakeoffItemsView.test.ts"], { stdio: ["ignore", "pipe", "pipe"] });
  assert.match(output, /^# fail 0$/m);
  assert.match(output, /rounds purchased packs up and keeps net, order and purchased quantities distinct/);
  assert.match(output, /both CSV exports carry the pack size/);
});

check("h0-logs", () => {
  const read = (commit, name) => showText(commit, packageRel + "/h0/" + name);
  const mutation = read(codeCommit, "mutation.log");
  assert.match(mutation, /✖ buys no extra pack for an exact multiple/);
  assert.match(mutation, /ℹ pass 5/);
  assert.match(mutation, /ℹ fail 1/);
  assert.match(read(codeCommit, "takeoff-tests.log"), /ℹ tests 115/);
  assert.match(read(codeCommit, "takeoff-tests.log"), /ℹ fail 0/);
  assert.match(read(codeCommit, "typecheck.log"), /^EXIT=0$/m);
  assert.match(read(codeCommit, "src-tests.log"), /^EXIT=0$/m);
  assert.match(read(fixCommit, "typecheck-field-fix.log"), /^EXIT=0$/m);
  assert.match(read(fixCommit, "takeoff-tests-field-fix.log"), /ℹ pass 66/);
});

check("proof-commit-scope", () => {
  assert.equal(subject(proofCommit), "proof(t11): tick stock lengths, packs and wastage with desktop and tablet browser evidence");
  assert.deepEqual(names(proofCommit), expectedProofFiles);
  assert.ok(names(proofCommit).every((path) => !/LEDGER|master-plan|^src\//.test(path)), "the proof commit changes no source");
});

check("browser-evidence", () => {
  assert.equal(evidence.schema, "xray.t11.stock-lengths-packs/v1");
  assert.deepEqual(evidence.browserErrors, []);
  assert.equal(evidence.source.srcChanges, "");
  assert.equal(evidence.source.commit, fixCommit);
  assert.equal(sha256(gitBytes(proofCommit, packageRel + "/fixture/Synthetic-T11-Room.pdf")), evidence.fixture.sha256);
  assert.deepEqual(Object.fromEntries(Object.entries(evidence.fixture.expected).map(([key, value]) => [key, value.packs])), { floor: 8, skirting: 7, skirtingRepacked: 8, brackets: 2 });
  assert.deepEqual(evidence.runs.map((entry) => entry.name), runNames);
  for (const entry of evidence.runs) {
    assert.deepEqual(entry.checks.map((item) => item.id), ["purchase-lines-on-screen", "csv-exports", "repack-clear-refuse", "reload"], entry.name);
    assert.ok(entry.checks.every((item) => item.pass), entry.name + " has a failed check");
    assert.equal(entry.screenshots.length, 3, entry.name);
    const [lines, csv, repack, reload] = entry.checks;
    assert.deepEqual([lines.items.floor.packs, lines.items.skirting.packs, lines.items.brackets.packs], [8, 7, 2]);
    assert.deepEqual([lines.items.floor.purchased, lines.items.skirting.purchased, lines.items.brackets.purchased], [80, 42, 4]);
    assert.ok(lines.items.skirting.net < lines.items.skirting.order && lines.items.skirting.order < lines.items.skirting.purchased, "net < order < purchased");
    assert.deepEqual(csv.summaryColumns, ["PackSize", "PacksToBuy", "PurchasedQuantity", "SurplusQuantity"]);
    assert.equal(repack.repacked.packs, 8);
    assert.match(repack.refused, /stock length or pack size must be greater than 0/i);
    assert.deepEqual(reload.items.map((item) => item.pack), [10, 5, null]);
    const csvPath = `${packageRel}/runs/${entry.name}/takeoff-items-summary.csv`;
    const lines2 = showText(proofCommit, csvPath).replace(/^﻿/, "").split("\n").filter(Boolean);
    const header = lines2[0].split(",").map((cell) => cell.replace(/"/g, ""));
    const rows = lines2.slice(1).map((line) => Object.fromEntries(line.split(",").map((cell, index) => [header[index], cell.replace(/^"|"$/g, "")])));
    const total = (item) => rows.find((row) => row.Item === item && row.Sheet === "all");
    assert.deepEqual([total("Floor").PacksToBuy, total("Skirting").PacksToBuy, total("Brackets").PacksToBuy], ["8", "7", "2"], "the committed summary CSV carries the packs");
    assert.equal(total("Skirting").OrderQuantity, "38.5");
    assert.equal(total("Skirting").PurchasedQuantity, "42");
    for (const shot of entry.screenshots) {
      assert.ok(captures.includes(packageRel + "/" + shot.file), "unexpected capture " + shot.file);
      assert.equal(sha256(gitBytes(proofCommit, packageRel + "/" + shot.file)), shot.sha256, shot.file + " bytes differ from the evidence");
    }
  }
  assert.match(showText(proofCommit, packageRel + "/browser/t11-stock-lengths-packs.log"), /T-11 acceptance passed at desktop-1280x800 and tablet-834x1112\./);
});

check("fixture-regenerates", () => {
  const generated = JSON.parse(run(process.execPath, [resolve(packageDir, "fixture", "make-fixture.mjs")]).trim());
  assert.equal(generated.sha256, evidence.fixture.sha256, "the fixture generator is deterministic");
  assert.equal(gitText(["status", "--porcelain", "--", packageRel + "/fixture/Synthetic-T11-Room.pdf"]), "", "regenerating the fixture changed the committed file");
});

check("coverage-log", () => {
  const coverage = showText(proofCommit, packageRel + "/tests/coverage-tests.log");
  assert.match(coverage, /^# tests 39$/m); assert.match(coverage, /^# pass 39$/m); assert.match(coverage, /^# fail 0$/m);
});

check("h1-checklist-row", () => {
  const row = checklist.match(/^- \[( |x)\] \*\*T-11\b[^\n]*$/m);
  assert.ok(row, "missing T-11 row");
  assert.equal(row[1], "x");
  assert.match(row[0], /State: verified/);
  assert.match(row[0], /Jev review pending/);
  assert.match(row[0], /proof\/growth\/2026-10-22-t11-stock-lengths-packs\/steps\/T-11\.md/);
  assert.equal(row[0].includes("not-assessed"), false);
});

check("register-counts-at-proof-commit", () => {
  assert.equal(checklistRows.length, 375);
  const count = (state) => checklistRows.filter((row) => row.state === state).length;
  assert.equal(count("verified"), 42);
  assert.equal(count("partial"), 87);
  assert.equal(count("not-assessed"), 0);
  assert.equal(checklistRows.filter((row) => row.checked).length, 42);
  assert.match(checklist, /129 \/ 375 state coverage = 42 verified \+ 87 partial\*\*/);
  assert.equal(validation.verifiedRequirements, 42);
  assert.match(crosswalk, /assert\.equal\(verified\.length, 42\)/);
  assert.match(crosswalk, /"T-10", "T-11", "T-13"/);
  assert.equal(catalogueItems.length, 375);
  assert.equal(catalogueItems.filter((item) => item.state === "verified").length, 42);
  const t11 = registerRows.get("T-11");
  assert.equal(t11.state, "verified");
  assert.equal(t11.checked, true);
  assert.ok(t11.evidence.includes(stepsPath));
  assert.match(report, /<strong>42<\/strong><span>Acceptance rows checked<\/span>/);
});

check("register-traceability", () => {
  assert.deepEqual(unresolvedPaths(repoRoot, registerRows), []);
  assert.deepEqual(rowsWithoutEvidence(registerRows), []);
  const tracked = new Set(gitText(["ls-files"]).split("\n").filter(Boolean));
  assert.equal(assertTraceable(repoRoot, registerRows, { isTracked: (path) => tracked.has(path) }).rows, 375);
});

check("proof-record-and-walkthrough", () => {
  assert.match(proofRecord, /^# T-11 - stock lengths, packs and wastage$/m);
  assert.match(proofRecord, /`0c02a8a0`/);
  assert.match(proofRecord, /Jev review pending/);
  assert.match(h1Walkthrough, /T-11 stock lengths, packs and wastage proven, 41 to 42 verified/);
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
  source: { codeCommit, fixCommit, proofCommit, proofSubject: subject(proofCommit), browserRunCommit: evidence.source.commit },
  browser: { runs: evidence.runs.map((entry) => ({ name: entry.name, checks: entry.checks.length, screenshots: entry.screenshots.length })), browserErrors: evidence.browserErrors.length },
  register: { verifiedAtProofCommit: 42, partial: 87, notAssessed: 0, coverage: "129 / 375", completion: "42 / 375 (11.2%)" },
  checksList: checks,
}, null, 2));
process.exitCode = failures ? 1 : 0;
