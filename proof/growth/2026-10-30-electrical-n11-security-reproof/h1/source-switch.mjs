import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmdirSync, unlinkSync, writeFileSync } from "node:fs";
import { basename, resolve } from "node:path";

const root = process.cwd();
const proofRoot = "proof/growth/2026-10-30-electrical-n11-security-reproof";
const branchExpected = "feature/electrical-n11-security-reproof";
const testedPin = "b614b730c6094de2b12fa9868b89c87b63eecc19";
const reviewPin = "f88ee8aa728dce5b73cf13d181076bf72a5744a8";
const sourceFiles = [
  "src/studio/industries/electrical/CsvImportBox.tsx",
  "src/studio/industries/electrical/ElectricalDraftPanel.tsx",
  "src/studio/industries/electrical/ElectricalDraftResult.tsx",
  "src/studio/industries/electrical/electricalForm.ts",
  "src/studio/industries/electrical/electricalIssueText.ts",
];
const mode = process.argv[2];
const roundIndex = process.argv.indexOf("--round");
const round = roundIndex < 0 ? "r1" : process.argv[roundIndex + 1];
assert.ok(["baseline", "integration"].includes(mode), "Usage: node source-switch.mjs baseline|integration --round <label>");
assert.match(round ?? "", /^[a-z0-9-]+$/);
const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
const branch = git("branch", "--show-current");
const head = git("rev-parse", "HEAD");
assert.equal(branch, branchExpected);
assert.equal(head, testedPin, "N-11 switch is pinned to the integration commit under review");
assert.equal(git("rev-parse", reviewPin), reviewPin);
const hash = bytes => createHash("sha256").update(bytes).digest("hex");
const blob = (commit, path) => execFileSync("git", ["show", `${commit}:${path}`], { cwd: root, maxBuffer: 32 * 1024 * 1024 });
const normalized = bytes => bytes.toString("utf8").replace(/\r\n/g, "\n");
const expectedCurrent = mode === "baseline" ? testedPin : reviewPin;
const target = mode === "baseline" ? reviewPin : testedPin;
const backupDir = resolve(root, proofRoot, `h1/temporary-source-backup-${round}`);
const backupManifest = resolve(backupDir, "manifest.json");
const output = resolve(root, proofRoot, `h1/source-switch-${mode}-${round}.json`);
assert.equal(existsSync(output), false, "Refusing to overwrite a source-switch receipt");

if (mode === "baseline") {
  assert.equal(existsSync(backupDir), false, "Refusing to overwrite a source backup");
  mkdirSync(backupDir);
} else {
  assert.equal(existsSync(backupManifest), true, "Exact source backup is required for restoration");
}

const original = [];
for (const path of sourceFiles) {
  const actual = readFileSync(resolve(root, path));
  assert.equal(normalized(actual), normalized(blob(expectedCurrent, path)), `${path} does not match ${expectedCurrent}`);
  original.push({ path, bytes: actual, sha256: hash(actual) });
}
if (mode === "baseline") {
  const backupEntries = [];
  for (const entry of original) {
    const backupName = basename(entry.path) + ".original-bytes";
    writeFileSync(resolve(backupDir, backupName), entry.bytes, { flag: "wx" });
    backupEntries.push({ path: entry.path, backupName, sha256: entry.sha256, bytes: entry.bytes.length });
  }
  writeFileSync(backupManifest, JSON.stringify({ branch, head, startedAt: new Date().toISOString(), entries: backupEntries }, null, 2) + "\n", { flag: "wx" });
}
const backup = mode === "integration" ? JSON.parse(readFileSync(backupManifest, "utf8")) : null;
if (backup) {
  assert.equal(backup.branch, branch);
  assert.equal(backup.head, head);
  assert.equal(backup.entries.length, sourceFiles.length);
  for (const entry of backup.entries) {
    const saved = readFileSync(resolve(backupDir, entry.backupName));
    assert.equal(hash(saved), entry.sha256, `Saved original changed: ${entry.path}`);
  }
}
for (const path of sourceFiles) {
  const targetBytes = mode === "integration"
    ? readFileSync(resolve(backupDir, backup.entries.find(entry => entry.path === path).backupName))
    : blob(target, path);
  writeFileSync(resolve(root, path), targetBytes);
}
const verified = sourceFiles.map(path => {
  const actual = readFileSync(resolve(root, path));
  const expected = mode === "integration"
    ? readFileSync(resolve(backupDir, backup.entries.find(entry => entry.path === path).backupName))
    : blob(target, path);
  if (mode === "integration") assert.equal(hash(actual), hash(expected), `Restoration is not byte-for-byte: ${path}`);
  else assert.equal(normalized(actual), normalized(expected), `Baseline switch mismatch: ${path}`);
  return { path, workingSha256: hash(actual), expectedSha256: hash(expected), exactBytesMatch: hash(actual) === hash(expected) };
});
if (mode === "integration") {
  for (const entry of backup.entries) unlinkSync(resolve(backupDir, entry.backupName));
  unlinkSync(backupManifest);
  rmdirSync(backupDir);
  for (const path of sourceFiles) assert.equal(normalized(readFileSync(resolve(root, path))), normalized(blob(testedPin, path)));
}
writeFileSync(output, JSON.stringify({
  schema: "xray.n11-current-integration-source-switch/v1",
  mode,
  branch,
  headCommit: head,
  integrationPin: testedPin,
  reviewBaselinePin: reviewPin,
  sourceBlobCommit: target,
  previousBlobCommit: expectedCurrent,
  startedAt: new Date().toISOString(),
  files: verified,
  note: mode === "baseline"
    ? "For the expected-red browser run only, the five claimed UI/form modules were switched to review-parent source. Their exact original worktree bytes were backed up outside the commit and are restored byte-for-byte after the red run. Schedule/importer modules, HEAD, and other files are unchanged."
    : "The five claimed UI/form modules were restored byte-for-byte from the temporary exact-byte backup, verified against their saved SHA-256 hashes, and the backup was removed. Their contents match the integration commit after restoration."
}, null, 2) + "\n", { flag: "wx" });
console.log(JSON.stringify({ mode, branch, head, sourceBlobCommit: target, files: verified.length, byteExactRestore: mode === "integration", output }, null, 2));

