import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";

const root = process.cwd();
const packageRoot = "proof/growth/2026-10-29-electrical-n12-zero-fractions";
const priorIntegration = "3d714f1b46ca4f8ff9ba8fabca3076829f4a0947";
const integration = "8ed455d98f3d61c2ec01333390cbb00406bc0b9a";
const priorMergePin = "aace740ab0b278802ad6bb993ea08cfcac2c7885";
const priorH2Pin = "76b706692ca41d5da3c31f2077dd767cd800cad7";
const reviewedTip = "7d625d67d121a891fff542b122c07461aab62b47";
const mergePin = "ed743b3949bb0b73c4fe0570d16f497127c5aa29";
const codePin = "80cc2d67ff8867ea0ce2e30d7be125cc9ecbda0c";
const h0Pin = "f7f09bb056681c42c1319fe967a19b0689eaf783";
const h1Pin = "0ae0d7b5963d704f3e4fd5c4c0dc5e2f814e1abd";
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
const readJson = (path) => JSON.parse(readFileSync(join(root, path), "utf8"));
const text = (path) => readFileSync(join(root, path), "utf8");

function assertAncestor(ancestor, descendant = "HEAD") {
  execFileSync("git", ["merge-base", "--is-ancestor", ancestor, descendant], { cwd: root, stdio: "ignore" });
}

function gitFileHash(ref, path) {
  const body = execFileSync("git", ["show", `${ref}:${path}`], { cwd: root });
  return sha256(body.toString("utf8").replace(/\r\n/g, "\n"));
}

function verifyScreenshots(result, resultFolder, expectedCount) {
  assert.equal(result.screenshots.length, expectedCount);
  for (const shot of result.screenshots) {
    const path = resolve(root, packageRoot, resultFolder, shot.file);
    assert.ok(path.startsWith(resolve(root, packageRoot) + "\\"), `capture escapes proof package: ${shot.file}`);
    const bytes = readFileSync(path);
    assert.equal(bytes.length, shot.bytes, `byte count: ${shot.file}`);
    assert.equal(sha256(bytes), shot.sha256, `SHA-256: ${shot.file}`);
    assert.equal(bytes.toString("ascii", 1, 4), "PNG");
    assert.equal(bytes.readUInt32BE(16), shot.viewport.width, `PNG width: ${shot.file}`);
    assert.equal(bytes.readUInt32BE(20), shot.viewport.height, `PNG height: ${shot.file}`);
  }
}

function verifyBrowserResult({ file, mode, pin, viewportName, width, height, checks, resultFolder, screenshotCount, expectedSourcePin }) {
  const result = readJson(`${packageRoot}/${resultFolder}/${file}`);
  assert.equal(result.schema, "xray.electrical.n12-zero-fractions-browser/v1");
  assert.equal(result.mode, mode);
  assert.equal(result.result, "PASS");
  assert.equal(result.testedSourceCommit, pin);
  assert.deepEqual(result.browserErrors, []);
  assert.equal(result.viewport.name, viewportName);
  assert.equal(result.viewport.width, width);
  assert.equal(result.viewport.height, height);
  assert.equal(result.walks.length, 1);
  assert.equal(result.walks[0].name, viewportName);
  assert.equal(result.walks[0].checks.length, checks);
  assert.ok(result.walks[0].checks.every((check) => check.pass === true));
  for (const [path, hash] of Object.entries(result.sourceFileSha256)) assert.equal(hash, gitFileHash(expectedSourcePin, path), `source hash: ${path}`);
  for (const [path, hash] of Object.entries(result.finishedSourceFileSha256)) assert.equal(hash, gitFileHash(expectedSourcePin, path), `finished source hash: ${path}`);
  verifyScreenshots(result, resultFolder, screenshotCount);
  return result;
}

function tapTotals(path) {
  const totals = { tests: 0, pass: 0, fail: 0, skipped: 0 };
  for (const line of text(path).split(/\r?\n/)) {
    const match = line.match(/^\u2139 (tests|pass|fail|skipped) (\d+)$/);
    if (match) totals[match[1]] += Number(match[2]);
  }
  return totals;
}

assertAncestor(integration);
assertAncestor(priorIntegration);
assertAncestor(priorMergePin);
assertAncestor(priorH2Pin);
assertAncestor(reviewedTip);
assertAncestor(h1Pin);
assertAncestor(codePin);
assertAncestor(h0Pin);
assert.equal(git("rev-parse", `${priorMergePin}^1`), h1Pin);
assert.equal(git("rev-parse", `${priorMergePin}^2`), priorIntegration);
assert.equal(git("rev-parse", `${mergePin}^1`), reviewedTip);
assert.equal(git("rev-parse", `${mergePin}^2`), integration);
for (const path of ["src/studio/industries/electrical/energySystemCheck.ts", "src/studio/industries/electrical/electricalForm.ts", "src/studio/industries/electrical/energySystemCheck.test.ts", "src/studio/industries/electrical/electricalForm.test.ts"]) {
  assert.equal(gitFileHash(priorIntegration, path), gitFileHash(integration, path), `upstream source change: ${path}`);
  assert.equal(gitFileHash(codePin, path), gitFileHash(mergePin, path), `N-12 source change after code pin: ${path}`);
}

const protectedPaths = [
  "PROFESSIONAL-A-Z-CHECKLIST.md",
  "planning/professional-coverage/validation.json",
  "planning/professional-coverage/audit-crosswalk.test.mjs",
  "public/industry-coverage",
  "scripts/src-test-files.json",
  "walkthrough.md"
];
assert.equal(git("diff", "--name-only", integration, "HEAD", "--", ...protectedPaths), "");

