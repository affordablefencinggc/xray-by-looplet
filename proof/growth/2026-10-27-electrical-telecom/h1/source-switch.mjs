import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

const root = process.cwd();
const packagePath = "proof/growth/2026-10-27-electrical-telecom";
const initialH0 = execFileSync("git", ["rev-parse", "e8f205be"], { cwd: root, encoding: "utf8" }).trim();
const displayH0 = execFileSync("git", ["rev-parse", "24333045"], { cwd: root, encoding: "utf8" }).trim();
const h0 = execFileSync("git", ["rev-parse", "f04a118f"], { cwd: root, encoding: "utf8" }).trim();
const review = execFileSync("git", ["rev-parse", "cb536986"], { cwd: root, encoding: "utf8" }).trim();
assert.equal(execFileSync("git", ["rev-parse", `${initialH0}^`], { cwd: root, encoding: "utf8" }).trim(), review, "N-10 review is the browser baseline");
assert.equal(execFileSync("git", ["rev-parse", `${displayH0}^`], { cwd: root, encoding: "utf8" }).trim(), initialH0, "the display follow-up is on top of N-10 H0");
assert.equal(execFileSync("git", ["rev-parse", `${h0}^`], { cwd: root, encoding: "utf8" }).trim(), displayH0, "the layout follow-up is on top of the display follow-up");

const files = [
  "src/studio/industries/electrical/ElectricalDraftPanel.tsx",
  "src/studio/industries/electrical/ElectricalDraftResult.tsx",
  "src/studio/industries/electrical/electricalForm.ts",
  "src/studio/industries/electrical/electricalIssueText.ts",
  "src/studio/industries/industryDrafts.css",
];
const mode = process.argv[2];
assert.ok(["baseline", "h0"].includes(mode), "Usage: node source-switch.mjs baseline|h0");
const head = execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim();
assert.equal(head, h0, "Source switch must remain pinned to the final N-10 H0 tip");
const digest = bytes => createHash("sha256").update(bytes).digest("hex");
const blob = (commit, path) => execFileSync("git", ["show", `${commit}:${path}`], { cwd: root, maxBuffer: 32 * 1024 * 1024 });
const expectedCurrent = mode === "baseline" ? h0 : review;
const target = mode === "baseline" ? review : h0;
const beforeFiles = [];
for (const path of files) {
  const actual = readFileSync(resolve(root, path));
  const expected = blob(expectedCurrent, path);
  assert.equal(actual.toString("utf8").replace(/\r\n/g, "\n"), expected.toString("utf8").replace(/\r\n/g, "\n"), `${path} does not match ${expectedCurrent}`);
  beforeFiles.push({ path, workingSha256: digest(actual), gitBlobSha256: digest(expected) });
}
for (const path of files) writeFileSync(resolve(root, path), blob(target, path));
const afterFiles = files.map(path => {
  const actual = readFileSync(resolve(root, path));
  const expected = blob(target, path);
  assert.equal(actual.toString("utf8").replace(/\r\n/g, "\n"), expected.toString("utf8").replace(/\r\n/g, "\n"), `Post-switch source mismatch for ${path}`);
  return { path, workingSha256: digest(actual), gitBlobSha256: digest(expected), matchesTargetBlob: true };
});
const output = resolve(root, packagePath, "h1/source-switch-" + mode + "-f04a118.json");
assert.equal(existsSync(output), false, "Refusing to overwrite a source-switch receipt");
mkdirSync(dirname(output), { recursive: true });
writeFileSync(output, JSON.stringify({
  schema: "xray.n10-source-switch/v2",
  mode,
  headCommit: head,
  reviewCommit: review,
  initialH0Commit: initialH0,
  displayH0Commit: displayH0,
  sourceBlobCommit: target,
  previousBlobCommit: expectedCurrent,
  startedAt: new Date().toISOString(),
  files: afterFiles,
  beforeFiles,
  note: "Only the four explicitly listed electrical form and result files plus the shared industry worksheet layout stylesheet were switched. The N-10 schedule and importer modules remain present but are not imported by the reviewed baseline form; HEAD and every other path stay unchanged.",
}, null, 2) + "\n", "utf8");
console.log(JSON.stringify({ mode, head, sourceBlobCommit: target, files: afterFiles.length, output }, null, 2));
