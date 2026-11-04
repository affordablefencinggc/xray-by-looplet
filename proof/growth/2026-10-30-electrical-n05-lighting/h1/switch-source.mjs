import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

const root = process.cwd();
const pkg = resolve(root, "proof/growth/2026-10-30-electrical-n05-lighting");
const branch = "feature/electrical-n05-lighting-reproof";
const baseline = "7ffa125d3ef542b6fa724e1fe6419f0ed91a7561";
const feature = "2f6e58023edc0aaf96ef9d1e0f85fe0367d6847f";
const files = [
  "src/studio/industries/electrical/ElectricalDraftPanel.tsx",
  "src/studio/industries/electrical/ElectricalDraftResult.tsx",
  "src/studio/industries/electrical/electricalForm.ts",
  "src/studio/industries/electrical/electricalIssueText.ts",
  "src/studio/industries/electrical/lightingCheck.ts",
];
const mode = process.argv[2];
assert.ok(mode === "baseline" || mode === "current", "Usage: node switch-source.mjs baseline|current");
const suffix = process.argv[3] || "r1";
assert.match(suffix, /^[a-z0-9-]+$/);
assert.equal(execFileSync("git", ["branch", "--show-current"], { cwd: root, encoding: "utf8" }).trim(), branch);
const proofBranchHead = execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim();
execFileSync("git", ["merge-base", "--is-ancestor", feature, proofBranchHead], { cwd: root });
const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const bytesAt = (commit, path) => execFileSync("git", ["show", commit + ":" + path], { cwd: root, maxBuffer: 16 * 1024 * 1024 });
const target = mode === "baseline" ? baseline : feature;
const expectedBefore = mode === "baseline" ? feature : baseline;
const before = [];
for (const path of files) {
  const actual = readFileSync(resolve(root, path));
  const expected = bytesAt(expectedBefore, path);
  assert.equal(actual.toString("utf8"), expected.toString("utf8"), path + " does not match expected pre-switch source " + expectedBefore);
  before.push({ path, sha256: sha(actual) });
}
for (const path of files) writeFileSync(resolve(root, path), bytesAt(target, path));
const after = files.map(path => {
  const actual = readFileSync(resolve(root, path));
  const expected = bytesAt(target, path);
  assert.equal(actual.toString("utf8"), expected.toString("utf8"), "post-switch source mismatch for " + path);
  return { path, sha256: sha(actual), sourceBlobSha256: sha(expected), matches: true };
});
const output = resolve(pkg, "h1/source-switch-" + mode + "-" + suffix + ".json");
assert.equal(existsSync(output), false, "Refusing to overwrite " + output);
mkdirSync(dirname(output), { recursive: true });
writeFileSync(output, JSON.stringify({
  schema: "xray.electrical.n05-source-switch/v1",
  mode,
  branch,
  proofBranchHead,
  featureCommit: feature,
  expectedRedBaseline: baseline,
  sourceBeforeCommit: expectedBefore,
  sourceAfterCommit: target,
  startedAt: new Date().toISOString(),
  changedTrackedPathsFromFeatureCommit: mode === "baseline" ? files : [],
  before,
  after,
  note: mode === "baseline"
    ? "For expected-red only, the five claimed lighting panel, result, form, issue, and checker files were copied byte-for-byte from the current integration baseline. The new importer module remains present but is not imported by the baseline panel."
    : "The five lighting panel, result, form, issue, and checker files were restored byte-for-byte to the N-05 feature commit.",
}, null, 2) + "\n", "utf8");
console.log(JSON.stringify({ mode, sourceBeforeCommit: expectedBefore, sourceAfterCommit: target, changed: files, output }, null, 2));
