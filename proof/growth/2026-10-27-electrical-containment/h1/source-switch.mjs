import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

const root = process.cwd();
const h0 = "2b30fa6acd9508316274839f228ce84ea260fbbe";
const baseline = "0d0c15afec66e5611d6c33658c6802325477475b";
const files = [
  "src/studio/industries/IndustryDraftHost.tsx",
  "src/studio/industries/IndustryDraftWorkbench.tsx",
  "src/studio/industries/draftPanel.ts",
  "src/studio/industries/electrical/ElectricalDraftPanel.tsx",
  "src/studio/industries/electrical/ElectricalDraftResult.tsx",
  "src/studio/industries/electrical/containmentRoute.ts",
  "src/studio/industries/electrical/electricalForm.ts",
  "src/studio/industries/quantity-surveying/QsMeasuredGeometryScope.tsx",
];
const mode = process.argv[2];
if (!["baseline", "h0"].includes(mode)) throw new Error("Usage: node source-switch.mjs baseline|h0");
const head = execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim();
if (head !== h0) throw new Error("Unexpected HEAD " + head + "; expected pinned H0 " + h0);
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
const blob = (commit, path) => execFileSync("git", ["show", commit + ":" + path], { cwd: root, maxBuffer: 32 * 1024 * 1024 });
const currentExpected = mode === "baseline" ? h0 : baseline;
const target = mode === "baseline" ? baseline : h0;
const before = [];
for (const path of files) {
  const actual = readFileSync(resolve(root, path));
  const expected = blob(currentExpected, path);
  if (actual.toString("utf8").replace(/\r\n/g, "\n") !== expected.toString("utf8").replace(/\r\n/g, "\n")) throw new Error("Refusing " + mode + " switch: " + path + " does not match " + currentExpected);
  before.push({ path, workingSha256: digest(actual), gitBlobSha256: digest(expected) });
}
if (mode === "baseline") {
  for (const path of files) writeFileSync(resolve(root, path), blob(baseline, path));
} else {
  for (const path of files) writeFileSync(resolve(root, path), blob(h0, path));
}
const after = files.map((path) => {
  const actual = readFileSync(resolve(root, path));
  const expected = blob(target, path);
  if (actual.toString("utf8").replace(/\r\n/g, "\n") !== expected.toString("utf8").replace(/\r\n/g, "\n")) throw new Error("Post-switch blob mismatch for " + path);
  return { path, workingSha256: digest(actual), gitBlobSha256: digest(expected), matchesTargetBlob: true };
});
const receipt = {
  schema: "xray.n08-source-switch/v1",
  mode,
  headCommit: head,
  sourceBlobCommit: target,
  previousBlobCommit: currentExpected,
  startedAt: new Date().toISOString(),
  files: after,
  beforeFiles: before,
  note: "Only the eight explicitly listed H0-touched files were switched; all other paths and HEAD were left as they were.",
};
const output = resolve(root, "proof/growth/2026-10-27-electrical-containment/h1/source-switch-" + mode + "-r8.json");
mkdirSync(dirname(output), { recursive: true });
writeFileSync(output, JSON.stringify(receipt, null, 2) + "\n", "utf8");
console.log(JSON.stringify({ mode, head, sourceBlobCommit: target, files: after.length, output }, null, 2));
