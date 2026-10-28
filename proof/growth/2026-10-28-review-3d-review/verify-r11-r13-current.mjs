import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const packageDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(packageDir, "..", "..", "..");
const manifestPath = join(packageDir, "h1-current-r11-r13.json");
const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
const codePin = "012c405c0126b4b448a2b15796021000493726cd";
const h1Commit = "35ebf4f3";
const sourcePaths = manifest.applicationSourcePaths;
const git = (args, options = {}) => execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", ...options }).trim();
const head = git(["rev-parse", "HEAD"]);
const isAncestor = (ancestor, descendant) => {
  execFileSync("git", ["merge-base", "--is-ancestor", ancestor, descendant], { cwd: repoRoot, stdio: "ignore" });
};
isAncestor(h1Commit, head);
isAncestor(codePin, head);
isAncestor(manifest.observedHead, head);
assert.equal(manifest.schema, "xray.topic3-h1-current-review-reproof/v2");
assert.deepEqual(manifest.rows, ["R-11", "R-12", "R-13"]);
assert.equal(manifest.applicationCodePin, codePin);
assert.equal(manifest.branch, "feature/review-issues");
assert.deepEqual(manifest.summary, {
  viewports: ["desktop-1280x800", "tablet-834x1112"],
  scenarioRuns: 4,
  screenshots: 14,
  browserErrors: 0,
});
assert.equal(git(["diff", "--name-only", codePin, head, "--", ...sourcePaths]), "", "application source changed after the proved code pin");

for (const code of manifest.h0) isAncestor(code, head);
const files = manifest.files;
assert.equal(files.length, 22, "manifest pins only the 22 immutable proof inputs");
assert.equal(files.filter((file) => file.dimensions).length, 14, "all 14 captures are represented");
for (const file of files) {
  const bytes = readFileSync(join(repoRoot, file.path));
  assert.equal(bytes.length, file.bytes, `${file.path} byte count`);
  assert.equal(createHash("sha256").update(bytes).digest("hex"), file.sha256, `${file.path} SHA-256`);
  if (file.dimensions) {
    assert.equal(bytes.readUInt32BE(0), 0x89504e47, `${file.path} PNG signature`);
    assert.equal(bytes.readUInt32BE(16), file.dimensions.width, `${file.path} width`);
    assert.equal(bytes.readUInt32BE(20), file.dimensions.height, `${file.path} height`);
  }
  execFileSync("git", ["ls-files", "--error-unmatch", file.path], { cwd: repoRoot, stdio: "ignore" });
}

const report = JSON.parse(readFileSync(join(packageDir, "browser", "r11-r13-review-proof.json"), "utf8"));
assert.equal(report.source.commit, codePin);
assert.equal(report.mode, "green-and-expected-red");
assert.equal(report.runs.length, 2);
assert.deepEqual(report.runs.map((run) => run.name), ["desktop-1280x800", "tablet-834x1112"]);
assert.equal(report.screenshots.length, 14);
for (const run of report.runs) {
  assert.equal(run.walks.length, 2);
  assert.ok(run.walks.flatMap((walk) => walk.checks).every((check) => ["PASS", "EXPECTED-FAIL"].includes(check.result)));
}
const tabletPresentationRed = files.find((file) => file.path.endsWith("runs-red/tablet-834x1112/r13-presentation-hidden-expected-red.png"));
const tabletCanvasGreen = files.find((file) => file.path.endsWith("runs/tablet-834x1112/r11-highlighted-model-canvas.png"));
assert.ok(tabletPresentationRed && tabletCanvasGreen);
assert.notEqual(tabletPresentationRed.sha256, tabletCanvasGreen.sha256, "tablet expected-red capture differs from the preceding model canvas");
const runner = readFileSync(join(packageDir, "browser", "r11-r13-review-proof.mjs"), "utf8");
assert.match(runner, /scrollIntoViewIfNeeded/);
assert.match(runner, /presentationBounds/);
const guardRed = readFileSync(join(packageDir, "h0", "r13-capture-guard-red.log"), "utf8");
assert.match(guardRed, /presentation controls/);
const verifierRed = readFileSync(join(packageDir, "h0", "r11-r13-h2-verifier-initial-red.log"), "utf8");
assert.match(verifierRed, /Cannot read properties of null/);
const builderHashRed = readFileSync(join(packageDir, "h0", "r11-r13-final-h2-builder-hash-red.log"), "utf8");
assert.match(builderHashRed, /build-current-h1\.mjs byte count/);

const log = [
  "PASS R-11/R-12/R-13 H2 current-source evidence verification",
  `H1 commit ${h1Commit}`,
  `application code pin ${codePin}; unchanged through HEAD ${head}`,
  "4 desktop/tablet scenario walks, 14 screenshots, zero browser errors",
  "verified every manifest file hash and all 14 PNG signatures/dimensions",
  "the manifest excludes the shared H1 builder; an earlier builder-hash mismatch is preserved as a red receipt",
  "confirmed tablet R13 expected-red is distinct from highlighted-canvas capture",
  "confirmed R13 viewport guard and its expected-red pre-fix evidence",
].join("\n") + "\n";
writeFileSync(join(packageDir, "h2-current-r11-r13.log"), log, "ascii");
process.stdout.write(log);