const h0Desktop = verifyBrowserResult({ file: "desktop-1280x800.json", mode: "expected-red", pin: h0Pin, viewportName: "desktop-1280x800", width: 1280, height: 800, checks: 3, resultFolder: "h0/browser-expected-red", screenshotCount: 2, expectedSourcePin: h0Pin });
const h0Tablet = verifyBrowserResult({ file: "tablet-834x1112.json", mode: "expected-red", pin: h0Pin, viewportName: "tablet-834x1112", width: 834, height: 1112, checks: 3, resultFolder: "h0/browser-expected-red", screenshotCount: 2, expectedSourcePin: h0Pin });
for (const result of [h0Desktop, h0Tablet]) {
  const ids = new Set(result.walks[0].checks.map((check) => check.id));
  assert.ok(ids.has("h0-baseline-rejects-sourced-zero-charger-simultaneity"));
  assert.ok(ids.has("h0-baseline-rejects-sourced-zero-battery-fraction"));
}

const greenDesktop = verifyBrowserResult({ file: "desktop-1280x800.json", mode: "green", pin: mergePin, viewportName: "desktop-1280x800", width: 1280, height: 800, checks: 5, resultFolder: "h1/browser-green", screenshotCount: 3, expectedSourcePin: mergePin });
const greenTablet = verifyBrowserResult({ file: "tablet-834x1112.json", mode: "green", pin: mergePin, viewportName: "tablet-834x1112", width: 834, height: 1112, checks: 4, resultFolder: "h1/browser-green", screenshotCount: 1, expectedSourcePin: mergePin });
assert.deepEqual(greenDesktop.mva.map((entry) => entry.device).sort(), ["phone", "tablet"]);
assert.ok(greenDesktop.mva.every((entry) => entry.view.readOnly === true));
assert.equal(greenTablet.mva.length, 0);
assert.equal(greenDesktop.walks[0].checks.find((check) => check.id === "sourced-zero-fractions-calculate-zero").batteryKwh, 0);
assert.equal(greenDesktop.walks[0].checks.find((check) => check.id === "sourced-zero-fractions-calculate-zero").chargerLoadKw, 0);
assert.match(greenDesktop.walks[0].checks.find((check) => check.id === "missing-simultaneity-remains-unknown").text, /Unknown/);

const focused = tapTotals(`${packageRoot}/h2/focused-tests.log`);
assert.deepEqual(focused, { tests: 81, pass: 81, fail: 0, skipped: 0 });
const sourceTotals = tapTotals(`${packageRoot}/h2/source-tests.log`);
assert.deepEqual(sourceTotals, { tests: 5453, pass: 5452, fail: 0, skipped: 1 });
assert.match(text(`${packageRoot}/h2/source-tests.log`), /AGGREGATE tests=5453 pass=5452 fail=0 skipped=1 batches=14/);
assert.equal((text(`${packageRoot}/h2/source-tests.log`).match(/^Source test batch \d+: \d+ files$/gm) ?? []).length, 14);
assert.match(text(`${packageRoot}/h2/tsc-noEmit.log`), /exit=0/);
assert.match(text(`${packageRoot}/h2/planning-tests.log`), /\u2139 tests 34[\r\n]+\u2139 suites 0[\r\n]+\u2139 pass 34[\r\n]+\u2139 fail 0/);
assert.match(text(`${packageRoot}/h2/proof-expiry.log`), /18 verified rows: 18 current, 0 expired, 0 unpinned/);
assert.match(text(`${packageRoot}/h2/proof-expiry.log`), /40 partial rows with a pinned proof: 2 fresh, 38 stale/);
assert.match(text(`${packageRoot}/h2/proof-expiry-register.log`), /48 ticked rows outside the pricing-rows package: 48 current, 0 expired/);
assert.doesNotMatch(text(`${packageRoot}/h2/proof-expiry-register.log`), /^[A-Z]+-[0-9]+\s+expired/m);
assert.match(text(`${packageRoot}/h0/rebroken-focused-tests.log`), /# pass 79[\r\n]+# fail 2[\r\n]+[\s\S]*exit=1 \(expected red\)/);

const handChecks = { usableBatteryKwh: 10 * 0, chargerLoadKw: 7.4 * 0, positiveUnderflow: 1e-200 * 1e-200 };
assert.deepEqual(handChecks, { usableBatteryKwh: 0, chargerLoadKw: 0, positiveUnderflow: 0 });
assert.equal(statSync(join(root, `${packageRoot}/h1/browser-green/runs/desktop-1280x800/zero-fractions-result.png`)).size, greenDesktop.screenshots[0].bytes);

const diffCheck = execFileSync("git", ["diff", "--check", integration], { cwd: root, encoding: "utf8" });
assert.equal(diffCheck, "");

console.log(`PASS N-12 H2 verifier; integration=${integration}; code=${codePin}; H0=${h0Pin}; H1=${h1Pin}; mergedProof=${mergePin}`);
console.log("PASS expected-red: desktop and tablet, two sourced-zero refusals each, four hash-checked captures, zero browser errors");
console.log("PASS green: desktop and tablet, zero outputs and missing Unknown, four hash-checked captures, zero browser errors");
console.log("PASS gates: focused 81/81; source 5452 pass, 1 skipped, 0 fail; tsc exit 0; planning 34/34; ticked 48/48 current");
console.log("PASS chief-owned register, coverage and manifest paths are unchanged from wave 14 integration");
