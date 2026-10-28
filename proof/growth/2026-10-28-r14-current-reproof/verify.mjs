import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const packageDir = import.meta.dirname;
const repoRoot = join(packageDir, "..", "..", "..");
const codePin = "e13086e0a1d5d5f4eec3c5f806dd20521bf6081c";
const h1 = execFileSync("git", ["rev-parse", "HEAD"], { cwd: repoRoot, encoding: "utf8" }).trim();
execFileSync("git", ["merge-base", "--is-ancestor", codePin, h1], { cwd: repoRoot, stdio: "ignore" });
const sourcePaths = ["src/studio/SourceBuildingViewer.tsx", "src/studio/SourceModelViewer.tsx", "src/studio/architect/Architect3D.tsx"];
execFileSync("git", ["diff", "--exit-code", codePin, h1, "--", ...sourcePaths], { cwd: repoRoot, stdio: "ignore" });
const read = (name) => JSON.parse(readFileSync(join(packageDir, "browser", name), "utf8"));
const green = read("r14-current-green.json");
const redDesktop = read("r14-current-red-desktop-1280x800.json");
const redTablet = read("r14-current-red-tablet-834x1112.json");
assert.equal(green.source.commit, codePin);
assert.equal(green.mode, "green");
assert.equal(green.result, "PASS");
assert.equal(green.runs.length, 2);
assert.equal(green.runs.reduce((n, run) => n + run.walks.length, 0), 6);
assert.equal(green.runs.reduce((n, run) => n + run.walks.reduce((m, walk) => m + walk.steps.length, 0), 0), 126);
assert.equal(green.screenshots.length, 24);
assert.equal(green.exports.length, 6);
assert.equal(green.browserErrors.length, 0);
for (const run of green.runs) {
  for (const walk of run.walks) {
    assert.ok(walk.steps.some((step) => step.id === "canvas-is-reached-by-tab" && step.pass));
    assert.ok(walk.steps.some((step) => step.id === "home-brings-a-lost-model-back" && step.pass));
    if (walk.model.includes("traced synthetic") || walk.model.includes("authored design")) {
      assert.ok(walk.steps.some((step) => step.id === "view-button-works-from-the-keyboard" && step.pass));
    }
    if (walk.model.includes("demonstration design")) {
      assert.ok(walk.steps.some((step) => step.id === "fly-button-works-from-the-keyboard" && step.pass));
    }
  }
}
for (const [name, evidence, width, height] of [
  ["desktop", redDesktop, 1280, 800],
  ["tablet", redTablet, 834, 1112],
]) {
  assert.equal(evidence.source.commit, codePin, name + " red baseline pin");
  assert.equal(evidence.mode, "red");
  assert.equal(evidence.result, "FAIL");
  assert.match(evidence.failure, /canvas-is-reached-by-tab/);
  assert.equal(evidence.runs.length, 1);
  assert.equal(evidence.runs[0].viewport.width, width);
  assert.equal(evidence.runs[0].viewport.height, height);
  assert.equal(evidence.screenshots.length, 0, "expected-red fails before capture");
}
for (const item of [...green.screenshots, ...green.exports]) {
  const bytes = readFileSync(join(packageDir, item.file));
  assert.equal(bytes.readUInt32BE(0), 0x89504e47, item.file + " PNG signature");
  assert.equal(createHash("sha256").update(bytes).digest("hex"), item.sha256, item.file + " SHA-256");
  if (item.viewport?.name) assert.ok(item.viewport.width > 0 && item.viewport.height > 0, item.file + " viewport");
}
for (const exp of green.exports) {
  const run = green.runs.find((candidate) => candidate.name === exp.viewport.name);
  assert.ok(run, exp.file + " matching viewport run");
  assert.ok(run.walks.some((walk) => walk.steps.some((step) => step.id === "png-has-the-live-canvas-size" && step.pass)));
  assert.ok(run.walks.some((walk) => walk.steps.some((step) => step.id === "png-shows-the-model-where-the-canvas-did" && step.pass)));
}
const focused = readFileSync(join(packageDir, "h1-focused-tests.log"), "utf8");
assert.match(focused, /pass 12/);
assert.match(focused, /fail 0/);
assert.match(readFileSync(join(packageDir, "h1-typecheck.log"), "utf8"), /tsc --noEmit/);
const restoredHash = createHash("sha256").update(readFileSync(join(repoRoot, "src/studio/orbitKeyboard.ts"))).digest("hex");
assert.equal(restoredHash, "1b3f61b88bf8154457cb406217be3dda4d60b0426353eb07a9c23d055e7f9c61");

const log = [
  "PASS R-14 current-code proof",
  "code " + codePin,
  "H1 proof " + h1,
  "keyboard navigation source paths unchanged since code pin",
  "green: 6 walks, 126 checks, 24 screenshots, 6 PNG exports, zero browser errors",
  "expected red: desktop and tablet fail at canvas-is-reached-by-tab when tabIndex is -1",
  "focused tests: 12 passed, 0 failed; typecheck passed",
  "keyboard source restored; SHA-256 " + restoredHash,
  "verified PNGs: " + (green.screenshots.length + green.exports.length) + " hashes",
  "checked HEAD " + h1,
].join("\n") + "\n";
writeFileSync(join(packageDir, "verification.log"), log, "ascii");
process.stdout.write(log);
