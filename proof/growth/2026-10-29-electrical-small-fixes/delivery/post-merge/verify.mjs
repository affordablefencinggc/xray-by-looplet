import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, stat, writeFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";

const root = process.cwd();
const packageRoot = "proof/growth/2026-10-29-electrical-small-fixes";
const evidenceCommit = "6bcc539b9";
const reviewCommit = "37c29806a94307583a67ad0abbbbd2b51f5c816e";
const mergeCommit = "96104fb3fff60265a4c282c17e04522c325eeb8a";
const latestIntegration = "07a71cc8db27767c271dc31b47a77cfc414f8853";
const priorIntegration = "0c23bdb0b7f8962d771695398c132d70ecaa7b76";
const n04Tip = "417a5dc215fa0bc31bbb32a88f27c89a9cadd5c0";
const n03H0 = "71356ea908f8f73b247e0154fd352f96cc5ba91d";
const n03H1 = "ea7c7f59b10103641f30d397f94ac9a42b39d365";
const n03H2 = "6dac665c4cc2e0a390c43d896ffe44eb0d10d3bd";
const n09H0 = "2b607330115acd1e3a55de8b42490a3191bc5ad0";
const n09H0Browser = "c4112d8e52373cd4746c07b4ffaf2d4f62829486";
const n09H1 = "8c390d94c7c9bcdbd2c9068689f4e78b3663223d";
const n09H1Proof = "bc182392872c1c4d64fc70458f5747727a9076b6";
const n09H2 = "4a7277402e9a5c61ec5a410207b405c94a2dec0d";
const checks = [];

function check(name, fn) {
  fn();
  checks.push(name);
}

function git(...args) {
  const result = spawnSync("git", args, { cwd: root, encoding: "utf8" });
  assert.equal(result.status, 0, `git ${args.join(" ")} failed: ${result.stderr}`);
  return result.stdout.trim();
}

async function json(relative) {
  return JSON.parse(await readFile(resolve(root, relative), "utf8"));
}

function total(log, label) {
  const pattern = new RegExp(`^(?:ℹ|\\[INFO\\]) ${label} (\\d+)$`, "gm");
  return [...log.matchAll(pattern)].reduce((sum, match) => sum + Number(match[1]), 0);
}

async function verifyCaptures(result, base) {
  for (const viewport of result.viewports) {
    for (const capture of viewport.screenshots) {
      const path = resolve(root, base, capture.path);
      const bytes = await readFile(path);
      assert.equal(bytes.byteLength, capture.bytes, `${capture.path}: byte count changed`);
      assert.equal(createHash("sha256").update(bytes).digest("hex"), capture.sha256, `${capture.path}: hash changed`);
      assert.ok((await stat(path)).size > 0, `${capture.path}: empty screenshot`);
    }
  }
}

git("merge-base", "--is-ancestor", evidenceCommit, "HEAD");
git("merge-base", "--is-ancestor", reviewCommit, "HEAD");
assert.equal(git("branch", "--show-current"), "feature/electrical-n03-n09-small-fixes");
for (const commit of [latestIntegration, priorIntegration, n04Tip, n03H0, n03H1, n03H2, n09H0, n09H0Browser, n09H1, n09H1Proof, n09H2]) {
  git("cat-file", "-e", `${commit}^{commit}`);
}
git("merge-base", "--is-ancestor", n04Tip, "HEAD");
git("merge-base", "--is-ancestor", latestIntegration, "HEAD");
git("diff", "--quiet", priorIntegration, latestIntegration, "--", "src/studio/industries/electrical");
git("diff", "--quiet", latestIntegration, "HEAD", "--", "PROFESSIONAL-A-Z-CHECKLIST.md");
checks.push("N-04 parent is preserved, integration 07a71 is merged, integration added no electrical source changes, and this branch did not edit the register");

const n03Red = await json(`${packageRoot}/n03/h0/expected-red/results.json`);
const n03Green = await json(`${packageRoot}/n03/h1/green/results.json`);
check("N-03 historical expected-red and green proofs remain correctly pinned", () => {
  assert.equal(n03Red.verdict, "EXPECTED_RED");
  assert.equal(n03Red.expectedFailures.length, 1);
  assert.equal(n03Red.expectedFailures[0].actual, 624);
  assert.deepEqual(n03Red.browserErrors, []);
  assert.equal(n03Green.verdict, "PASS");
  assert.equal(n03Green.sourceCommit, n03H0);
  assert.deepEqual(n03Green.browserErrors, []);
});

