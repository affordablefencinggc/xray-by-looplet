import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, existsSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { execFileSync } from "node:child_process";

const root = process.cwd();
const base = "cc3e40ed7a9fc4be721f6495d37b63e5faa476b5";
const h0 = "71bda4aa266e38a0a691aced7b44542b66ecdde4";
const mergeCommit = "4997be5b175566d11aeec3b68d54625bf8e01a18";
const h1 = "5d859aa815996f12675f287e0cf3412d8c11c55e";
const branch = "feature/electrical-n13-instrumentation-loop";
const proofDir = "proof/growth/2026-10-30-electrical-n13-reproof";
const gateDir = join(proofDir, "h2/gates");
const rel = (p) => join(proofDir, p);
const read = (p) => readFileSync(resolve(root, p), "utf8").replace(/^\uFEFF/, "");
const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
const check = (name, detail) => console.log(`PASS ${name}: ${detail}`);

assert.equal(git("branch", "--show-current"), branch);
assert.equal(git("rev-parse", base), base);
assert.equal(git("rev-parse", h0), h0);
assert.equal(git("rev-parse", h1), h1);
assert.ok(git("show", "-s", "--format=%P", mergeCommit).split(" ").includes(base), "Proof merge commit must include the pinned integration as a parent");
assert.equal(git("show", "-s", "--format=%P", h1), mergeCommit, "Final H1 reproof commit must follow the latest-integration merge");
assert.equal(git("merge-base", "--is-ancestor", h1, "HEAD"), "", "H1 proof commit must be an ancestor of the final proof tip");
check("branch and commits", `${branch}; integration ${base}; H0 ${h0}; H1 ${h1}`);

const changed = git("diff", "--name-only", `${base}...HEAD`).split(/\r?\n/).filter(Boolean);
assert.ok(changed.length > 0);
assert.ok(changed.every((p) => p.startsWith(`${proofDir}/`)), `unexpected changed path outside proof package: ${changed.filter((p) => !p.startsWith(`${proofDir}/`)).join(", ")}`);
const row = read("PROFESSIONAL-A-Z-CHECKLIST.md").split(/\r?\n/).find((line) => /^- \[ \] \*\*N-13\b/.test(line));
assert.ok(row && /State: partial/.test(row), "N-13 must remain partial and unchecked");
check("register boundary", `N-13 remains partial/unchecked; ${changed.length} changed paths are confined to the proof package`);

function parseSummaries(text, name) {
  return [...text.matchAll(new RegExp(`^\\u2139 ${name}\\s+(\\d+)\\s*$`, "gm"))].map((m) => Number(m[1]));
}
const sourceLog = read(rel("h2/gates/source-tests.log"));
const totals = Object.fromEntries(["tests", "pass", "fail", "skipped"].map((name) => [name, parseSummaries(sourceLog, name).reduce((a, b) => a + b, 0)]));
assert.deepEqual(totals, { tests: 5514, pass: 5513, fail: 0, skipped: 1 });
assert.equal(parseSummaries(sourceLog, "tests").length, 14);
check("source suite", `${totals.tests} tests; ${totals.pass} passed; ${totals.skipped} skipped; ${totals.fail} failed`);

const tscLog = read(rel("h2/gates/tsc-noEmit.log"));
assert.match(tscLog, /command: npx tsc --noEmit\s+exit_code: 0\s*$/);
check("TypeScript", "exact npx tsc --noEmit exited 0");

const build = JSON.parse(read(rel("h2/gates/npm-build-cap.json")));
assert.equal(build.command, "npm run build");
assert.equal(build.sourceCommit, mergeCommit);
assert.equal(build.hardCapPercent, 20);
assert.equal(build.cpuRateHundredthsOfPercent, 2000);
assert.equal(build.capReadBackBeforeResume, true);
assert.equal(build.activeJobProcessesAfterExit, 0);
assert.equal(build.exitCode, 0);
assert.match(read(rel("h2/gates/npm-build.stdout.log")), /built in/);
assert.match(read(rel("h2/gates/npm-build.stdout.log")), /DATABASE_URL not set.*skipping/);
check("full build", `exit 0 under verified ${build.hardCapPercent}% Job Object cap; migration skipped because DATABASE_URL was unset; no child processes remain`);

