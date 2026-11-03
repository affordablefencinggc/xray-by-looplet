import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

const root = process.cwd();
const proofRoot = "proof/growth/2026-10-30-electrical-n11-security-reproof";
const branchExpected = "feature/electrical-n11-security-schedule";
const testedPin = "2afdefae51ec4ae9968b7d6c44fdd903b9d08480";
const reviewPin = "f88ee8aa728dce5b73cf13d181076bf72a5744a8";
const files = [
  "src/studio/industries/electrical/CsvImportBox.tsx",
  "src/studio/industries/electrical/ElectricalDraftPanel.tsx",
  "src/studio/industries/electrical/ElectricalDraftResult.tsx",
  "src/studio/industries/electrical/electricalForm.ts",
  "src/studio/industries/electrical/electricalIssueText.ts",
];
const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
const branch = git("branch", "--show-current");
const head = git("rev-parse", "HEAD");
assert.equal(branch, branchExpected);
assert.equal(head, testedPin);
for (const ancestor of ["7683fbe5", testedPin]) {
  execFileSync("git", ["merge-base", "--is-ancestor", ancestor, "HEAD"], { cwd: root, stdio: "ignore" });
}
const hash = bytes => createHash("sha256").update(bytes).digest("hex");
const blob = (commit, path) => execFileSync("git", ["show", commit + ":" + path], { cwd: root, maxBuffer: 32 * 1024 * 1024 });
const normalize = bytes => bytes.toString("utf8").replace(/\r\n/g, "\n");
const mode = process.argv[2];
assert.ok(mode === "baseline" || mode === "current", "Usage: node switch-source-wave31.mjs baseline|current <suffix>");
const suffix = process.argv[3] || "r1";
assert.match(suffix, /^[a-z0-9-]+$/);
const sourceBefore = mode === "baseline" ? testedPin : reviewPin;
const sourceAfter = mode === "baseline" ? reviewPin : testedPin;
const before = [];
for (const path of files) {
  const bytes = readFileSync(resolve(root, path));
  assert.equal(normalize(bytes), normalize(blob(sourceBefore, path)), path + " does not match expected pre-switch source");
  before.push({ path, bytes: bytes.length, sha256: hash(bytes) });
}
for (const path of files) writeFileSync(resolve(root, path), blob(sourceAfter, path));
const after = files.map(path => {
  const bytes = readFileSync(resolve(root, path));
  assert.equal(normalize(bytes), normalize(blob(sourceAfter, path)), path + " did not switch to " + sourceAfter);
  return { path, bytes: bytes.length, sha256: hash(bytes), blobCommit: sourceAfter };
});
const output = resolve(root, proofRoot, "h3/source-switch-" + mode + "-wave31-" + suffix + ".json");
assert.equal(existsSync(output), false, "Refusing to overwrite " + output);
mkdirSync(dirname(output), { recursive: true });
const receipt = {
  schema: "xray.n11-source-switch-wave31/v1",
  mode, branch, headCommit: head, testedIntegrationPin: testedPin,
  reviewBaselinePin: reviewPin, sourceBeforeCommit: sourceBefore, sourceAfterCommit: sourceAfter,
  filesBefore: before, filesAfter: after,
  note: mode === "baseline"
    ? "For expected-red only, five UI/form modules are sourced from the historical pre-N-11 baseline; application HEAD and all other tracked files stay at the tested wave 31 commit. Restore them byte-for-byte from the tested commit immediately after red."
    : "The same five UI/form modules are restored byte-for-byte from the tested wave 31 commit. No source change is committed."
};
writeFileSync(output, JSON.stringify(receipt, null, 2) + "\n", "utf8");
console.log(JSON.stringify({ mode, branch, head, sourceAfterCommit: sourceAfter, files: files.length, output }, null, 2));