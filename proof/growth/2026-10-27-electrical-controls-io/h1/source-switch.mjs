import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

const root = process.cwd();
const pkg = "proof/growth/2026-10-27-electrical-controls-io";
const h0 = execFileSync("git", ["rev-parse", "7e0ec834"], { cwd: root, encoding: "utf8" }).trim();
const baseline = execFileSync("git", ["rev-parse", h0 + "^"], { cwd: root, encoding: "utf8" }).trim();
const files = [
  "src/studio/industries/electrical/ElectricalDraftPanel.tsx",
  "src/studio/industries/electrical/ElectricalDraftResult.tsx",
  "src/studio/industries/electrical/electricalForm.ts",
  "src/studio/industries/electrical/electricalIssueText.ts",
];
const mode = process.argv[2];
assert.ok(["baseline", "h0"].includes(mode), "Usage: node source-switch.mjs baseline|h0");
const head = execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim();
assert.equal(head, h0, "Source switch must stay pinned to N-09 H0");
const digest = bytes => createHash("sha256").update(bytes).digest("hex");
const blob = (commit, path) => execFileSync("git", ["show", commit + ":" + path], { cwd: root, maxBuffer: 32 * 1024 * 1024 });
const expectedCurrent = mode === "baseline" ? h0 : baseline;
const target = mode === "baseline" ? baseline : h0;
const beforeFiles = [];
for (const path of files) {
  const actual = readFileSync(resolve(root, path));
  const expected = blob(expectedCurrent, path);
  assert.equal(actual.toString("utf8").replace(/\r\n/g, "\n"), expected.toString("utf8").replace(/\r\n/g, "\n"), `${path} does not match ${expectedCurrent}`);
  beforeFiles.push({ path, workingSha256: digest(actual), gitBlobSha256: digest(expected) });
}
if (mode === "baseline") for (const path of files) writeFileSync(resolve(root, path), blob(baseline, path));
else for (const path of files) writeFileSync(resolve(root, path), blob(h0, path));
const afterFiles = files.map(path => {
  const actual = readFileSync(resolve(root, path));
  const expected = blob(target, path);
  assert.equal(actual.toString("utf8").replace(/\r\n/g, "\n"), expected.toString("utf8").replace(/\r\n/g, "\n"), `Post-switch source mismatch for ${path}`);
  return { path, workingSha256: digest(actual), gitBlobSha256: digest(expected), matchesTargetBlob: true };
});
const output = resolve(root, pkg, "h1/source-switch-" + mode + ".json");
assert.equal(existsSync(output), false, "Refusing to overwrite a source-switch receipt");
mkdirSync(dirname(output), { recursive: true });
writeFileSync(output, JSON.stringify({
  schema: "xray.n09-source-switch/v1",
  mode,
  headCommit: head,
  sourceBlobCommit: target,
  previousBlobCommit: expectedCurrent,
  startedAt: new Date().toISOString(),
  files: afterFiles,
  beforeFiles,
  note: "Only the four explicitly listed N-09 application source files were switched. HEAD, other paths and untracked test modules were left in place; the parent version no longer imports the new modules."
}, null, 2) + "\n", "utf8");
console.log(JSON.stringify({ mode, head, sourceBlobCommit: target, files: afterFiles.length, output }, null, 2));