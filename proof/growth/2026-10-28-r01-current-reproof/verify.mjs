import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const packageDir = import.meta.dirname;
const repoRoot = join(packageDir, "..", "..", "..");
const h0 = "006b19edc6de9f0427574385adebaa573a90bd64";
const h1 = "35490f9413a90c35dd5d1532e75a48c00de17815";
const head = execFileSync("git", ["rev-parse", "HEAD"], { cwd: repoRoot, encoding: "utf8" }).trim();
execFileSync("git", ["merge-base", "--is-ancestor", h0, head], { cwd: repoRoot, stdio: "ignore" });
execFileSync("git", ["merge-base", "--is-ancestor", h1, head], { cwd: repoRoot, stdio: "ignore" });
const sourcePaths = [
  "src/studio/SourceModelViewer.tsx",
  "src/studio/SourceBuildingViewer.tsx",
  "src/studio/LiveWireframeViewer.tsx",
  "src/studio/FirstPersonNavigation.ts",
  "src/studio/traceRecord.ts",
  "src/studio/modelViewSnapshot.ts",
  "src/studio/recordedViewPng.ts",
];
execFileSync("git", ["diff", "--exit-code", h0, head, "--", ...sourcePaths], { cwd: repoRoot, stdio: "ignore" });

const read = (name) => JSON.parse(readFileSync(join(packageDir, "browser", name), "utf8"));
const green = read("r01-current-green.json");
const redDesktop = read("r01-current-red-desktop-1280x800.json");
const redTablet = read("r01-current-red-tablet-834x1112.json");
assert.equal(green.source.commit, h0);
assert.equal(green.mode, "green");
assert.equal(green.result, "PASS");
assert.equal(green.walks.length, 8);
assert.equal(green.walks.reduce((n, walk) => n + walk.steps.length, 0), 138);
assert.equal(green.screenshots.length, 48);
assert.equal(green.browserErrors.length, 0);
for (const [name, evidence, width, height] of [
  ["desktop", redDesktop, 1280, 800],
  ["tablet", redTablet, 834, 1112],
]) {
  assert.equal(evidence.source.commit, h0, name + " red code pin");
  assert.equal(evidence.mode, "red", name + " red mode");
  assert.equal(evidence.result, "FAIL", name + " must fail the browser assertion");
  assert.match(evidence.failure, /fit-restores-the-opening-view/);
  assert.equal(evidence.screenshots.length, 2);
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
  "PASS R-01 current-code browser evidence",
  "H0 code " + h0,
  "H1 proof " + h1,
  "application source paths unchanged from H0 through checked HEAD",
  "green: 8 walks, 138 checks, 48 screenshots, zero browser errors",
  "expected red: desktop and tablet fail at fit-restores-the-opening-view",
  "verified screenshots: " + screenshots.length + " hashes and PNG dimensions",
  "checked HEAD " + head,
].join("\n") + "\n";
writeFileSync(join(packageDir, "verification.log"), log, "ascii");
process.stdout.write(log);
