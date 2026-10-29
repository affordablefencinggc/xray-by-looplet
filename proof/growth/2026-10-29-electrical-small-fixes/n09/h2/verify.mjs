import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, stat, writeFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";

const root = process.cwd();
const packageRoot = "proof/growth/2026-10-29-electrical-small-fixes/n09";
const baseCommit = "d25b883aed1adfc9b6616b15e4935c706133564a";
const h0 = "2b607330115acd1e3a55de8b42490a3191bc5ad0";
const h0Browser = "c4112d8e52373cd4746c07b4ffaf2d4f62829486";
const h1 = "8c390d94c7c9bcdbd2c9068689f4e78b3663223d";
const h1Proof = "bc182392872c1c4d64fc70458f5747727a9076b6";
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

assert.equal(git("rev-parse", "HEAD"), h1Proof, "H1 proof commit must be checked out before H2");
for (const commit of [h0, h0Browser, h1, h1Proof]) git("cat-file", "-e", `${commit}^{commit}`);
checks.push("H0 test, H0 browser, H1 code and H1 proof commits exist; HEAD is H1 proof");

const redTests = await readFile(resolve(root, `${packageRoot}/h0/expected-red/focused-tests.log`), "utf8");
check("H0 focused tests fail only on the new terminal issue and its wording", () => {
  assert.match(redTests, /focused controls I\/O test command exit=1/);
  assert.equal(total(redTests, "fail"), 2);
  assert.equal(total(redTests, "pass"), 24);
  assert.match(redTests, /a device terminal cannot be reused across tags or channels/);
  assert.match(redTests, /a reused controls terminal identifies its device, terminal, mappings, sources and next step/);
  assert.match(redTests, /the same terminal identifier on a different device is not a reuse/);
});

const red = await json(`${packageRoot}/h0/expected-red/browser-red/results.json`);
check("H0 browser proof shows the expected baseline gap at both sizes", () => {
  assert.equal(red.verdict, "EXPECTED_RED");
  assert.equal(red.sourceCommit, h0);
  assert.deepEqual(red.browserErrors, []);
  assert.equal(red.expectedFailures.length, 4);
  assert.deepEqual(red.viewports.map(({ name, width, height }) => [name, width, height]), [
    ["desktop-1280x800", 1280, 800],
    ["tablet-834x1112", 834, 1112],
  ]);
  for (const viewport of red.viewports) {
    assert.equal(viewport.result.resultRows.length, 2);
    assert.equal(viewport.result.statusDraftUnverified, true);
    assert.equal(viewport.browserErrorCount, 0);
    assert.equal(viewport.checks.filter((item) => !item.pass).length, 2);
  }
  assert.equal(red.viewports[0].multiViewAudit.readOnlyGuardVisible, true);
});

const green = await json(`${packageRoot}/h1/green/browser-verified/results.json`);
check("H1 browser proof is green on the committed implementation at both sizes", () => {
  assert.equal(green.verdict, "PASS");
  assert.equal(green.sourceCommit, h1);
  assert.deepEqual(green.expectedFailures, []);
  assert.deepEqual(green.browserErrors, []);
  assert.deepEqual(green.viewports.map(({ name, width, height }) => [name, width, height]), [
    ["desktop-1280x800", 1280, 800],
    ["tablet-834x1112", 834, 1112],
  ]);
  assert.equal(green.viewports.flatMap((viewport) => viewport.checks).every((item) => item.pass), true);
  assert.equal(green.viewports.reduce((sum, viewport) => sum + viewport.screenshots.length, 0), 5);
  assert.equal(green.viewports[0].multiViewAudit.readOnlyGuardVisible, true);
  for (const viewport of green.viewports) {
    assert.equal(viewport.result.statusDraftUnverified, true);
    assert.equal(viewport.result.resultRows.length, 2);
    assert.match(viewport.result.issueText.join(" "), /PLC-SYN-1 terminal TB-SYN-1 is mapped more than once/);
    assert.match(viewport.result.issueText.join(" "), /AI-101, AI-102 on channels AI-SYN-01, AI-SYN-02/);
    assert.match(viewport.result.issueText.join(" "), /row 2; Synthetic N-09 QA table, revision A, row 3/);
    assert.match(viewport.result.issueText.join(" "), /Check the supplied mapping\./);
    assert.match(viewport.inputLayout.note, /duplicate device\/terminal assignments/);
    assert.ok(viewport.inputLayout.documentWidth <= viewport.width);
    assert.ok(viewport.resultLayout.documentWidth <= viewport.width);
  }
});

