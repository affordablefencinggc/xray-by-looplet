import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { execFileSync } from "node:child_process";

const root = process.cwd();
const packageRoot = "proof/growth/2026-10-30-electrical-n13-reproof";
const h0 = execFileSync("git", ["rev-parse", "cc3e40ed7a9fc4be721f6495d37b63e5faa476b5"], { cwd: root, encoding: "utf8" }).trim();
const review = execFileSync("git", ["rev-parse", "5a929941"], { cwd: root, encoding: "utf8" }).trim();
const files = [
  "src/studio/industries/electrical/ElectricalDraftPanel.tsx",
  "src/studio/industries/electrical/ElectricalDraftResult.tsx",
  "src/studio/industries/electrical/electricalForm.ts",
  "src/studio/industries/electrical/electricalIssueText.ts",
  "src/studio/industries/industryDrafts.css",
];
const mode = process.argv[2];
assert.ok(["baseline", "h0"].includes(mode), "Usage: node source-switch.mjs baseline|h0");
const suffixIndex = process.argv.indexOf("--suffix");
const suffix = suffixIndex < 0 ? "" : process.argv[suffixIndex + 1];
assert.ok(!suffix || /^[a-z0-9-]+$/.test(suffix), "Source-switch suffix must be lowercase letters, numbers or hyphens");
assert.equal(execFileSync("git", ["merge-base", "--is-ancestor", h0, "HEAD"], { cwd: root, encoding: "utf8" }).trim(), "", "Pinned integration code must be an ancestor of the proof branch");
assert.equal(execFileSync("git", ["branch", "--show-current"], { cwd: root, encoding: "utf8" }).trim(), "feature/electrical-n13-instrumentation-loop");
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
  assert.equal(actual.toString("utf8").replace(/\r\n/g, "\n"), expected.toString("utf8").replace(/\r\n/g, "\n"), `${path} did not switch to ${target}`);
  return { path, workingSha256: digest(actual), gitBlobSha256: digest(expected), matchesTargetBlob: true };
});
const output = resolve(root, packageRoot, `h1/source-switch-${mode}${suffix ? `-${suffix}` : ""}.json`);
assert.equal(existsSync(output), false, "Refusing to overwrite a source-switch receipt");
mkdirSync(resolve(root, packageRoot, "h1"), { recursive: true });
writeFileSync(output, JSON.stringify({
  schema: "xray.n13-source-switch/v1",
  mode,
  branch: "feature/electrical-n13-instrumentation-loop",
  headCommit: h0,
  reviewCommit: review,
  h0Commit: "71bda4aa266e38a0a691aced7b44542b66ecdde4",
  sourceBlobCommit: target,
  previousBlobCommit: expectedCurrent,
  startedAt: new Date().toISOString(),
  files: switchedFiles,
  beforeFiles,
  note: "The shared electrical panel, result, form and issue-text files plus industry styles are switched for the expected-red run. New N-13 schedule modules remain committed at H0 but are unreferenced by these review-baseline files. The branch HEAD did not move.",
}, null, 2) + "\n", "utf8");
console.log(JSON.stringify({ mode, headCommit: h0, sourceBlobCommit: target, files: files.length, output }, null, 2));


