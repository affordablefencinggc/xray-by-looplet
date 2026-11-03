import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const proof = dirname(here);
const repo = resolve(here, "../../../..");
const git = (...args) => execFileSync("git", args, { cwd: repo, encoding: "utf8" }).trim();
const read = (path) => readFileSync(join(proof, path), "utf8");
const json = (path) => JSON.parse(read(path));
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const counts = (text, label) => {
  const values = [...text.matchAll(new RegExp(`ℹ ${label} (\\d+)`, "gu"))].map((match) => Number(match[1]));
  return values.reduce((sum, value) => sum + value, 0);
};

const commits = {
  integration: "07a71cc8db27767c271dc31b47a77cfc414f8853",
  n04: "417a5dc215fa0bc31bbb32a88f27c89a9cadd5c0",
  smallFixes: "7b6a107202ebedd2f3a2a0c2e6a23cbc6a66a99a",
  h0Engine: "74b3e8488431507e9633808556225f13fd64155e",
  h0Form: "c81c9a84b3891defa976cb535394a8eb88288e02",
  h1Code: "8adbbf907176fd3043b9d3c5a2b8d96afa32f10a",
  harness: "865d52610b3db9aea304d705336351254dfdd94e",
};

for (const [label, commit] of Object.entries(commits)) {
  assert.equal(git("cat-file", "-t", commit), "commit", `${label} commit exists`);
  assert.equal(execFileSync("git", ["merge-base", "--is-ancestor", commit, "HEAD"], { cwd: repo }).length, 0);
}

const red = json("h0/browser-expected-red-pinned/results.json");
const green = json("h1/browser-green-pinned/results.json");
assert.equal(red.verdict, "EXPECTED_RED");
assert.equal(red.productCodeCommit, commits.h0Form);
assert.equal(green.verdict, "PASS");
assert.equal(green.productCodeCommit, commits.h1Code);
assert.equal(green.sourceCommit, commits.harness);
assert.equal(green.harnessSha256, sha256(readFileSync(join(proof, "browser/n02-zero-diversity.mjs"))));
assert.equal(green.implementationPatchSha256, sha256(readFileSync(join(proof, "h1/implementation.patch"))));
assert.equal(green.trackedTreeClean, true);
assert.deepEqual(red.browserErrors, []);
assert.deepEqual(red.httpErrors, []);
assert.deepEqual(green.browserErrors, []);
assert.deepEqual(green.httpErrors, []);
assert.equal(red.viewports.length, 2);
assert.equal(green.viewports.length, 2);
assert.equal(red.viewports.reduce((sum, view) => sum + view.checks.filter((check) => check.pass).length, 0), 2);
assert.equal(green.viewports.reduce((sum, view) => sum + view.checks.filter((check) => check.pass).length, 0), 6);
assert.match(red.viewports[0].checks[0].error, /enter a value greater than zero/);
assert.match(red.viewports[1].checks[0].error, /enter a value greater than zero/);
assert.match(green.viewports[0].checks[0].displayed, /Connected load 2 kW/);
assert.match(green.viewports[0].checks[0].displayed, /Demand 0 kW/);
assert.match(green.viewports[0].checks[1].displayed, /Demand Unknown/);
assert.match(green.viewports[0].checks[2].displayed, /Demand 0 kW/);
assert.equal(green.inputs.handCheck, "2 kW x 0 (explicit sourced factor) = 0 kW demand; with no factor supplied, demand is Unknown.");
assert.equal(green.viewports[0].checks[0].layout.clientWidth, green.viewports[0].checks[0].layout.scrollWidth);
assert.equal(green.viewports[1].checks[0].layout.clientWidth, green.viewports[1].checks[0].layout.scrollWidth);
assert.equal(green.viewports[0].checks[0].layout.documentWidth, 1280);
assert.equal(green.viewports[1].checks[0].layout.documentWidth, 834);
assert.equal(red.viewports[0].multiViewAudit.readOnlyGuardVisible, true);
assert.equal(green.viewports[0].multiViewAudit.readOnlyGuardVisible, true);

let captureCount = 0;
for (const [runDir, result] of [["h0/browser-expected-red-pinned", red], ["h1/browser-green-pinned", green]]) {
  for (const viewport of result.viewports) {
    for (const capture of viewport.screenshots) {
      const bytes = readFileSync(join(proof, runDir, capture.path));
      assert.equal(sha256(bytes), capture.sha256, `${runDir}/${capture.path} sha256`);
      assert.equal(bytes.readUInt32BE(16), capture.width, `${runDir}/${capture.path} width`);
      assert.equal(bytes.readUInt32BE(20), capture.height, `${runDir}/${capture.path} height`);
      captureCount += 1;
    }
  }
}
assert.equal(captureCount, 10);

const h0Engine = read("h0/focused-tests-red.log");
assert.match(h0Engine, /ℹ tests 17/);
assert.match(h0Engine, /ℹ pass 15/);
assert.match(h0Engine, /ℹ fail 2/);
const h0Form = read("h0/form-tests-red.log");
assert.match(h0Form, /ℹ tests 85/);
assert.match(h0Form, /ℹ pass 81/);
assert.match(h0Form, /ℹ fail 4/);
const h1Focus = read("h1/focused-tests-green.log");
assert.match(h1Focus, /ℹ tests 85/);
assert.match(h1Focus, /ℹ pass 85/);
assert.match(h1Focus, /ℹ fail 0/);

const sourceTests = read("h2/run-src-tests.log");
const totals = Object.fromEntries(["tests", "pass", "fail", "skipped"].map((label) => [label, counts(sourceTests, label)]));
assert.deepEqual(totals, { tests: 5341, pass: 5340, fail: 0, skipped: 1 });
assert.match(read("h2/tsc-noEmit.log"), /exit=0/);
assert.match(read("h2/planning-tests.log"), /# tests 34[\s\S]*# pass 34[\s\S]*# fail 0/);
const expiry = read("h2/proof-expiry-register.log");
assert.match(expiry, /45 ticked rows outside the pricing-rows package: 45 current, 0 expired/);
assert.match(expiry, /15 verified rows: 15 current, 0 expired, 0 unpinned/);
assert.match(read("h2/process-cleanup.log"), /PIDs 13864, 61584 and 53940 exited/);
assert.match(read("h2/process-cleanup.log"), /no listening process/);

const changedShared = git("diff", "--name-only", commits.integration, "HEAD", "--", "PROFESSIONAL-A-Z-CHECKLIST.md", "scripts/src-test-files.json", "package.json", "package-lock.json");
assert.equal(changedShared, "", "register, manifest, or package lists changed in this delivery");

process.stdout.write(JSON.stringify({
  verdict: "PASS",
  branch: git("branch", "--show-current"),
  h0: { engine: commits.h0Engine, form: commits.h0Form },
  h1: { code: commits.h1Code, harness: commits.harness },
  expectedRedChecks: 2,
  greenChecks: 6,
  inspectedCaptureHashesVerified: captureCount,
  sourceTests: totals,
  typecheckExit: 0,
  planningTests: "34/34",
  registerExpiry: "45/45 ticked current; 0 expired; 15/15 verified current",
  registerUnmodified: true,
  browserErrors: 0,
  httpErrors: 0,
}, null, 2) + "\n");
