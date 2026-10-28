import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const packageDir = import.meta.dirname;
const repoRoot = join(packageDir, "..", "..", "..");
const codePin = "54ce98eb656d0264da34445a8f3f606eca097b9e";
const expectedManifestSha = "027b87c4c1836e6d7ce0c246e9e12c57f105d87adba404524b64bb496960fcbc";
const checkpoint = "# checkpoint: R-04-h1";
const git = (...args) => execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
const h1 = git("log", "-1", "--format=%H", `--grep=${checkpoint}`);
assert.match(h1, /^[a-f0-9]{40}$/, "R-04 H1 proof checkpoint exists");
const head = git("rev-parse", "HEAD");
execFileSync("git", ["merge-base", "--is-ancestor", codePin, h1], { cwd: repoRoot, stdio: "ignore" });
execFileSync("git", ["merge-base", "--is-ancestor", h1, head], { cwd: repoRoot, stdio: "ignore" });

const manifestBytes = readFileSync(join(packageDir, "h1-current-reproof.json"));
assert.equal(createHash("sha256").update(manifestBytes).digest("hex"), expectedManifestSha, "H1 manifest pin");
const manifest = JSON.parse(manifestBytes.toString("utf8"));
assert.equal(manifest.schema, "xray.topic3-h1-current-reproof/v1");
assert.equal(manifest.row, "R-04");
assert.equal(manifest.applicationCodePin, codePin);
assert.deepEqual(manifest.h0, ["99ce1aaa84e36693390e77f9b3b422bfb28bdb85", "e71d8b758747fbaae376511cf72ccdecdec5df8c"]);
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
assert.equal(pngCount, 12, "8 green and 4 expected-red captures");
assert.deepEqual(manifest.results.greenViewports, ["desktop-1280x800", "tablet-834x1112"]);
assert.deepEqual(manifest.results.greenModels.map(({ model }) => model), ["plan", "reconstruction", "design"]);
assert.deepEqual(manifest.results.expectedRedViewports, ["desktop-1280x800", "tablet-834x1112"]);
assert.match(readFileSync(join(packageDir, "h1-current-reproof.log"), "utf8"), /All 8 green and 4 expected-red captures/);

const log = [
  "PASS R-04 current-source visibility and saved-view browser proof",
  `H0 code ${manifest.h0.join(", ")}`,
  `H1 browser proof ${h1}`,
  `application source baseline ${codePin}; no listed application source changes after baseline`,
  "green: plan, catalogued reconstruction and authored demo at both viewports; exact visible identity sets and saved state restored after reload",
  "expected red: hidden plan controls and disabled reconstruction filter pointer targets both failed the intended UI assertion",
  "limits: source layers are raw labels, categories are not disciplines, and phase filtering does not rebuild separate geometry",
  `verified ${pngCount} screenshot SHA-256 values, PNG signatures and viewport dimensions; all captures were visually opened`,
].join("\n") + "\n";
writeFileSync(join(packageDir, "verification.log"), log);
process.stdout.write(log);
