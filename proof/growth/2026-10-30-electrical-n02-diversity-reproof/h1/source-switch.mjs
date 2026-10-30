import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmdirSync, unlinkSync, writeFileSync } from "node:fs";
import { basename, resolve } from "node:path";

const root = process.cwd();
const proofRoot = "proof/growth/2026-10-30-electrical-n02-diversity-reproof";
const currentPin = "b614b730c6094de2b12fa9868b89c87b63eecc19";
const baselinePin = "ceefa8ad2e2aac772324a3aab9861e3401f82d6d";
const branchExpected = "feature/electrical-n02-diversity-reproof";
const sourceFiles = [
  "src/studio/industries/electrical/ElectricalDraftPanel.tsx",
  "src/studio/industries/electrical/ElectricalDraftResult.tsx",
  "src/studio/industries/electrical/CsvImportBox.tsx",
  "src/studio/industries/electrical/LoadScheduleImportBox.tsx",
  "src/studio/industries/electrical/TestResultImportBox.tsx",
  "src/studio/industries/electrical/electricalForm.ts",
  "src/studio/industries/electrical/electricalIssueText.ts",
  "src/studio/industries/electrical/electricalPolicy.ts",
  "src/studio/industries/electrical/loadSchedule.ts",
  "src/studio/industries/electrical/csvTable.ts",
  "src/studio/industries/industryDrafts.css"
];
const mode = process.argv[2];
const roundIndex = process.argv.indexOf("--round");
const round = roundIndex < 0 ? "r1" : process.argv[roundIndex + 1];
assert.ok(["baseline", "integration"].includes(mode));
assert.match(round ?? "", /^[a-z0-9-]+$/);
const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
const branch = git("branch", "--show-current");
const head = git("rev-parse", "HEAD");
assert.equal(branch, branchExpected);
assert.equal(head, currentPin, "Source switch is pinned to the N-02 current-integration branch base");
assert.equal(git("rev-parse", baselinePin), baselinePin);
const hash = bytes => createHash("sha256").update(bytes).digest("hex");
const blob = (commit, path) => execFileSync("git", ["show", `${commit}:${path}`], { cwd: root, maxBuffer: 32 * 1024 * 1024 });
const normalize = bytes => bytes.toString("utf8").replace(/\r\n/g, "\n");
const expectedCurrent = mode === "baseline" ? currentPin : baselinePin;
const target = mode === "baseline" ? baselinePin : currentPin;
const backupDir = resolve(root, proofRoot, `h1/temporary-source-backup-${round}`);
const manifestPath = resolve(backupDir, "manifest.json");
const output = resolve(root, proofRoot, `h1/source-switch-${mode}-${round}.json`);
assert.equal(existsSync(output), false, "Refusing to overwrite a source-switch receipt");
if (mode === "baseline") {
  assert.equal(existsSync(backupDir), false, "Refusing to overwrite a source backup");
  mkdirSync(backupDir);
} else assert.equal(existsSync(manifestPath), true, "Exact source backup is required for restoration");
const original = [];
for (const path of sourceFiles) {
  const actual = readFileSync(resolve(root, path));
  assert.equal(normalize(actual), normalize(blob(expectedCurrent, path)), `${path} does not match ${expectedCurrent}`);
  original.push({ path, bytes: actual, sha256: hash(actual) });
}
if (mode === "baseline") {
  const entries = [];
  for (const entry of original) {
    const backupName = basename(entry.path) + ".original-bytes";
    writeFileSync(resolve(backupDir, backupName), entry.bytes, { flag: "wx" });
    entries.push({ path: entry.path, backupName, sha256: entry.sha256, bytes: entry.bytes.length });
  }
  writeFileSync(manifestPath, JSON.stringify({ branch, head, startedAt: new Date().toISOString(), entries }, null, 2) + "\n", { flag: "wx" });
}
const backup = mode === "integration" ? JSON.parse(readFileSync(manifestPath, "utf8")) : null;
if (backup) {
  assert.equal(backup.branch, branch);
  assert.equal(backup.head, head);
  assert.equal(backup.entries.length, sourceFiles.length);
  for (const entry of backup.entries) assert.equal(hash(readFileSync(resolve(backupDir, entry.backupName))), entry.sha256);
}
for (const path of sourceFiles) {
  const bytes = mode === "integration"
    ? readFileSync(resolve(backupDir, backup.entries.find(entry => entry.path === path).backupName))
    : blob(target, path);
  writeFileSync(resolve(root, path), bytes);
}
const verified = sourceFiles.map(path => {
  const actual = readFileSync(resolve(root, path));
  const expected = mode === "integration" ? readFileSync(resolve(backupDir, backup.entries.find(entry => entry.path === path).backupName)) : blob(target, path);
  if (mode === "integration") assert.equal(hash(actual), hash(expected), `Restoration is not byte-for-byte: ${path}`);
  else assert.equal(normalize(actual), normalize(expected), `Historical baseline switch mismatch: ${path}`);
  return { path, workingSha256: hash(actual), expectedSha256: hash(expected), exactBytesMatch: hash(actual) === hash(expected) };
});
if (mode === "integration") {
  for (const entry of backup.entries) unlinkSync(resolve(backupDir, entry.backupName));
  unlinkSync(manifestPath);
  rmdirSync(backupDir);
  for (const path of sourceFiles) assert.equal(normalize(readFileSync(resolve(root, path))), normalize(blob(currentPin, path)));
}
writeFileSync(output, JSON.stringify({
  schema: "xray.electrical.n02-current-integration-source-switch/v1",
  mode,
  branch,
  headCommit: head,
  integrationPin: currentPin,
  expectedRedBaselinePin: baselinePin,
  sourceBlobCommit: target,
  previousBlobCommit: expectedCurrent,
  startedAt: new Date().toISOString(),
  files: verified,
  byteExactRestore: mode === "integration",
  note: mode === "baseline"
    ? "For the expected-red runs only, seven N-02 calculation and presentation files were switched to the historical N-07 baseline. Exact original integration bytes were backed up. Test files, HEAD, and all other files remain unchanged."
    : "The seven temporarily switched N-02 calculation and presentation files were restored byte-for-byte from the saved integration backup; saved SHA-256 values were verified, the backup was removed, and every file matches the b614 integration blob exactly."
}, null, 2) + "\n", { flag: "wx" });
console.log(JSON.stringify({ mode, branch, head, sourceBlobCommit: target, files: verified.length, byteExactRestore: mode === "integration", output }, null, 2));