const n09RedTests = await readFile(resolve(root, `${packageRoot}/n09/h0/expected-red/focused-tests.log`), "utf8");
const n09Red = await json(`${packageRoot}/n09/h0/expected-red/browser-red/results.json`);
const n09Green = await json(`${packageRoot}/n09/h1/green/browser-verified/results.json`);
check("N-09 historical test-first red and browser red/green proofs remain correctly pinned", () => {
  assert.match(n09RedTests, /focused controls I\/O test command exit=1/);
  assert.equal(total(n09RedTests, "fail"), 2);
  assert.equal(total(n09RedTests, "pass"), 24);
  assert.equal(n09Red.verdict, "EXPECTED_RED");
  assert.equal(n09Red.sourceCommit, n09H0);
  assert.equal(n09Red.expectedFailures.length, 4);
  assert.deepEqual(n09Red.browserErrors, []);
  assert.equal(n09Green.verdict, "PASS");
  assert.equal(n09Green.sourceCommit, n09H1);
  assert.deepEqual(n09Green.browserErrors, []);
});

const n03PostMerge = await json(`${packageRoot}/delivery/post-merge/n03-green/results.json`);
check("N-03 green proof passes on the exact merged source at the requested sizes", () => {
  assert.equal(n03PostMerge.verdict, "PASS");
  assert.equal(n03PostMerge.sourceCommit, mergeCommit);
  assert.deepEqual(n03PostMerge.expectedFailures, []);
  assert.deepEqual(n03PostMerge.browserErrors, []);
  assert.deepEqual(n03PostMerge.viewports.map(({ name, width, height }) => [name, width, height]), [
    ["desktop-1280x800", 1280, 800],
    ["tablet-834x1112", 834, 1112],
  ]);
  assert.equal(n03PostMerge.viewports.flatMap((viewport) => viewport.checks).length, 11);
  assert.equal(n03PostMerge.viewports.flatMap((viewport) => viewport.checks).every((item) => item.pass), true);
  assert.equal(n03PostMerge.viewports.reduce((sum, viewport) => sum + viewport.screenshots.length, 0), 7);
  for (const viewport of n03PostMerge.viewports) {
    assert.equal(viewport.arithmetic.displayed.totalDrop, "1 V");
    assert.equal(viewport.arithmetic.displayed.totalPercent, "0.4348%");
    assert.equal(viewport.arithmetic.displayed.withinEnteredLimit, "Yes");
    assert.equal(viewport.arithmetic.handCheck, "10 mV/A/m * 10 A * 10 m / 1000 = 1 V; 1 / 230 * 100 = 0.4347826...%, rounded to 0.4348%.");
    assert.ok(viewport.documentWidth <= viewport.width || viewport.circuitLayout.documentWidth <= viewport.width);
  }
});

const n09PostMerge = await json(`${packageRoot}/delivery/post-merge/n09-green/results.json`);
check("N-09 green proof passes on the exact merged source at the requested sizes", () => {
  assert.equal(n09PostMerge.verdict, "PASS");
  assert.equal(n09PostMerge.sourceCommit, mergeCommit);
  assert.deepEqual(n09PostMerge.expectedFailures, []);
  assert.deepEqual(n09PostMerge.browserErrors, []);
  assert.deepEqual(n09PostMerge.viewports.map(({ name, width, height }) => [name, width, height]), [
    ["desktop-1280x800", 1280, 800],
    ["tablet-834x1112", 834, 1112],
  ]);
  assert.equal(n09PostMerge.viewports.flatMap((viewport) => viewport.checks).length, 12);
  assert.equal(n09PostMerge.viewports.flatMap((viewport) => viewport.checks).every((item) => item.pass), true);
  assert.equal(n09PostMerge.viewports.reduce((sum, viewport) => sum + viewport.screenshots.length, 0), 5);
  for (const viewport of n09PostMerge.viewports) {
    assert.equal(viewport.result.statusDraftUnverified, true);
    assert.equal(viewport.result.resultRows.length, 2);
    assert.match(viewport.result.issueText.join(" "), /PLC-SYN-1 terminal TB-SYN-1 is mapped more than once/);
    assert.match(viewport.result.issueText.join(" "), /AI-101, AI-102 on channels AI-SYN-01, AI-SYN-02/);
    assert.match(viewport.result.issueText.join(" "), /Check the supplied mapping\./);
    assert.match(viewport.inputLayout.note, /duplicate device\/terminal assignments/);
  }
  assert.equal(n09PostMerge.viewports[0].multiViewAudit.readOnlyGuardVisible, true);
});

await verifyCaptures(n03Red, `${packageRoot}/n03/h0/expected-red`);
await verifyCaptures(n03Green, `${packageRoot}/n03/h1/green`);
await verifyCaptures(n09Red, `${packageRoot}/n09/h0/expected-red/browser-red`);
await verifyCaptures(n09Green, `${packageRoot}/n09/h1/green/browser-verified`);
await verifyCaptures(n03PostMerge, `${packageRoot}/delivery/post-merge/n03-green`);
await verifyCaptures(n09PostMerge, `${packageRoot}/delivery/post-merge/n09-green`);
checks.push("all 36 committed H0/H1 and post-merge browser captures match their recorded sizes and SHA-256 hashes");

