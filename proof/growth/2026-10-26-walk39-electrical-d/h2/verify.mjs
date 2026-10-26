import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const h0 = "62c00a39ee0ae22065bee85de892f5b6dbb6ad44";
const h0b = "c36d4346e611c2c43c0288958b563baf51503388";
const h1 = "1e37159947e0059cb0e246246f4c3d3713d941a0";
const integration = "5d9bf00b13c0a2d74f8d61a75d539ab7809bdb76";
const merged = "a036106706e29c8103ab2e476344b480c15d18c4";
const baseline = "719fb88806a06ddebdf84a63994890712472512e";
const dir = dirname(fileURLToPath(import.meta.url));
const campaign = resolve(dir, "..");
const root = resolve(campaign, "../../..");
const git = (args) => execFileSync("git", args, { cwd: root, encoding: "utf8", timeout: 30000 }).trim();
const read = (path) => readFileSync(path, "utf8").replace(String.fromCharCode(65279), "");
const readJson = (path) => JSON.parse(read(path));
const checkLines = [];
const checks = [];
const check = (label, fn) => {
  fn();
  checks.push(label);
  checkLines.push("PASS " + label);
};
const isAncestor = (ancestor, descendant) => {
  execFileSync("git", ["merge-base", "--is-ancestor", ancestor, descendant], { cwd: root, stdio: "ignore" });
};
const noTreeDiff = (left, right, path) => {
  execFileSync("git", ["diff", "--quiet", left, right, "--", path], { cwd: root, stdio: "ignore" });
};
const summarize = (text, label) => {
  const matches = [...text.matchAll(new RegExp("^.*\\b" + label + " ([0-9]+)\\r?$", "gm"))];
  return matches.reduce((sum, match) => sum + Number(match[1]), 0);
};
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const expectedViewports = {
  "desktop-1280x800": { width: 1280, height: 800 },
  "tablet-834x1112": { width: 834, height: 1112 },
};
const red = readJson(join(campaign, "h1/red-harness.json"));
const green = readJson(join(campaign, "h1/green-harness.json"));

check("baseline, H0, H0b, H1, integration, and merge commits are exact and ordered", () => {
  for (const commit of [baseline, h0, h0b, h1, integration, merged]) {
    assert.equal(git(["rev-parse", commit + "^{commit}"]), commit);
  }
  const head = git(["rev-parse", "HEAD"]);
  assert.equal(git(["branch", "--show-current"]), "feature/electrical-walk39-d");
  assert.equal(git(["rev-parse", merged + "^1"]), h1);
  assert.equal(git(["rev-parse", merged + "^2"]), integration);
  for (const commit of [h0, h0b, h1, integration, merged]) isAncestor(commit, head);
});

check("the code tested at H1 is unchanged through integration and H2", () => {
  for (const path of [
    "src/studio/industries/electrical/ElectricalDraftPanel.tsx",
    "src/studio/industries/electrical/electricalCircuitEntry.ts",
    "src/studio/industries/electrical/electricalCircuitEntry.test.ts",
    "src/studio/industries/industryDrafts.css",
    "scripts/src-test-files.json",
  ]) {
    noTreeDiff(h0b, merged, path);
    noTreeDiff(merged, git(["rev-parse", "HEAD"]), path);
  }
});

check("expected-red baseline and green proof are pinned to the right code", () => {
  assert.equal(red.mode, "expect-red");
  assert.match(red.result, /^EXPECTED_RED:/);
  assert.equal(red.source.commit, baseline);
  assert.deepEqual(red.browserErrors, []);
  assert.equal(green.mode, "green");
  assert.equal(green.result, "PASS");
  assert.equal(green.source.commit, h0b);
  assert.equal(green.executionHost, "Daniels");
  assert.deepEqual(green.browserErrors, []);
  assert.equal(green.runs.length, 2);
  for (const run of green.runs) {
    const { name, ...size } = run.viewport;
    assert.deepEqual(size, expectedViewports[name]);
    assert.equal(run.checks.length, 12);
    assert.ok(run.checks.every((item) => item.pass));
    assert.ok(run.checks.some((item) => item.id === "connected-load-edit-updates-recalculated-total"));
    assert.ok(run.checks.some((item) => item.id === "new-entry-requires-user-entered-load-source-without-writing-on-refusal"));
    assert.ok(run.checks.some((item) => item.id === "repeated-paste-import-keeps-separate-source-batches-and-locks-ambiguous-row"));
    assert.ok(run.checks.some((item) => item.id === "all-entry-edits-and-old-details-survive-reload"));
    assert.ok(run.checks.find((item) => item.id === "no-page-width-horizontal-overflow").overflow === false);
  }
});

check("all ten red and green PNG captures match their saved hashes and target dimensions", () => {
  let count = 0;
  for (const [evidence, runRoot] of [[red, "h1/runs-red"], [green, "h1/runs"]]) {
    for (const run of evidence.runs) {
      for (const capture of run.screenshots) {
        const path = join(campaign, runRoot, capture.file);
        assert.ok(existsSync(path), path);
        const bytes = readFileSync(path);
        const size = expectedViewports[run.viewport.name];
        assert.equal(sha256(bytes), capture.sha256, capture.file);
        assert.equal(bytes.length, capture.bytes, capture.file);
        assert.equal(bytes.readUInt32BE(16), size.width, capture.file);
        assert.equal(bytes.readUInt32BE(20), size.height, capture.file);
        count++;
      }
    }
  }
  assert.equal(count, 10);
  for (const run of green.runs) {
    const right = run.screenshots.find((capture) => capture.file.endsWith("entry-table-right.png"));
    assert.ok(right.scroll.scrollLeft > 0);
  }
});

