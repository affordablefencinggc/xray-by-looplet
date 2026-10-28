import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const packageRoot = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(packageRoot, "../../..");
const h0 = "54ce98eb656d0264da34445a8f3f606eca097b9e";
const h1 = "9d5b6493";
const git = (...args) => execFileSync("git", ["-C", repoRoot, ...args], { encoding: "utf8" }).trim();
const isAncestor = (ancestor, descendant) => {
  try {
    git("merge-base", "--is-ancestor", ancestor, descendant);
    return true;
  } catch {
    return false;
  }
};
const json = (path) => JSON.parse(readFileSync(join(packageRoot, path), "utf8"));
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const ensureHash = (relativePath, expected) => {
  const bytes = readFileSync(join(packageRoot, relativePath));
  assert.equal(sha256(bytes), expected, `${relativePath} matches the recorded SHA-256`);
  return bytes;
};

const head = git("rev-parse", "HEAD");
assert.ok(isAncestor(h0, h1), `H0 ${h0} is an ancestor of H1 ${h1}`);
assert.ok(isAncestor(h1, head), `H1 ${h1} is an ancestor of the checked tip ${head}`);
assert.match(git("show", "-s", "--format=%B", h0), /# checkpoint: R-07-h0/);
assert.match(git("show", "-s", "--format=%B", h1), /# checkpoint: R-07-h1/);

const h0Base = "proof/growth/2026-10-28-review-3d-review/h0";
const redTest = readFileSync(join(repoRoot, h0Base, "r07-export-section-red.log"), "utf8");
const mutantTest = readFileSync(join(repoRoot, h0Base, "r07-export-section-mutant-red.log"), "utf8");
const greenTest = readFileSync(join(repoRoot, h0Base, "r07-export-section-green.log"), "utf8");
const typecheck = readFileSync(join(repoRoot, h0Base, "r07-typecheck.log"), "utf8");
assert.match(redTest, /the reconstruction PNG publishes the active section/i);
assert.match(redTest, /fail 1/);
assert.match(mutantTest, /the reconstruction PNG publishes the active section/i);
assert.match(mutantTest, /fail 1/);
assert.match(greenTest, /tests 33/);
assert.match(greenTest, /pass 33/);
assert.match(greenTest, /fail 0/);
assert.match(typecheck, /tsc --noEmit/);

const fixtureBytes = readFileSync(join(repoRoot, "public/models/ruffles/source.pdf"));
const expectedFixtureSha = "7bc2b13848091c42d8601d9acc8d8b8888cff193c32b416c9d61478887864a33";
assert.equal(sha256(fixtureBytes), expectedFixtureSha, "public Ruffles fixture hash is unchanged");

const green = json("browser/r07-high-dpi-building-viewer.json");
const red = json("browser/r07-high-dpi-red-section-omitted.json");
assert.equal(green.source.commit, h0);
assert.equal(green.result, "PASS");
assert.equal(green.expectation, "green");
assert.equal(green.browserErrors.length, 0);
assert.equal(green.fixtures["bundled Ruffles source.pdf"].sha256, expectedFixtureSha);
assert.equal(red.source.commit, h0);
assert.equal(red.expectation, "expected-red");
assert.equal(red.browserErrors.length, 0);
assert.equal(red.fixtures["bundled Ruffles source.pdf"].sha256, expectedFixtureSha);

const expectedViewports = [
  ["desktop-1280x800", 1280, 800],
  ["tablet-834x1112", 834, 1112],
];
const allSteps = (evidence) => evidence.runs.flatMap((run) => run.walks.flatMap((walk) => walk.steps));
for (const [name, width, height] of expectedViewports) {
  const greenRun = green.runs.find((run) => run.name === name);
  const redRun = red.runs.find((run) => run.name === name);
  assert.ok(greenRun && redRun, `${name} is present in green and red runs`);
  assert.deepEqual(greenRun.viewport, { width, height });
  assert.deepEqual(redRun.viewport, { width, height });
  assert.ok(greenRun.walks[0].steps.every((step) => step.pass), `${name} green checks pass`);
  const redFailures = redRun.walks[0].steps.filter((step) => !step.pass);
  assert.equal(redFailures.length, 1, `${name} has one expected-red check`);
  assert.equal(redFailures[0].id, "detached-recorded-note-uses-renderer-pixel-scale");
}
assert.equal(allSteps(green).length, 10);
assert.equal(allSteps(red).length, 10);

for (const evidence of [green, red]) {
  for (const capture of evidence.screenshots) ensureHash(capture.file, capture.sha256);
  for (const exported of evidence.exports) {
    const bytes = ensureHash(exported.path, exported.sha256);
    assert.equal(bytes.subarray(0, 8).toString("hex"), "89504e470d0a1a0a", `${exported.path} is PNG`);
  }
}
assert.ok(green.exports.every((entry) => entry.noteText === "Recorded view note: High-density saved view note: west gable"));
assert.ok(green.exports.every((entry) => entry.noteFont === "22px sans-serif"));
assert.ok(red.exports.every((entry) => entry.noteText === null));

console.log("R-07 H2 verification PASS");
console.log(`H0=${h0}`);
console.log(`H1=${h1}`);
console.log(`checkedTip=${head}`);
console.log(`greenChecks=${allSteps(green).filter((step) => step.pass).length}/10`);
console.log(`expectedRedChecks=${allSteps(red).filter((step) => !step.pass).length}/2 viewports`);
console.log(`screenshots=${green.screenshots.length + red.screenshots.length}`);
console.log(`exports=${green.exports.length + red.exports.length}`);
