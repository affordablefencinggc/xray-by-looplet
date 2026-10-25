#!/usr/bin/env node
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";

const reviewCommit = "9fda57e0cc201e5f28a7ce071784ec5357f2f2ae";
const h0Commit = "98db88db6670c538ba96cccaa6c4ab780dc4bb21";
const layoutCommit = "53c11e22c717fa9555e4b260cadaf4a59f139cda";
const h1Commit = "cf7bfc6f32746228543a9ac3cc016aeb8afbe242";
const branch = execFileSync("git", ["branch", "--show-current"], { encoding: "utf8" }).trim();
const rev = commit => execFileSync("git", ["rev-parse", commit], { encoding: "utf8" }).trim();
const h1 = rev(h1Commit);
const read = (commit, file) => execFileSync("git", ["show", commit + ":" + file]);
const text = (commit, file) => read(commit, file).toString("utf8");
const json = (commit, file) => JSON.parse(text(commit, file));
const sha256 = bytes => crypto.createHash("sha256").update(bytes).digest("hex");
const pass = message => console.log("PASS " + message);

assert.equal(branch, "feature/electrical-diagram", "verifier must run on the feature branch");
for (const [ancestor, descendant, label] of [
  [reviewCommit, h0Commit, "review before H0"],
  [h0Commit, layoutCommit, "H0 before tablet correction"],
  [layoutCommit, h1, "tablet correction before H1 proof"],
]) {
  execFileSync("git", ["merge-base", "--is-ancestor", ancestor, descendant], { stdio: "ignore" });
  pass(label + ": " + rev(ancestor) + " -> " + rev(descendant));
}

function verifyManifest(manifestPath, commit, removed = []) {
  const manifest = json(h1, manifestPath);
  assert.ok(commit.startsWith(manifest.commit), manifestPath + " commit pin mismatch");
  for (const entry of manifest.files) {
    const bytes = read(commit, entry.path);
    assert.equal(bytes.length, entry.bytes, entry.path + " byte count mismatch at " + commit);
    assert.equal(sha256(bytes), entry.sha256, entry.path + " SHA-256 mismatch at " + commit);
  }
  for (const file of removed) {
    let exists = true;
    try { execFileSync("git", ["cat-file", "-e", commit + ":" + file], { stdio: ["ignore", "ignore", "ignore"] }); } catch { exists = false; }
    assert.equal(exists, false, file + " must be absent at baseline");
  }
  pass(manifestPath + ": " + manifest.files.length + " source files match " + rev(commit));
}

const baselineManifestPath = "proof/growth/2026-10-25-n-diagram/h1/baseline-source.json";
const featureManifestPath = "proof/growth/2026-10-25-n-diagram/h1/feature-source-restored.json";
const baselineManifest = json(h1, baselineManifestPath);
verifyManifest(baselineManifestPath, reviewCommit, baselineManifest.removedFeatureFiles);
verifyManifest(featureManifestPath, layoutCommit);

const green = json(h1, "proof/growth/2026-10-25-n-diagram/browser/N-01-green.json");
const red = json(h1, "proof/growth/2026-10-25-n-diagram/browser/N-01-red.json");
assert.equal(green.result, "PASS");
assert.equal(green.source.commit, layoutCommit);
assert.equal(green.source.workingTree, "");
assert.deepEqual(green.browserErrors, []);
assert.deepEqual(green.httpErrors, []);
assert.equal(red.result, "EXPECTED_RED");
assert.equal(red.source.baselineCommit, "9fda57e0");
assert.deepEqual(red.browserErrors, []);
assert.deepEqual(red.httpErrors, []);

function verifyRunSet(data, expectedChecks, expectedScreenshots, expectedDownloads, label) {
  assert.deepEqual(data.runs.map(run => [run.viewport.width, run.viewport.height]), [[1280, 800], [834, 1112]], label + " viewport set");
  for (const run of data.runs) {
    assert.equal(run.checks.length, expectedChecks, label + " check count at " + run.name);
    for (const check of run.checks) assert.equal(check.pass, true, label + " failed check " + check.id);
    assert.equal(run.screenshots.length, expectedScreenshots, label + " screenshot count at " + run.name);
    assert.equal(run.downloads.length, expectedDownloads, label + " download count at " + run.name);
    for (const item of [...run.screenshots, ...run.downloads]) {
      const file = "proof/growth/2026-10-25-n-diagram/browser/" + item.file;
      const bytes = read(h1, file);
      assert.equal(bytes.length, item.bytes, file + " byte count");
      assert.equal(sha256(bytes), item.sha256, file + " SHA-256");
      if (item.width) {
        assert.equal(bytes.toString("ascii", 1, 4), "PNG", file + " format");
        assert.equal(bytes.readUInt32BE(16), item.width, file + " width");
        assert.equal(bytes.readUInt32BE(20), item.height, file + " height");
      }
    }
  }
  pass(label + ": two required viewports, all checks pass, artifacts match committed hashes");
}

verifyRunSet(green, 8, 3, 2, "green browser run");
verifyRunSet(red, 4, 1, 0, "expected-red browser run");

const register = text(h1, "PROFESSIONAL-A-Z-CHECKLIST.md");
const row = register.split(/\r?\n/).find(line => line.startsWith("- [ ] **N-01 Single-line and circuit diagrams**"));
assert.ok(row, "N-01 must remain unticked in the H1 register");
assert.match(row, /State: partial/);
const step = text(h1, "proof/growth/2026-10-25-n-diagram/steps/N-01.md");
assert.match(step, /State after this slice: partial, unticked\./);
pass("N-01 remains partial and unticked in the H1 register and step record");

for (const file of [
  "proof/growth/2026-10-25-n-diagram/browser-runs.log",
  "proof/growth/2026-10-25-n-diagram/h1/server-process.log",
  "proof/growth/2026-10-25-n-diagram/h0/tests-red.log",
  "proof/growth/2026-10-25-n-diagram/h0/tests-green.log",
  "proof/growth/2026-10-25-n-diagram/h0/typecheck.log",
]) read(h1, file);
pass("H1 run record, process record, and H0 logs are present in " + h1);
console.log("Pinned review=" + rev(reviewCommit));
console.log("Pinned H0=" + rev(h0Commit));
console.log("Pinned tablet correction=" + rev(layoutCommit));
console.log("Pinned H1=" + h1);
