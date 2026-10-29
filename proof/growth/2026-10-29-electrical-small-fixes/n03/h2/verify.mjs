import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, stat, writeFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";

const root = process.cwd();
const packageRoot = "proof/growth/2026-10-29-electrical-small-fixes/n03";
const h0 = "71356ea908f8f73b247e0154fd352f96cc5ba91d";
const h1 = "ea7c7f59b10103641f30d397f94ac9a42b39d365";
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

assert.equal(git("rev-parse", "HEAD"), h1, "H1 must be the checked-out source commit before H2");
git("cat-file", "-e", `${h0}^{commit}`);
git("cat-file", "-e", `${h1}^{commit}`);
checks.push("H0 and H1 commits exist; HEAD is H1");

const red = await json(`${packageRoot}/h0/expected-red/results.json`);
check("H0 is an expected-red result on its recorded integration source", () => {
  assert.equal(red.verdict, "EXPECTED_RED");
  assert.equal(red.sourceCommit, "d25b883aed1adfc9b6616b15e4935c706133564a");
  assert.equal(red.expectedRed, true);
  assert.deepEqual(red.browserErrors, []);
  assert.equal(red.expectedFailures.length, 1);
  assert.deepEqual(red.expectedFailures[0], {
    name: "desktop-1280x800: desktop circuit table fit",
    actual: 624,
    expected: "0 px horizontal overflow",
  });
  const failures = red.viewports.flatMap((viewport) => viewport.checks.filter((item) => !item.pass));
  assert.deepEqual(failures.map((item) => item.name), ["desktop empty circuit table fits its region"]);
});

const green = await json(`${packageRoot}/h1/green/results.json`);
check("H1 is green on the H0 commit at both required viewport sizes", () => {
  assert.equal(green.verdict, "PASS");
  assert.equal(green.sourceCommit, h0);
  assert.equal(green.expectedRed, false);
  assert.deepEqual(green.expectedFailures, []);
  assert.deepEqual(green.browserErrors, []);
  assert.deepEqual(green.viewports.map(({ name, width, height }) => [name, width, height]), [
    ["desktop-1280x800", 1280, 800],
    ["tablet-834x1112", 834, 1112],
  ]);
  assert.equal(green.viewports.flatMap((viewport) => viewport.checks).every((item) => item.pass), true);
  assert.equal(green.viewports.reduce((sum, viewport) => sum + viewport.screenshots.length, 0), 7);
});

await verifyCaptures(red, `${packageRoot}/h0/expected-red`);
await verifyCaptures(green, `${packageRoot}/h1/green`);
checks.push("all 14 red/green capture files match their recorded bytes and SHA-256");

const testLog = await readFile(resolve(root, `${packageRoot}/h1/n03-src-tests.log`), "utf8");
check("source test suite log records the complete passing run", () => {
  const sumInfo = (label) => [...testLog.matchAll(new RegExp(`^\\[INFO\\] ${label} (\\d+)$`, "gm"))]
    .reduce((sum, match) => sum + Number(match[1]), 0);
  assert.equal((testLog.match(/^Source test batch /gm) ?? []).length, 14);
  assert.equal(sumInfo("pass"), 5274);
  assert.equal(sumInfo("fail"), 0);
  assert.equal(sumInfo("skipped"), 1);
  assert.match(testLog, /node scripts\/run-src-tests\.mjs exit=0/);
});

const typecheckLog = await readFile(resolve(root, `${packageRoot}/h1/n03-typecheck.log`), "utf8");
check("real TypeScript check log records exit 0", () => {
  assert.match(typecheckLog, /^npx tsc --noEmit exit=0\s*$/);
});

const expiryLog = await readFile(resolve(root, `${packageRoot}/h1/proof-expiry-register.log`), "utf8");
check("register proof-expiry log records exit 0 and no ticked expiry", () => {
  assert.match(expiryLog, /15 verified rows: 15 current, 0 expired, 0 unpinned/);
  assert.match(expiryLog, /45 ticked rows outside the pricing-rows package: 45 current, 0 expired/);
  assert.match(expiryLog, /node scripts\/proof-expiry\.mjs --register exit=0/);
});

const step = await readFile(resolve(root, `${packageRoot}/h1/steps/N-03.md`), "utf8");
check("N-03 note records scope, hand arithmetic, viewports, captures and remaining partial state", () => {
  assert.match(step, /No application source changed/);
  assert.match(step, /0\.4347826/);
  assert.match(step, /1280x800 and 834x1112/);
  assert.match(step, /register is unchanged and N-03 remains partial and unchecked/);
});

const registerDiff = git("diff", "--quiet", "d25b883aed1adfc9b6616b15e4935c706133564a", "HEAD", "--", "PROFESSIONAL-A-Z-CHECKLIST.md");
assert.equal(registerDiff, "");
checks.push("register has no N-03 branch change");

const output = [
  `N-03 H2 evidence verification: PASS`,
  `H0: ${h0} (expected red; one 624 px desktop overflow assertion)`,
  `H1: ${h1} (green; desktop 1280x800 and tablet 834x1112; 7 captures)`,
  ...checks.map((item) => `PASS ${item}`),
  `Known status: N-03 remains partial; no register row was edited.`,
].join("\n") + "\n";

await writeFile(resolve(root, `${packageRoot}/h2/verification.log`), output);
process.stdout.write(output);
