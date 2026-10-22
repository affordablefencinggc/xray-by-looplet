import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { assertTraceable, rowsWithoutEvidence, unresolvedPaths } from "../../../planning/professional-coverage/evidence-paths.mjs";

const packageDir = import.meta.dirname;
const repoRoot = resolve(packageDir, "..", "..", "..");
const packageRel = "proof/growth/2026-10-22-z13-capability-contract";
const codeCommit = "836bdede52bd1faf69e7bc8d2ed898b491f18940";
const proofCommit = "46301d789d0afec5ff27d1f556c01072ffe3c818";
const stepsPath = packageRel + "/steps/Z-13.md";
const runNames = ["desktop-1280x800", "tablet-834x1112"];
const images = runNames.flatMap((run) => ["01-about-this-build.png", "02-known-limits.png"].map((name) => `${packageRel}/runs/${run}/${name}`));
const expectedProofFiles = [
  "PROFESSIONAL-A-Z-CHECKLIST.md", "planning/professional-coverage/validation.json", "planning/professional-coverage/audit-crosswalk.test.mjs",
  "public/industry-coverage/index.html", "public/industry-coverage/catalogue.json", "public/industry-coverage/requirements.csv", "walkthrough.md",
  packageRel + "/browser/z13-capability-contract.json", packageRel + "/browser/z13-capability-contract.log", packageRel + "/browser/z13-capability-contract.mjs",
  packageRel + "/smoke/smoke-all-screens.log", stepsPath, packageRel + "/tests/coverage-tests.log", ...images,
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

const evidence = JSON.parse(showText(proofCommit, packageRel + "/browser/z13-capability-contract.json"));
const proofRecord = showText(proofCommit, stepsPath);
const checklist = showText(proofCommit, "PROFESSIONAL-A-Z-CHECKLIST.md");
const validation = JSON.parse(showText(proofCommit, "planning/professional-coverage/validation.json"));
const crosswalk = showText(proofCommit, "planning/professional-coverage/audit-crosswalk.test.mjs");
const catalogue = JSON.parse(showText(proofCommit, "public/industry-coverage/catalogue.json"));
const registerRows = new Map(catalogue.categories.flatMap((category) => category.items).map((item) => [item.id, item]));
const checklistRows = [...checklist.matchAll(/^- \[( |x)\] \*\*([A-Z]{1,2}-\d{2})\b[^\n]*?State: ([a-z-]+)/gm)].map((match) => ({ checked: match[1] === "x", id: match[2], state: match[3] }));
const currentSteps = rootText(stepsPath), currentWalkthrough = rootText("walkthrough.md");

check("code-commit-scope", () => {
  assert.equal(subject(codeCommit), "feat(z13): show the delivered limits and verified platform support inside the app (Settings, About this build)");
  const outside = names(codeCommit).filter((path) => !path.startsWith(packageRel + "/"));
  assert.deepEqual(outside, ["scripts/src-test-files.json", "src/studio/AboutBuildSection.tsx", "src/studio/SettingsRail.tsx", "src/studio/capabilityContract.test.ts", "src/studio/capabilityContract.ts", "src/studio/workspacePanels.css"]);
  assert.ok(isAncestor(codeCommit, proofCommit));
  for (const path of ["src/studio/capabilityContract.ts", "src/studio/capabilityContract.test.ts", "src/studio/AboutBuildSection.tsx"]) assert.equal(rootText(path), showText(proofCommit, path), path + " changed after the proof commit");
  assert.match(showText(codeCommit, "src/studio/SettingsRail.tsx"), /"About this build"/);
  assert.doesNotMatch(showText(codeCommit + "^", "src/studio/SettingsRail.tsx"), /About this build/, "the parent had no such section");
  assert.match(showText(codeCommit, "scripts/src-test-files.json"), /"src\/studio\/capabilityContract\.test\.ts"/);
});

check("live-contract-test", () => {
  const output = run(process.execPath, ["--experimental-strip-types", "--test", "--test-reporter=tap", "src/studio/capabilityContract.test.ts"], { stdio: ["ignore", "pipe", "pipe"] });
  assert.match(output, /^# fail 0$/m);
  assert.match(output, /every limit it quotes from the build record is still in that record/);
});

check("h0-logs", () => {
  const read = (name) => showText(codeCommit, packageRel + "/h0/" + name);
  assert.match(read("mutation.log"), /✖ every limit it quotes from the build record is still in that record/);
  assert.match(read("mutation.log"), /ℹ fail 1/);
  assert.match(read("contract-tests.log"), /ℹ pass 4/);
  assert.match(read("typecheck.log"), /^EXIT=0$/m);
  assert.match(read("src-tests.log"), /^EXIT=0$/m);
});

check("proof-commit-scope", () => {
  assert.equal(subject(proofCommit), "proof(z13): tick release notes and capability contract with desktop and tablet browser evidence");
  assert.deepEqual(names(proofCommit), expectedProofFiles);
  assert.ok(names(proofCommit).every((path) => !path.startsWith("src/")), "the proof commit changes no source");
});

check("browser-evidence-and-record-comparison", () => {
  assert.deepEqual(evidence.browserErrors, []);
  assert.equal(evidence.source.srcChanges, "");
  assert.equal(evidence.source.commit, codeCommit);
  const record = readFileSync(resolve(repoRoot, "LATEST-VERIFIED-BUILD.md"), "utf8");
  assert.equal(evidence.record.build, record.match(/Build \*\*([0-9a-f]{12})\*\*/)[1], "the build the harness compared with is the record's current build");
  assert.deepEqual(evidence.runs.map((entry) => entry.name), runNames);
  for (const entry of evidence.runs) {
    assert.deepEqual(entry.checks.map((item) => item.id), ["about-this-build", "reachable-after-reload"], entry.name);
    const page = entry.checks[0];
    assert.equal(page.buildOnScreen, evidence.record.build);
    assert.equal(page.platformRows, 4);
    assert.equal(page.limitsShown, 4);
    assert.equal(evidence.record.limits.length, 3);
    assert.equal(entry.screenshots.length, 2);
    for (const shot of entry.screenshots) {
      assert.ok(images.includes(packageRel + "/" + shot.file), "unexpected image " + shot.file);
      assert.equal(sha256(gitBytes(proofCommit, packageRel + "/" + shot.file)), shot.sha256, shot.file + " bytes differ from the evidence");
    }
  }
  assert.match(showText(proofCommit, packageRel + "/browser/z13-capability-contract.log"), /Z-13 capability-contract acceptance passed at desktop-1280x800 and tablet-834x1112\./);
  assert.match(showText(proofCommit, packageRel + "/smoke/smoke-all-screens.log"), /90 screens visited; 0 problem\(s\)\./);
});

check("row-and-register-counts", () => {
  const row = checklist.match(/^- \[( |x)\] \*\*Z-13\b[^\n]*$/m);
  assert.ok(row, "missing Z-13");
  assert.equal(row[1], "x");
  assert.match(row[0], /State: verified/);
  assert.match(row[0], /Jev review pending/);
  assert.match(row[0], /Click path: Settings, About this build/);
  assert.match(row[0], /proof\/growth\/2026-10-22-z13-capability-contract\/steps\/Z-13\.md/);
  const count = (state) => checklistRows.filter((entry) => entry.state === state).length;
  assert.equal(checklistRows.length, 375);
  assert.equal(count("verified"), 55); assert.equal(count("partial"), 80);
  assert.equal(validation.verifiedRequirements, 55);
  assert.match(crosswalk, /assert\.equal\(verified\.length, 55\)/);
  assert.match(crosswalk, /"Z-13"/);
  assert.equal(registerRows.get("Z-13").state, "verified");
  assert.equal(registerRows.get("Z-13").checked, true);
  assert.ok(registerRows.get("Z-13").evidence.includes(stepsPath));
});

check("register-traceability", () => {
  assert.deepEqual(unresolvedPaths(repoRoot, registerRows), []);
  assert.deepEqual(rowsWithoutEvidence(registerRows), []);
  const tracked = new Set(gitText(["ls-files"]).split("\n").filter(Boolean));
  assert.equal(assertTraceable(repoRoot, registerRows, { isTracked: (path) => tracked.has(path) }).rows, 375);
});

check("coverage-log-record-and-walkthrough", () => {
  const coverage = showText(proofCommit, packageRel + "/tests/coverage-tests.log");
  assert.match(coverage, /^# pass 39$/m); assert.match(coverage, /^# fail 0$/m);
  assert.match(proofRecord, /^# Z-13 - release notes and capability contract$/m);
  assert.match(proofRecord, /Where to see it \(click path\)/);
  assert.match(proofRecord, /Jev review pending/);
  assert.match(showText(proofCommit, "walkthrough.md"), /Z-13 release notes and capability contract proven/);
  assert.match(currentSteps, new RegExp(proofCommit));
  assert.match(currentWalkthrough, new RegExp("Proof commit: `" + proofCommit + "`"));
  assert.equal(asciiOnly(currentSteps), true, "the record contains non-ASCII");
});

check("addendum-scope", () => {
  const scoped = gitText(["diff", "--name-only", proofCommit, "--", packageRel]).split("\n").filter(Boolean);
  const untracked = gitText(["ls-files", "--others", "--exclude-standard", "--", packageRel]).split("\n").filter(Boolean);
  const addendumPaths = [...new Set([...scoped, ...untracked])].sort();
  const allowed = [stepsPath, packageRel + "/verification.log", packageRel + "/verify.mjs"];
  for (const path of addendumPaths) assert.ok(allowed.includes(path), "unexpected addendum path " + path);
  assert.equal(existsSync(resolve(packageDir, "verify.mjs")), true);
});

console.log(JSON.stringify({ result: failures ? "FAIL" : "PASS", checks: checks.length, failures, source: { codeCommit, proofCommit, proofSubject: subject(proofCommit) }, register: { verified: 55, partial: 80 }, checksList: checks }, null, 2));
process.exitCode = failures ? 1 : 0;
