import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { digest, patchURL, projectedCensus, testFile, testURL } from "./register-census.mjs";

const root = fileURLToPath(new URL("../../../", import.meta.url));
const patch = fileURLToPath(patchURL);
const original = readFileSync(testURL);
const git = (cwd, ...args) => execFileSync("git", args, { cwd, encoding: "utf8" }).trim();
const pin = "6e4e4c396c69300ece47c2c5fd5a64da007d5663";
const originalBlob = git(root, "rev-parse", pin + ":" + testFile);
assert.equal(git(root, "hash-object", "--no-filters", testFile), originalBlob);
git(root, "apply", "--check", "--", patch);

const tempRoot = realpathSync(tmpdir());
const temp = mkdtempSync(path.join(tempRoot, "xray-p09-census-"));
const copy = path.join(temp, testFile);
let projected;
try {
  mkdirSync(path.dirname(copy), { recursive: true });
  writeFileSync(copy, original);
  // The tracked census is explicitly LF in the checkout. Preserve those bytes
  // when applying outside its .gitattributes tree on a Windows host.
  git(temp, "-c", "core.autocrlf=false", "-c", "core.eol=lf", "apply", "--no-index", "--", patch);
  projected = readFileSync(copy);
  assert.ok(projected.equals(projectedCensus(original)), "Git and the Node loader must produce identical bytes");
} finally {
  assert.equal(path.dirname(temp), tempRoot);
  assert.ok(path.basename(temp).startsWith("xray-p09-census-"));
  rmSync(temp, { recursive: true, force: true });
}

function census(args, expectedExit) {
  const run = spawnSync(process.execPath, [...args, "--test", "--test-concurrency=1", "--test-reporter=tap", testFile],
    { cwd: root, encoding: "utf8" });
  if (run.error) throw run.error;
  assert.equal(run.status, expectedExit, run.stdout + run.stderr);
  const counts = Object.fromEntries(["tests", "pass", "fail", "cancelled", "skipped"].map(key =>
    [key, Number(run.stdout.match(new RegExp("^# " + key + " (\\d+)$", "m"))[1])]));
  assert.deepEqual(counts, { tests: 10, pass: 10 - expectedExit, fail: expectedExit, cancelled: 0, skipped: 0 });
  if (expectedExit !== 0) {
    assert.match(run.stdout, /with the reason: lib\/pricingResearchBudget\.server\.ts, lib\/pricingResearchUsage\.server\.ts/);
  }
  return { exit: run.status, ...counts };
}
const stock = census([], 1);
const loaderURL = new URL("./register-census.mjs", import.meta.url);
const withPatch = census(["--import", loaderURL.href], 0);
assert.ok(readFileSync(testURL).equals(original), "The physical census must survive both runs unchanged");
console.log(JSON.stringify({ product: pin, testFile, originalBlob, gitApplyCheck: true, gitAndLoaderBytesEqual: true,
  originalSHA256: digest(original), projectedSHA256: digest(projected), patchSHA256: digest(readFileSync(patchURL)),
  stock, withPatch, originalUnchanged: true }, null, 2));
