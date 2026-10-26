import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(scriptDir, "../../../..");
const mode = process.argv[2];
const commits = {
  baseline: "31af890b",
  current: "HEAD",
};
if (!Object.hasOwn(commits, mode)) throw Error("Usage: node switch-source.mjs baseline|current");
const files = [
  "src/studio/industries/electrical/ElectricalDraftPanel.tsx",
  "src/studio/industries/electrical/ElectricalDraftResult.tsx",
  "src/studio/industries/electrical/electricalForm.ts",
  "src/studio/industries/electrical/protectionCheck.ts",
];
const commit = execFileSync("git", ["rev-parse", commits[mode]], { cwd: repoRoot, encoding: "utf8" }).trim();
for (const file of files) {
  const bytes = execFileSync("git", ["show", commit + ":" + file], { cwd: repoRoot });
  writeFileSync(resolve(repoRoot, file), bytes);
}
console.log(JSON.stringify({ mode, commit, restoredPaths: files }, null, 2));