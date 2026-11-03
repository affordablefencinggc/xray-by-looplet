import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const root = process.cwd();
const packageRoot = resolve(root, "proof/growth/2026-10-30-electrical-n06-current-reproof/h3");
const integration = "fc71102a1374439e231b718ada88f31e5c488af6";
const h0 = "3c9e49a9352755fe6ac264591467a4252a971e13";
const branch = "feature/electrical-n06-current-reproof";
const tempRoot = resolve(root, ".tmp-electrical-n06-h3/source-switch-attempt2");
const statePath = join(tempRoot, "source-state.json");
const files = [
  "src/studio/industries/electrical/ElectricalDraftPanel.tsx",
  "src/studio/industries/electrical/ElectricalDraftResult.tsx",
  "src/studio/industries/electrical/earthingCheck.ts",
  "src/studio/industries/electrical/electricalForm.ts",
  "src/studio/industries/electrical/electricalIssueText.ts",
];
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const git = (args, options = {}) => execFileSync("git", args, { cwd: root, ...options });
const mode = process.argv[2];
assert.equal(git(["branch", "--show-current"], { encoding: "utf8" }).trim(), branch);

if (mode === "install") {
  const head = git(["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
  git(["merge-base", "--is-ancestor", integration, head]);
  git(["merge-base", "--is-ancestor", h0, head]);
  const dirty = git(["status", "--porcelain", "--", ...files], { encoding: "utf8" }).trim();
  assert.equal(dirty, "", "refuse to replace edited source files");
  mkdirSync(tempRoot, { recursive: true });
  const entries = [];
  for (const path of files) {
    const current = readFileSync(resolve(root, path));
    const baseline = git(["show", `${integration}:${path}`]);
    assert.notDeepEqual(current, baseline, `expected N-06 code delta in ${path}`);
    const backup = join(tempRoot, path.replaceAll("/", "__"));
    writeFileSync(backup, current);
    writeFileSync(resolve(root, path), baseline);
    entries.push({ path, backup, currentBytes: current.length, currentSha256: sha256(current), baselineBytes: baseline.length, baselineSha256: sha256(baseline) });
  }
  const state = { schema: "xray.n06-source-switch/v1", branch, branchHead: head, integration, h0, tempRoot, entries };
  writeFileSync(statePath, JSON.stringify(state, null, 2) + "\n", "ascii");
  writeFileSync(resolve(packageRoot, "source-switch-baseline-attempt2.json"), JSON.stringify(state, null, 2) + "\n", "ascii");
  console.log(JSON.stringify({ result: "BASELINE INSTALLED", branchHead: head, integration, files: entries.map(({ path, currentSha256, baselineSha256 }) => ({ path, currentSha256, baselineSha256 })) }, null, 2));
} else if (mode === "restore") {
  const state = JSON.parse(readFileSync(statePath, "utf8"));
  assert.equal(state.branch, branch);
  assert.equal(state.integration, integration);
  for (const entry of state.entries) {
    const path = resolve(root, entry.path);
    const current = readFileSync(path);
    assert.equal(sha256(current), entry.baselineSha256, `baseline source changed during red run: ${entry.path}`);
    const original = readFileSync(entry.backup);
    assert.equal(original.length, entry.currentBytes);
    assert.equal(sha256(original), entry.currentSha256);
    writeFileSync(path, original);
    const restored = readFileSync(path);
    assert.equal(sha256(restored), entry.currentSha256, `source restore mismatch: ${entry.path}`);
  }
  const report = { schema: "xray.n06-source-restore/v1", branch, branchHead: state.branchHead, integration, restoredByteForByte: true, files: state.entries.map(({ path, currentBytes, currentSha256, baselineSha256 }) => ({ path, currentBytes, currentSha256, baselineSha256, restored: true })) };
  writeFileSync(resolve(packageRoot, "source-restore-attempt2.json"), JSON.stringify(report, null, 2) + "\n", "ascii");
  console.log(JSON.stringify({ result: "SOURCE RESTORED BYTE-FOR-BYTE", branch, files: report.files.length }, null, 2));
} else {
  throw new Error("Usage: node source-switch.mjs install|restore");
}
