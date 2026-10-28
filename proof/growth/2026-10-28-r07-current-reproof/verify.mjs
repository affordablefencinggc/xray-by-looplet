import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const packageDir = import.meta.dirname;
const repoRoot = join(packageDir, "..", "..", "..");
const codePin = "e96d7d04efdf2418c5488b4683381859ffb0d844";
const git = (...args) => execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
const h1 = git("log", "-1", "--format=%H", "--grep=# checkpoint: R-07-h1");
assert.match(h1, /^[a-f0-9]{40}$/, "R-07 H1 checkpoint exists");
const head = git("rev-parse", "HEAD");
execFileSync("git", ["merge-base", "--is-ancestor", codePin, h1], { cwd: repoRoot, stdio: "ignore" });
execFileSync("git", ["merge-base", "--is-ancestor", h1, head], { cwd: repoRoot, stdio: "ignore" });
const sourcePaths = ["src/studio/SourceBuildingViewer.tsx", "src/studio/recordedViewPng.ts", "src/studio/modelViewSnapshot.ts"];
execFileSync("git", ["diff", "--exit-code", codePin, head, "--", ...sourcePaths], { cwd: repoRoot, stdio: "ignore" });

const readJson = (path) => JSON.parse(readFileSync(join(packageDir, path), "utf8"));
const green = readJson("browser/r07-current-green.json");
const red = readJson("browser/r07-current-red-section-omitted.json");
const fixtureSha = "7bc2b13848091c42d8601d9acc8d8b8888cff193c32b416c9d61478887864a33";
assert.equal(createHash("sha256").update(readFileSync(join(repoRoot, "public/models/ruffles/source.pdf"))).digest("hex"), fixtureSha);
for (const [name, report, mode] of [["green", green, "green"], ["red", red, "red"]]) {
  assert.equal(report.source.commit, h1, `${name} current H1 source pin`);
  assert.equal(report.mode, mode, `${name} mode`);
  assert.equal(report.browserErrors.length, 0, `${name} browser errors`);
  assert.equal(report.runs.length, 2, `${name} viewport count`);
  assert.equal(report.screenshots.length, 10, `${name} screenshot count`);
  assert.equal(report.exports.length, 2, `${name} export count`);
}
assert.equal(green.source.changes, "", "green application source has no working-tree diff");
assert.match(red.source.changes, /M src\/studio\/SourceBuildingViewer\.tsx/, "expected-red records its deliberate source mutation");
assert.equal(green.result, "PASS");
assert.equal(green.expectation, "green");
assert.equal(red.result, "FAIL");
assert.equal(red.expectation, "expected-red");
assert.equal(red.expectedRedReasons.length, 2);

const expectedViewports = [
  ["desktop-1280x800", 1280, 800],
  ["tablet-834x1112", 834, 1112],
];
const stepsFor = (report, name) => report.runs.find((run) => run.name === name)?.walks?.[0]?.steps ?? [];
const parseStep = (steps, id) => {
  const step = steps.find((item) => item.id === id);
  assert.ok(step, `step ${id} exists`);
  return step;
};
for (const [name, width, height] of expectedViewports) {
  const greenRun = green.runs.find((run) => run.name === name);
  const redRun = red.runs.find((run) => run.name === name);
  assert.ok(greenRun && redRun, `${name} exists in both reports`);
  assert.deepEqual(greenRun.viewport, { width, height });
  assert.deepEqual(redRun.viewport, { width, height });
  const greenSteps = stepsFor(green, name);
  assert.equal(greenSteps.length, 8, `${name} green check count`);
  assert.ok(greenSteps.every((step) => step.pass), `${name} green checks pass`);
  const scale = JSON.parse(parseStep(greenSteps, "reconstruction-canvas-uses-device-pixel-ratio-two").text);
  assert.equal(scale.devicePixelRatio, 2);
  assert.ok(Math.abs(scale.effectiveScale - 2) < 0.02);
  assert.equal(parseStep(greenSteps, "record-keeps-source-bound-reconstruction-note").pass, true);
  const changed = JSON.parse(parseStep(greenSteps, "model-camera-can-change-away-from-the-record").text);
  assert.ok(changed.positionDelta > 0.5, `${name} live camera moved before restore`);
  const restoredStep = parseStep(greenSteps, "restored-view-matches-the-record");
  const restored = JSON.parse(restoredStep.text);
  assert.equal(restoredStep.pass, true);
  assert.equal(restored.note, "High-density saved view note: west gable");
  assert.equal(restored.matchesForExport, true);
  assert.ok(restored.positionDelta < 0.001 && restored.canvasDelta < 0.001, `${name} camera restored within tolerance`);
  assert.equal(parseStep(greenSteps, "detached-recorded-note-uses-renderer-pixel-scale").pass, true);

  const redSteps = stepsFor(red, name);
  assert.equal(redSteps.length, 8, `${name} red check count`);
  const failures = redSteps.filter((step) => !step.pass);
  assert.equal(failures.length, 1, `${name} has one expected-red failure`);
  assert.equal(failures[0].id, "detached-recorded-note-uses-renderer-pixel-scale");
  assert.match(failures[0].text, /^missing;/);
  assert.equal(red.expectedRedReasons.filter((reason) => reason.startsWith(name + ":")).length, 1);
}

