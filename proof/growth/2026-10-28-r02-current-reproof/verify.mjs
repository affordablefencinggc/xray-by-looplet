import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const packageDir = import.meta.dirname;
const repoRoot = join(packageDir, "..", "..", "..");
const greenCode = "006b19edc6de9f0427574385adebaa573a90bd64";
const redCode = "e1f7e6ca98b38f50137bd20db69d9f4b03b0319c";
const h1 = execFileSync("git", ["rev-parse", "HEAD"], { cwd: repoRoot, encoding: "utf8" }).trim();
execFileSync("git", ["merge-base", "--is-ancestor", redCode, h1], { cwd: repoRoot, stdio: "ignore" });
const sourcePaths = [
  "src/studio/SourceModelViewer.tsx",
  "src/studio/SourceBuildingViewer.tsx",
  "src/studio/LiveWireframeViewer.tsx",
  "src/studio/FirstPersonNavigation.ts",
  "src/studio/traceRecord.ts",
  "src/studio/modelViewSnapshot.ts",
  "src/studio/recordedViewPng.ts",
  "src/studio/architect/Architect3D.tsx",
];
execFileSync("git", ["diff", "--exit-code", greenCode, h1, "--", ...sourcePaths], { cwd: repoRoot, stdio: "ignore" });

const read = (name) => JSON.parse(readFileSync(join(packageDir, "browser", name), "utf8"));
const green = read("r02-current-green.json");
const redDesktop = read("r02-current-red-desktop-1280x800.json");
const redTablet = read("r02-current-red-tablet-834x1112.json");
assert.equal(green.source.commit, greenCode);
assert.equal(green.mode, "green");
assert.equal(green.result, "PASS");
assert.equal(green.walks.length, 4);
assert.equal(green.walks.reduce((n, walk) => n + walk.steps.length, 0), 106);
assert.equal(green.screenshots.length, 38);
assert.equal(green.browserErrors.length, 0);
for (const [name, evidence, width, height] of [
  ["desktop", redDesktop, 1280, 800],
  ["tablet", redTablet, 834, 1112],
]) {
  assert.equal(evidence.source.commit, redCode, name + " red baseline code pin");
  assert.equal(evidence.mode, "red", name + " red mode");
  assert.equal(evidence.result, "FAIL", name + " must fail the browser assertion");
  assert.match(evidence.failure, /the-feet-stop-short-of-the-wall-plane/);
  assert.equal(evidence.screenshots.length, 5);
  assert.ok(evidence.screenshots.every((shot) => shot.viewport.width === width && shot.viewport.height === height));
}

const screenshots = [...green.screenshots, ...redDesktop.screenshots, ...redTablet.screenshots];
for (const shot of screenshots) {
  const bytes = readFileSync(join(packageDir, shot.file));
  assert.equal(bytes.readUInt32BE(0), 0x89504e47, shot.file + " PNG signature");
  assert.equal(bytes.readUInt32BE(16), shot.viewport.width, shot.file + " width");
  assert.equal(bytes.readUInt32BE(20), shot.viewport.height, shot.file + " height");
  assert.equal(createHash("sha256").update(bytes).digest("hex"), shot.sha256, shot.file + " SHA-256");
}

const log = [
  "PASS R-02 current-code browser evidence",
  "green code " + greenCode,
  "expected-red baseline code " + redCode,
  "H1 proof " + h1,
  "R-01/R-02 viewer and navigation source paths unchanged since green code pin",
  "green: 4 walks, 106 checks, 38 screenshots, zero browser errors",
  "expected red: desktop and tablet fail at the-feet-stop-short-of-the-wall-plane",
  "verified screenshots: " + screenshots.length + " hashes and PNG dimensions",
  "checked HEAD " + h1,
].join("\n") + "\n";
writeFileSync(join(packageDir, "verification.log"), log, "ascii");
process.stdout.write(log);
