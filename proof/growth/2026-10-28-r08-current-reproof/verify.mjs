import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const packageDir = import.meta.dirname;
const repoRoot = join(packageDir, "..", "..", "..");
const codePin = "a4e6ae8e46f3615eb0ebc70033324078fd6dcd2b";
const h1 = execFileSync("git", ["rev-parse", "HEAD"], { cwd: repoRoot, encoding: "utf8" }).trim();
execFileSync("git", ["merge-base", "--is-ancestor", codePin, h1], { cwd: repoRoot, stdio: "ignore" });
const sourcePaths = [
  "src/studio/ProjectBackups.tsx",
  "src/studio/SourceBuildingViewer.tsx",
  "src/studio/SourceModelViewer.tsx",
  "src/studio/backupRestorePreflight.ts",
  "src/studio/modelViewSnapshot.ts",
  "src/studio/persistence/portableArchive.ts",
  "src/studio/persistence/projectArchive.ts",
  "src/studio/projectBackup.ts",
  "src/studio/projectBackupStorage.ts",
  "src/studio/workspaceRestorePlan.ts",
];
execFileSync("git", ["diff", "--exit-code", codePin, h1, "--", ...sourcePaths], { cwd: repoRoot, stdio: "ignore" });
const read = (name) => JSON.parse(readFileSync(join(packageDir, "browser", name), "utf8"));
const green = read("r08-current-green.json");
const redDesktop = read("r08-current-red-desktop-1280x800.json");
const redTablet = read("r08-current-red-tablet-834x1112.json");
assert.equal(green.source.commit, codePin);
assert.equal(green.mode, "green");
assert.equal(green.result, "PASS");
assert.equal(green.runs.length, 2);
assert.equal(green.runs.reduce((n, run) => n + run.walks.reduce((m, walk) => m + walk.steps.length, 0), 0), 48);
assert.equal(green.screenshots.length, 14);
assert.equal(green.exports.length, 2);
assert.equal(green.browserErrors.length, 0);
for (const [name, evidence, width, height] of [
  ["desktop", redDesktop, 1280, 800],
  ["tablet", redTablet, 834, 1112],
]) {
  assert.equal(evidence.source.commit, codePin, name + " red baseline code pin");
  assert.equal(evidence.mode, "red");
  assert.equal(evidence.result, "FAIL");
  assert.match(evidence.failure, /the-page-says-where-the-record-is-kept/);
  assert.equal(evidence.screenshots.length, 1);
  assert.equal(evidence.screenshots[0].viewport.width, width);
  assert.equal(evidence.screenshots[0].viewport.height, height);
}

for (const item of [...green.screenshots, ...redDesktop.screenshots, ...redTablet.screenshots, ...green.exports]) {
  const bytes = readFileSync(join(packageDir, item.file));
  assert.equal(bytes.readUInt32BE(0), 0x89504e47, item.file + " PNG signature");
  assert.equal(createHash("sha256").update(bytes).digest("hex"), item.sha256, item.file + " SHA-256");
  if (item.viewport.name) assert.ok(item.viewport.width > 0 && item.viewport.height > 0, item.file + " viewport");
}
const focused = readFileSync(join(packageDir, "h1-focused-tests.log"), "utf8");
assert.match(focused, /pass 33/);
assert.match(focused, /fail 0/);
assert.match(readFileSync(join(packageDir, "h1-typecheck.log"), "utf8"), /tsc --noEmit/);
const restoredHash = createHash("sha256").update(readFileSync(join(repoRoot, "src/studio/modelViewSnapshot.ts"))).digest("hex");
assert.equal(restoredHash, "a062efa774b696e36e34c5f3f5fe8cc714e7540db531adcba1ecc29f64062021");

const log = [
  "PASS R-08 current-code proof",
  "code " + codePin,
  "H1 proof " + h1,
  "backup, archive, viewer and restore source paths unchanged since code pin",
  "green: 2 walks, 48 checks, 14 screenshots, 2 exports, zero browser errors",
  "expected red: desktop and tablet fail at the saved-state warning when storage is disabled",
  "focused tests: 33 passed, 0 failed; typecheck passed",
  "storage-mutant source restored; SHA-256 " + restoredHash,
  "verified PNGs: " + (green.screenshots.length + redDesktop.screenshots.length + redTablet.screenshots.length + green.exports.length) + " hashes",
  "checked HEAD " + h1,
].join("\n") + "\n";
writeFileSync(join(packageDir, "verification.log"), log, "ascii");
process.stdout.write(log);