await verifyCaptures(red, `${packageRoot}/h0/expected-red/browser-red`);
await verifyCaptures(green, `${packageRoot}/h1/green/browser-verified`);
checks.push("all 10 committed H0/H1 browser captures match their recorded bytes and SHA-256");

const focused = await readFile(resolve(root, `${packageRoot}/h1/n09-focused-tests-verified.log`), "utf8");
check("focused H1 controls tests pass", () => {
  assert.equal(total(focused, "tests"), 26);
  assert.equal(total(focused, "pass"), 26);
  assert.equal(total(focused, "fail"), 0);
  assert.match(focused, /focused controls I\/O test command exit=0/);
});

const full = await readFile(resolve(root, `${packageRoot}/h1/n09-src-tests-verified.log`), "utf8");
check("the complete source suite passes in 14 batches", () => {
  assert.equal((full.match(/^Source test batch /gm) ?? []).length, 14);
  assert.equal(total(full, "tests"), 5278);
  assert.equal(total(full, "pass"), 5277);
  assert.equal(total(full, "fail"), 0);
  assert.equal(total(full, "skipped"), 1);
  assert.match(full, /node scripts\/run-src-tests\.mjs exit=0/);
});

const typecheck = await readFile(resolve(root, `${packageRoot}/h1/n09-typecheck-verified.log`), "utf8");
check("real TypeScript check passes", () => {
  assert.match(typecheck, /^npx tsc --noEmit exit=0\s*$/);
});

const expiry = await readFile(resolve(root, `${packageRoot}/h1/proof-expiry-register-verified.log`), "utf8");
check("register proof-expiry reports no newly expired ticked row", () => {
  assert.match(expiry, /15 verified rows: 15 current, 0 expired, 0 unpinned/);
  assert.match(expiry, /45 ticked rows outside the pricing-rows package: 45 current, 0 expired/);
  assert.match(expiry, /node scripts\/proof-expiry\.mjs --register exit=0/);
});

const step = await readFile(resolve(root, `${packageRoot}/h1/steps/N-09.md`), "utf8");
check("N-09 step records scope, manual identifier check, evidence and review status", () => {
  assert.match(step, /Manual identity check/);
  assert.match(step, /N-09 stays partial with Jev review pending/);
  assert.match(step, /No production, native, hardware, PLC, standards or qualified-review claim/);
});

git("diff", "--quiet", baseCommit, "HEAD", "--", "PROFESSIONAL-A-Z-CHECKLIST.md");
checks.push("register has no N-03/N-09 branch edit");

const output = [
  "N-09 H2 evidence verification: PASS",
  `H0 tests: ${h0} (24 passed, 2 expected failures)`,
  `H0 browser: ${h0Browser} (expected red at both sizes; 4 missing-finding/note checks; 0 browser errors)`,
  `H1 code: ${h1} (26 focused tests pass; full suite 5277 passed, 1 skipped, 0 failed; tsc exit 0)`,
  `H1 proof: ${h1Proof}`,
  "H1 browser: green at 1280x800 and 834x1112; 5 captures inspected; 0 browser errors.",
  ...checks.map((item) => `PASS ${item}`),
  "Expiry: 45 ticked rows current, 0 expired; no register row was edited.",
].join("\n") + "\n";

await writeFile(resolve(root, `${packageRoot}/h2/verification.log`), output);
process.stdout.write(output);
