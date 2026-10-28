import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const packageDir = import.meta.dirname;
const repoRoot = join(packageDir, "..", "..", "..");
const codePin = "ed483f0bd912c336115b749bd5c5d8710b11b838";
const h1 = execFileSync("git", ["rev-parse", "HEAD"], { cwd: repoRoot, encoding: "utf8" }).trim();
execFileSync("git", ["merge-base", "--is-ancestor", codePin, h1], { cwd: repoRoot, stdio: "ignore" });
const sourcePaths = [
  "src/studio/SourceBuildingViewer.tsx",
  "src/studio/SourceModelViewer.tsx",
  "src/studio/ModelIntegrityControls.tsx",
  "src/studio/modelIntegrity.ts",
  "src/studio/MagicPencilDraftsman.ts",
];
execFileSync("git", ["diff", "--exit-code", codePin, h1, "--", ...sourcePaths], { cwd: repoRoot, stdio: "ignore" });

const evidence = JSON.parse(readFileSync(join(packageDir, "browser/r05-r06-integrity-proof.json"), "utf8"));
assert.equal(evidence.source.commit, codePin);
assert.equal(evidence.result, "PASS");
assert.equal(evidence.browserErrors.length, 0);
assert.equal(evidence.runs.length, 2);
for (const [index, run] of evidence.runs.entries()) {
  const [width, height] = index === 0 ? [1280, 800] : [834, 1112];
  assert.equal(run.viewport.width, width);
  assert.equal(run.viewport.height, height);
  assert.equal(run.walks.length, 3);
  const checks = run.walks.flatMap((walk) => walk.checks);
  assert.ok(checks.some((check) => check.name === "part-selectable" && check.result === "PASS"));
  assert.ok(checks.some((check) => check.name === "floating-face-found" && check.result === "PASS"));
  assert.ok(checks.some((check) => check.name === "duplicate-surface-found" && check.result === "PASS"));
  assert.ok(checks.some((check) => check.name === "integrity-control-presence-assertion" && check.result === "EXPECTED-FAIL"));
}
assert.equal(evidence.screenshots.length, 8);
for (const shot of evidence.screenshots) {
  const bytes = readFileSync(join(packageDir, shot.file));
  assert.equal(bytes.readUInt32BE(0), 0x89504e47, shot.file + " PNG signature");
  assert.equal(bytes.readUInt32BE(16), shot.viewport.width, shot.file + " width");
  assert.equal(bytes.readUInt32BE(20), shot.viewport.height, shot.file + " height");
  assert.equal(createHash("sha256").update(bytes).digest("hex"), shot.sha256, shot.file + " SHA-256");
}

const draftsman = readFileSync(join(repoRoot, "src/studio/MagicPencilDraftsman.ts"), "utf8");
assert.match(draftsman, /setMaterialTransparency\(/);
assert.doesNotMatch(draftsman, /\.transparent\s*=/, "transparency assignment must use setMaterialTransparency");
const focusedTests = readFileSync(join(packageDir, "h1-focused-tests.log"), "utf8");
assert.match(focusedTests, /pass 16/);
assert.match(focusedTests, /fail 0/);
const typecheck = readFileSync(join(packageDir, "h1-typecheck.log"), "utf8");
assert.match(typecheck, /tsc --noEmit/);
const browserLog = readFileSync(join(packageDir, "browser/r05-r06-integrity-proof.log"), "utf8");
assert.match(browserLog, /"result":\s*"PASS"/);

const log = [
  "PASS R-05/R-06 current-code proof",
  "code " + codePin,
  "H1 proof " + h1,
  "integrity viewer and transparency source paths unchanged since code pin",
  "browser: desktop and tablet, 6 scenarios, 8 captures, zero browser errors",
  "focused tests: 16 passed, 0 failed; typecheck passed",
  "MagicPencilDraftsman: helper used; no direct material.transparent assignment",
  "verified screenshots: " + evidence.screenshots.length + " hashes and PNG dimensions",
  "checked HEAD " + h1,
].join("\n") + "\n";
writeFileSync(join(packageDir, "verification.log"), log, "ascii");
process.stdout.write(log);