const planning = read(rel("h2/gates/planning-and-governance-tests.log"));
assert.match(planning, /# tests 34\r?\n# suites 0\r?\n# pass 34\r?\n# fail 0/);
assert.match(planning, /exit_code: 0/);
check("planning/governance", "34/34 passed");

const expiry = read(rel("h2/gates/proof-expiry.log"));
assert.match(expiry, /18 verified rows: 18 current, 0 expired, 0 unpinned/);
assert.match(expiry, /40 partial rows with a pinned proof: 2 fresh, 38 stale/);
const registerExpiry = read(rel("h2/gates/proof-expiry-register.log"));
assert.match(registerExpiry, /50 ticked rows outside the pricing-rows package: 50 current, 0 expired/);
assert.match(registerExpiry, /exit_code: 0/);
check("proof expiry", "18 verified current/0 expired; 50 ticked rows outside pricing-rows package current/0 expired");

function verifyBrowser(file, expected) {
  const resultPath = rel(`h1/browser/${file}`);
  const result = JSON.parse(read(resultPath));
  assert.equal(result.source.branch, branch);
  assert.equal(result.source.headCommit, base);
  assert.equal(result.source.h0Commit, h0);
  assert.equal(result.source.sourceFilesMatchPinnedBlobs, true);
  assert.equal(result.browserErrors.length, 0);
  assert.equal(result.runs.length, 2);
  let captures = 0;
  for (const run of result.runs) {
    const label = run.name;
    const wanted = expected[label];
    assert.ok(wanted, `${file}: unexpected viewport ${label}`);
    assert.deepEqual(run.viewport, wanted.viewport);
    assert.equal(run.checks.length, wanted.checks);
    assert.ok(run.checks.every((item) => item.pass === true), `${file}/${label} includes a failed check`);
    const shots = result.screenshots.filter((s) => s.run === label);
    assert.equal(shots.length, wanted.captures);
    for (const shot of shots) {
      const capture = resolve(root, proofDir, shot.file);
      assert.ok(existsSync(capture), `missing capture ${shot.file}`);
      const bytes = readFileSync(capture);
      assert.equal(bytes.length, shot.bytes, `byte count changed: ${shot.file}`);
      assert.equal(createHash("sha256").update(bytes).digest("hex"), shot.sha256, `hash changed: ${shot.file}`);
      assert.equal(bytes.subarray(0, 8).toString("hex"), "89504e470d0a1a0a", `not PNG: ${shot.file}`);
      assert.equal(bytes.readUInt32BE(16), shot.viewport.width, `PNG width changed: ${shot.file}`);
      assert.equal(bytes.readUInt32BE(20), shot.viewport.height, `PNG height changed: ${shot.file}`);
      captures += 1;
    }
  }
  assert.equal(Object.keys(expected).length, 2);
  assert.equal(result.screenshots.length, captures);
  return { result, captures };
}
const red = verifyBrowser("N-13-red-r5.json", {
  "desktop-1280x800": { viewport: { width: 1280, height: 800 }, checks: 4, captures: 3 },
  "tablet-834x1112": { viewport: { width: 834, height: 1112 }, checks: 1, captures: 1 },
});
assert.match(red.result.result, /^EXPECTED RED:/);
assert.equal(red.result.source.reviewCommit, "5a929941281d5a9770e71aaad9fa58a7abe50d8b");
const green = verifyBrowser("N-13-green-r5.json", {
  "desktop-1280x800": { viewport: { width: 1280, height: 800 }, checks: 10, captures: 9 },
  "tablet-834x1112": { viewport: { width: 834, height: 1112 }, checks: 7, captures: 7 },
});
assert.equal(green.result.result, "PASS");
assert.equal(red.captures + green.captures, 20);
check("browser proof", `expected red 5/5 checks with ${red.captures} captures; green 17/17 checks with ${green.captures} captures; 20 PNG hashes and dimensions verified`);

const step = read(rel("h1/steps/N-13.md"));
const screenshotLinks = [...step.matchAll(/\]\(([^)]+\.png)\)/g)].map((m) => resolve(root, dirname(rel("h1/steps/N-13.md")), m[1]));
assert.equal(screenshotLinks.length, 20);
assert.ok(screenshotLinks.every(existsSync), "one or more linked screenshots are missing");
const focused = read(rel("h0/focused-tests-current-integration.log"));
assert.match(focused, /tests 13[\s\S]*pass 13[\s\S]*fail 0/);
check("step record", "all 20 final captures linked; focused N-13 tests passed 13/13");
for (const document of [rel("h1/README.md"), rel("h1/steps/N-13.md")]) {
  const markdown = read(document);
  const links = [...markdown.matchAll(/\]\(([^)]+)\)/g)].map((m) => m[1]).filter((href) => !/^https?:/.test(href));
  const missing = links.filter((href) => !existsSync(resolve(root, dirname(document), href.split("#")[0])));
  assert.deepEqual(missing, [], `${document} has missing relative links: ${missing.join(", ")}`);
}
check("proof links", "all relative links in the H1 README and N-13 step resolve");

console.log(`N-13 H2 verification passed at ${git("rev-parse", "HEAD")}. The N-13 delta after integration ${base} changes no application source, test manifest, register, or public coverage.`);