check("the focused circuit-entry suite passes and records the red source requirement", () => {
  const focused = read(join(campaign, "h0/green-entry-tests.log"));
  assert.match(focused, /INFO tests 8/);
  assert.match(focused, /INFO pass 8/);
  assert.match(focused, /INFO fail 0/);
  const redSource = read(join(campaign, "h0/red-source-validation-tests.log"));
  assert.match(redSource, /INFO pass 7/);
  assert.match(redSource, /INFO fail 1/);
  const redLong = read(join(campaign, "h0/red-long-id-ellipsis.log"));
  assert.match(redLong, /'clip' !== 'ellipsis'/);
});

const srcLog = read(join(dir, "gates/src-tests.log"));
const sourceCounts = Object.fromEntries(["tests", "pass", "fail", "cancelled", "skipped", "todo"].map((key) => [key, summarize(srcLog, key)]));
check("full source suite passes with one recorded skip", () => {
  assert.deepEqual(sourceCounts, { tests: 4298, pass: 4297, fail: 0, cancelled: 0, skipped: 1, todo: 0 });
});

const planningLog = read(join(dir, "gates/planning-tests.log"));
const planningCounts = Object.fromEntries(["tests", "pass", "fail", "cancelled", "skipped", "todo"].map((key) => [key, summarize(planningLog, key)]));
check("professional-coverage and coordination suites pass 34 of 34", () => {
  assert.deepEqual(planningCounts, { tests: 34, pass: 34, fail: 0, cancelled: 0, skipped: 0, todo: 0 });
});

check("typecheck exits zero and the web build has a verified 20 percent hard cap", () => {
  assert.match(read(join(dir, "gates/typecheck.log")), /exit code: 0/);
  const cap = readJson(join(dir, "gates/web-build-cap.json"));
  assert.equal(cap.sourceCommit, merged);
  assert.equal(cap.command, "node scripts/with-app-env.mjs vite build");
  assert.equal(cap.cpuRateControl, "Windows Job Object hard cap");
  assert.equal(cap.hardCapPercent, 20);
  assert.equal(cap.cpuRateHundredthsOfPercent, 2000);
  assert.equal(cap.controlFlags, 5);
  assert.equal(cap.capReadBackBeforeResume, true);
  assert.equal(cap.activeJobProcessesAfterExit, 0);
  assert.equal(cap.exitCode, 0);
  assert.match(read(join(dir, "gates/web-build.stdout.log")), /built|Generated|Nitro/i);
  assert.match(read(join(dir, "gates/web-build.stderr.log")), /INEFFECTIVE_DYNAMIC_IMPORT/);
});

check("proof expiry and generated coverage are clean on the merged tip", () => {
  const expiry = read(join(dir, "gates/proof-expiry.log"));
  assert.match(expiry, /15 verified rows: 15 current, 0 expired, 0 unpinned/);
  assert.match(expiry, /43 partial rows with a pinned proof: 43 fresh, 0 stale/);
  assert.match(read(join(dir, "gates/coverage-generate.log")), /"requirements":375/);
  const generatedDiff = execFileSync("git", ["diff", "--name-only", "--", "public/industry-coverage", "planning/professional-coverage/validation.json", "planning/professional-coverage/audit-crosswalk.test.mjs"], { cwd: root, encoding: "utf8" }).trim();
  assert.equal(generatedDiff, "");
});

check("no register row was ticked", () => {
  const checklist = git(["show", "HEAD:PROFESSIONAL-A-Z-CHECKLIST.md"]);
  const row = checklist.split(String.fromCharCode(10)).find((line) => line.startsWith("- [ ] **N-07"));
  assert.ok(row);
  assert.match(row, /State: partial/);
});

check("proof files and captured process notes are present and ASCII", () => {
  for (const path of [
    "h1/circuit-entry-proof.mjs",
    "h1/dev-server-process.json",
    "h1/green-harness.json",
    "h1/red-harness.json",
    "steps/D.md",
    "h2/gates/server-cleanup.log",
  ]) assert.ok(existsSync(join(campaign, path)), path);
  const cleanup = read(join(campaign, "h2/gates/server-cleanup.log"));
  assert.match(cleanup, /stopped and verified absent/i);
});

const summary = [
  "Walk 39 D H2 verification",
  "BASELINE " + baseline,
  "H0 " + h0,
  "H0B " + h0b,
  "H1 " + h1,
  "INTEGRATION " + integration,
  "MERGE " + merged,
  "SOURCE_TESTS 4297 passed, 0 failed, 1 skipped of 4298",
  "PLANNING_TESTS 34 passed, 0 failed",
  "TYPECHECK npm run typecheck exit 0",
  "WEB_BUILD exit 0 on DANIELS; 20 percent Windows Job Object hard cap verified before resume; 0 active job processes after exit",
  "PROOF_EXPIRY 15 verified current, 43 partial fresh, 0 expired, 0 stale, 0 unpinned",
  "REGISTER_STATE N-07 remains partial and unchecked; no row was ticked",
  "BROWSER 12 checks each at desktop and tablet, 10 inspected red/green PNGs, 0 browser errors, no document overflow",
  ...checkLines,
  "PASS " + checks.length + "/" + checks.length + " checks, 0 failures",
  "",
].join(String.fromCharCode(10));
writeFileSync(join(dir, "verification.log"), summary, "ascii");
process.stdout.write(summary);
