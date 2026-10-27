import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

const root = process.cwd();
const packagePath = "proof/growth/2026-10-27-electrical-security";
const h0 = "68b72bd5";
const review = "f88ee8aa";
const files = [
  "src/studio/industries/electrical/CsvImportBox.tsx",
  "src/studio/industries/electrical/ElectricalDraftPanel.tsx",
  "src/studio/industries/electrical/ElectricalDraftResult.tsx",
  "src/studio/industries/electrical/electricalForm.ts",
  "src/studio/industries/electrical/electricalIssueText.ts",
];
const mode = process.argv[2];
assert.ok(["baseline", "h0"].includes(mode), "Usage: node source-switch.mjs baseline|h0");
const head = execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim();
assert.equal(head, execFileSync("git", ["rev-parse", h0], { cwd: root, encoding: "utf8" }).trim(), "Source switch is pinned to final N-11 H0");
const branch = execFileSync("git", ["branch", "--show-current"], { cwd: root, encoding: "utf8" }).trim();
assert.equal(branch, "feature/electrical-security");
const digest = bytes => createHash("sha256").update(bytes).digest("hex");
const blob = (commit, path) => execFileSync("git", ["show", `${commit}:${path}`], { cwd: root, maxBuffer: 32 * 1024 * 1024 });
const expectedCurrent = mode === "baseline" ? h0 : review;
const target = mode === "baseline" ? review : h0;
const beforeFiles = [];
for (const path of files) {
  const actual = readFileSync(resolve(root, path));
  const expected = blob(expectedCurrent, path);
  assert.equal(actual.toString("utf8").replace(/\r\n/g, "\n"), expected.toString("utf8").replace(/\r\n/g, "\n"), `${path} does not match ${expectedCurrent}`);
  beforeFiles.push({ path, workingSha256: digest(actual), expectedGitBlobSha256: digest(expected) });
}
for (const path of files) writeFileSync(resolve(root, path), blob(target, path));
const switchedFiles = files.map(path => {
  const actual = readFileSync(resolve(root, path));
  const expected = blob(target, path);
  assert.equal(actual.toString("utf8").replace(/\r\n/g, "\n"), expected.toString("utf8").replace(/\r\n/g, "\n"), `Post-switch source mismatch for ${path}`);
  return { path, workingSha256: digest(actual), gitBlobSha256: digest(expected), matchesTargetBlob: true };
});
const output = resolve(root, packagePath, `h1/source-switch-${mode}.json`);
assert.equal(existsSync(output), false, "Refusing to overwrite a source-switch receipt");
mkdirSync(dirname(output), { recursive: true });
writeFileSync(output, JSON.stringify({
  schema: "xray.n11-source-switch/v1",
  mode,
  branch,
  headCommit: head,
  reviewCommit: review,
  h0Commit: h0,
  sourceBlobCommit: target,
  previousBlobCommit: expectedCurrent,
  startedAt: new Date().toISOString(),
  files: switchedFiles,
  beforeFiles,
  note: "Only the five explicitly listed form, result, issue-text and CSV box modules were switched. The N-11 schedule and importer files remain present but are unreferenced by the review baseline. Every other path and HEAD stayed unchanged.",
}, null, 2) + "\n", "utf8");
console.log(JSON.stringify({ mode, head, sourceBlobCommit: target, files: switchedFiles.length, output }, null, 2));
