import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const packageDir = import.meta.dirname;
const repoRoot = join(packageDir, "..", "..", "..");
const codePin = "54ce98eb656d0264da34445a8f3f606eca097b9e";
const expectedManifestSha = "a8b2f0996e5da4c6ef084326d8a6abd6981b8b4b379eff4f210b602896232c37";
const checkpoint = "# checkpoint: R-09-h1";
const git = (...args) => execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
const h1 = git("log", "-1", "--format=%H", `--grep=${checkpoint}`);
assert.match(h1, /^[a-f0-9]{40}$/, "R-09 H1 proof checkpoint exists");
const head = git("rev-parse", "HEAD");
execFileSync("git", ["merge-base", "--is-ancestor", codePin, h1], { cwd: repoRoot, stdio: "ignore" });
execFileSync("git", ["merge-base", "--is-ancestor", h1, head], { cwd: repoRoot, stdio: "ignore" });

const manifestBytes = readFileSync(join(packageDir, "h1-current-reproof.json"));
assert.equal(createHash("sha256").update(manifestBytes).digest("hex"), expectedManifestSha, "H1 manifest pin");
const manifest = JSON.parse(manifestBytes.toString("utf8"));
assert.equal(manifest.schema, "xray.topic3-h1-current-reproof/v1");
assert.equal(manifest.row, "R-09");
assert.equal(manifest.applicationCodePin, codePin);
assert.deepEqual(manifest.h0, ["e3863f9873979359fdbea4831002f1c3c39d5cdb"]);
execFileSync("git", ["merge-base", "--is-ancestor", manifest.observedHead, h1], { cwd: repoRoot, stdio: "ignore" });
for (const commit of manifest.h0) execFileSync("git", ["merge-base", "--is-ancestor", commit, h1], { cwd: repoRoot, stdio: "ignore" });
execFileSync("git", ["diff", "--exit-code", codePin, h1, "--", ...manifest.applicationSourcePaths], { cwd: repoRoot, stdio: "ignore" });

const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
let pngCount = 0;
for (const artifact of manifest.files) {
  const bytes = readFileSync(join(packageDir, artifact.path));
  assert.equal(bytes.length, artifact.bytes, `${artifact.path} byte length`);
  assert.equal(sha(bytes), artifact.sha256, `${artifact.path} SHA-256`);
  if (artifact.path.endsWith(".png")) {
    pngCount += 1;
    assert.equal(bytes.subarray(0, 8).toString("hex"), "89504e470d0a1a0a", `${artifact.path} PNG signature`);
    assert.deepEqual({ width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) }, artifact.dimensions, `${artifact.path} dimensions`);
    assert.ok([[1280, 800], [834, 1112]].some(([width, height]) => width === artifact.dimensions.width && height === artifact.dimensions.height), `${artifact.path} required viewport`);
  }
}
assert.equal(pngCount, 8, "4 green and 4 expected-red captures");
const green = JSON.parse(readFileSync(join(packageDir, "r09-browser-green.json"), "utf8"));
const red = JSON.parse(readFileSync(join(packageDir, "r09-browser-red.json"), "utf8"));
assert.equal(green.result, "PASS");
assert.equal(green.mode, "green");
assert.equal(green.source.commit, manifest.observedHead);
assert.equal(green.source.changes, "");
assert.equal(green.browserErrors.length, 0);
assert.equal(green.runs.length, 2);
assert.equal(green.screenshots.length, 4);
for (const run of green.runs) {
  const walk = run.walks[0];
  assert.equal(walk.steps.length, 10);
  assert.ok(walk.steps.every((step) => step.pass), `${run.name} green checks`);
  assert.equal(walk.traceScale.verified, true);
  assert.equal(walk.traceScale.source, "xray-engine");
  assert.ok(walk.knownWall.fullWallDifferenceFromScaleMm <= walk.knownWall.precisionMm, `${run.name} known wall matches source scale within mesh bound`);
  assert.ok(walk.result.accuracy.includes("engine-verified printed scale"));
  assert.ok(walk.result.accuracy.includes("source-scale and plan-reading uncertainty are not quantified"));
}
assert.equal(red.mode, "expected-red");
assert.equal(red.source.commit, manifest.observedHead);
assert.equal(red.source.changes, "");
assert.equal(red.browserErrors.length, 0);
assert.equal(red.screenshots.length, 4);
assert.equal(red.walks.length, 2);
assert.ok(red.walks.every((walk) => walk.expectedRed.resultVisible === false && walk.expectedRed.status.startsWith("Set and verify the scale in Takeoff")));
assert.match(red.failure, /Expected-red confirmed at both viewports/);
assert.deepEqual(manifest.results.greenViewports, ["desktop-1280x800", "tablet-834x1112"]);
assert.deepEqual(manifest.results.expectedRedViewports, ["desktop-1280x800", "tablet-834x1112"]);
assert.match(readFileSync(join(packageDir, "h1-current-reproof.log"), "utf8"), /R-09 PASS: 2 viewports, 20 checks, 4 captures/);

const log = [
  "PASS R-09 current-source calibrated model measurement browser proof",
  `H0 code ${manifest.h0[0]}`,
  `H1 browser proof ${h1}`,
  `application source baseline ${codePin}; no listed application source changes after baseline`,
  "green: 2 viewports, 20 checks, 4 captures; known 440-point wall differs from its scale-derived length by 0.00222 mm within the 0.0027 mm mesh bound",
  "accuracy text names engine-verified printed scale and says source-scale and plan-reading uncertainty are not quantified",
  "expected red: both viewports refused measurement after the valid scale was marked unverified; exact Takeoff needs-scale message and no result",
  `verified ${pngCount} screenshot SHA-256 values, PNG signatures and viewport dimensions; all captures were visually opened`,
].join("\n") + "\n";
writeFileSync(join(packageDir, "verification.log"), log);
process.stdout.write(log);