const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const checkPng = (asset, relativePath, label) => {
  const bytes = readFileSync(join(packageDir, relativePath));
  assert.equal(bytes.subarray(0, 8).toString("hex"), "89504e470d0a1a0a", `${label} PNG signature`);
  assert.equal(sha256(bytes), asset.sha256, `${label} SHA-256`);
  assert.deepEqual({ width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) }, asset.pixelDimensions ?? asset.dimensions, `${label} pixel dimensions`);
};
for (const report of [green, red]) {
  for (const item of report.screenshots) checkPng(item, item.file, item.file);
  for (const item of report.exports) {
    const bytes = readFileSync(join(packageDir, item.path));
    assert.equal(bytes.subarray(0, 8).toString("hex"), "89504e470d0a1a0a", `${item.path} PNG signature`);
    assert.equal(sha256(bytes), item.sha256, `${item.path} SHA-256`);
    assert.deepEqual({ width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) }, item.dimensions, `${item.path} dimensions`);
    assert.equal(item.dimensions.width, item.canvas.width, `${item.path} canvas width`);
    assert.ok(item.dimensions.height > item.canvas.height, `${item.path} includes a footer`);
  }
}
assert.ok(green.exports.every((item) => item.noteText === "Recorded view note: High-density saved view note: west gable" && item.noteFont === "22px sans-serif"));
assert.ok(red.exports.every((item) => item.noteText === null && item.noteFont === "missing"));

const redControl = readFileSync(join(packageDir, "process/r07-expected-red-control.log"), "utf8");
assert.match(redControl, /R-07 high-DPI expected red at both viewports/);
const redControlScript = readFileSync(join(packageDir, "process/r07-expected-red-control.mjs"), "utf8");
assert.match(redControlScript, /section: options\.section \?\? createModelSection\(model\.bounds\)/);
assert.match(redControlScript, /visibility: options\.visibility, selection: selected/);
const restoredSourceHash = sha256(readFileSync(join(repoRoot, "src/studio/SourceBuildingViewer.tsx")));
assert.equal(restoredSourceHash, "c03857120a949d8f17e26d5ffa631505fb2cd6539125eea8504191fa23e278d5");
assert.match(redControl, new RegExp(`restored byte for byte: ${restoredSourceHash}`));
const focusedTests = readFileSync(join(packageDir, "h1-focused-tests.log"), "utf8");
assert.match(focusedTests, /tests 33/);
assert.match(focusedTests, /pass 33/);
assert.match(focusedTests, /fail 0/);
assert.match(readFileSync(join(packageDir, "h1-typecheck.log"), "utf8"), /tsc --noEmit/);

const log = [
  "PASS R-07 current saved-view PNG proof",
  `app-source baseline ${codePin}`,
  `green and red reports pinned to H1 ${h1}`,
  "saved-view PNG source paths unchanged from application baseline through checked HEAD",
  "green: 2 viewport walks, 16 checks, 10 screenshots, 2 PNG exports, zero browser errors",
  "expected red: section omitted; the note-match check fails at desktop and tablet, while both downloads remain valid PNGs",
  "camera moved after recording and restored within 0.001 model units at both viewports",
  "focused tests: 33 passed, 0 failed; typecheck passed",
  `SourceBuildingViewer.tsx restored byte for byte; SHA-256 ${restoredSourceHash}`,
  "verified 20 browser screenshot hashes and dimensions and 4 exported PNG hashes and dimensions",
].join("\n") + "\n";
writeFileSync(join(packageDir, "verification.log"), log, "ascii");
process.stdout.write(log);