const testLog = await readFile(resolve(root, `${packageRoot}/delivery/post-merge/full-source-tests.log`), "utf8");
check("complete source test suite passes after the integration merge", () => {
  assert.equal((testLog.match(/^Source test batch /gm) ?? []).length, 14);
  assert.equal(total(testLog, "tests"), 5337);
  assert.equal(total(testLog, "pass"), 5336);
  assert.equal(total(testLog, "fail"), 0);
  assert.equal(total(testLog, "skipped"), 1);
  assert.match(testLog, /node scripts\/run-src-tests\.mjs exit=0/);
});

const typecheck = await readFile(resolve(root, `${packageRoot}/delivery/post-merge/typecheck.log`), "utf8");
check("real TypeScript check passes after the integration merge", () => {
  assert.match(typecheck, /^npx tsc --noEmit exit=0\s*$/);
});

const expiry = await readFile(resolve(root, `${packageRoot}/delivery/post-merge/proof-expiry-register.log`), "utf8");
check("proof expiry has no expired ticked row after the integration merge", () => {
  assert.match(expiry, /15 verified rows: 15 current, 0 expired, 0 unpinned/);
  assert.match(expiry, /45 ticked rows outside the pricing-rows package: 45 current, 0 expired/);
  assert.match(expiry, /node scripts\/proof-expiry\.mjs --register exit=0/);
});

const processLog = await readFile(resolve(root, `${packageRoot}/delivery/post-merge/process-cleanup.log`), "utf8");
check("the local browser-test server was stopped and the port was checked", () => {
  assert.match(processLog, /127\.0\.0\.1:8112, PID 42512/);
  assert.match(processLog, /returned no listener or process/);
});

const deliveryNote = await readFile(resolve(root, "codex-work/deliveries/feature-electrical-n03-n09-small-fixes.md"), "utf8");
check("delivery note states partial rows, review-pending status and scope limits", () => {
  assert.match(deliveryNote, /N-03 cable sizing and voltage drop[\s\S]*?partial[\s\S]*?partial/);
  assert.match(deliveryNote, /N-09 controls, PLC and I\/O schedules[\s\S]*?partial[\s\S]*?partial/);
  assert.match(deliveryNote, /both register entries still say Jev review pending/);
  assert.match(deliveryNote, /No real cable suitability, PLC project, installed wiring, hardware/);
});

const reviewReceipt = await json(`${packageRoot}/review/jev-small-fixes-r4-receipt.json`);
const reviewRequest = await json(`${packageRoot}/review/jev-small-fixes-r4-request.json`);
check("Jev content-review receipt r4 is recorded without changing the owner review status", () => {
  assert.equal(reviewReceipt.status, "response_received");
  assert.equal(reviewReceipt.approved, true);
  assert.equal(reviewReceipt.request_sha256, "924540dc75450c9825d166376524f2fd32d18f167f054868549120b92caa8957");
  assert.equal(reviewReceipt.response.model, "jev-1.14.0");
  const answers = Object.values(reviewReceipt.response.answers);
  assert.equal(answers.length, 5);
  assert.equal(answers.every(({ choice }) => choice === "approve"), true);
  assert.equal(Math.min(...answers.map(({ confidence }) => confidence)), 0.16);
  assert.equal(reviewRequest.state.reviewed_tip, "99b8c024da8ac6b3bbd1e0c7ddbf57e02d55b1b5");
  assert.match(reviewRequest.state.proposed_delivery_content, /both register entries still say Jev review pending/);
});

const output = [
  "Small-fixes merged-tip verification: PASS",
  `Source under test: ${mergeCommit}; latest integration: ${latestIntegration}; N-04 parent preserved: ${n04Tip}.`,
  "N-03: H0 expected red; historical H1 green; merged-tip H1 green at 1280x800 and 834x1112 (11 checks, 7 post-merge captures).",
  "N-09: H0 tests/browser expected red; historical H1 green; merged-tip H1 green at 1280x800 and 834x1112 (12 checks, 5 post-merge captures).",
  "Merged-tip gates: 5,336 passed, 1 skipped, 0 failed; npx tsc --noEmit exit 0; 45 ticked rows current, 0 expired.",
  "Jev model review receipt r4: approve, lowest confidence 0.16; the register remains Jev review pending.",
  ...checks.map((item) => `PASS ${item}`),
  "The delivery branch has no register edit relative to integration. N-03 and N-09 remain partial.",
].join("\n") + "\n";

await writeFile(resolve(root, `${packageRoot}/delivery/post-merge/verification.log`), output);
process.stdout.write(output);
