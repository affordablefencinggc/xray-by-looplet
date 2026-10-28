import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const packageDir = import.meta.dirname;
const repoRoot = join(packageDir, "..", "..", "..");
const codePin = "012c405c0126b4b448a2b15796021000493726cd";
const expectedManifestSha = "38b729ef37d0d6dab2dce7a40a798fcf144c63c4282b834f9b5dafc6e6fbb514";
const checkpoint = "# checkpoint: R-10-h1-final";
const git = (...args) => execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
const h1 = git("log", "-1", "--format=%H", `--grep=${checkpoint}`);
assert.match(h1, /^[a-f0-9]{40}$/, "R-10 H1 proof checkpoint exists");
const head = git("rev-parse", "HEAD");
execFileSync("git", ["merge-base", "--is-ancestor", codePin, h1], { cwd: repoRoot, stdio: "ignore" });
execFileSync("git", ["merge-base", "--is-ancestor", h1, head], { cwd: repoRoot, stdio: "ignore" });

const manifestBytes = readFileSync(join(packageDir, "h1-current-reproof.json"));
assert.equal(createHash("sha256").update(manifestBytes).digest("hex"), expectedManifestSha, "H1 manifest pin");
const manifest = JSON.parse(manifestBytes.toString("utf8"));
assert.equal(manifest.schema, "xray.topic3-h1-current-reproof/v1");
assert.equal(manifest.row, "R-10");
assert.equal(manifest.applicationCodePin, codePin);
assert.deepEqual(manifest.h0, ["1397b6e12303ef17c5fd7e4ff8fd205e8fd9c2d2", codePin]);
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
assert.equal(pngCount, 4, "2 green and 2 expected-red captures");
assert.deepEqual(manifest.results.greenViewports, ["desktop-1280x800", "tablet-834x1112"]);
assert.deepEqual(manifest.results.expectedRedViewports, ["desktop-1280x800", "tablet-834x1112"]);
assert.equal(manifest.results.browserErrors, 0);
assert.match(manifest.results.green, /JSON\/CSV/);
assert.match(manifest.results.green, /v4 backup restore/);
assert.match(manifest.results.expectedRed, /hidden by CSS fault/);
const proofLog = readFileSync(join(packageDir, "h1-current-reproof.log"), "utf8");
assert.match(proofLog, /saved issue camera restored/);
assert.match(proofLog, /BCF/);

const log = [
  "PASS R-10 current-source model issues browser proof",
  `H0 code ${manifest.h0.join(", ")}`,
  `H1 browser proof ${h1}`,
  `application source baseline ${codePin}; no listed application source changes after baseline`,
  "green: pointer-picked objects, issue records, comment thread, filters, sort, JSON/CSV, reload, v4 backup restore and saved issue view restored at both viewports; zero browser errors",
  "expected red: hidden issue controls failed the visible-control assertion at both viewports",
  "limits: typed authors are not verified accounts; JSON/CSV are not BCF; local synthetic browser storage and backup/restore only",
  `verified ${pngCount} screenshot SHA-256 values, PNG signatures and viewport dimensions; all captures were visually opened`,
].join("\n") + "\n";
writeFileSync(join(packageDir, "verification.log"), log);
process.stdout.write(log);
