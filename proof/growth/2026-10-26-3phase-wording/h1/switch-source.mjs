import { execFileSync } from "node:child_process";
import { relative, resolve } from "node:path";

const root = process.cwd();
const mode = process.argv[2];
const ref = mode === "baseline"
  ? "fb934c81"
  : mode === "green"
    ? "7a33b92d"
    : null;
if (!ref) throw new Error("Use baseline or green.");
const paths = [
  "src/studio/industries/electrical/circuitBoardJoin.ts",
  "src/studio/industries/electrical/circuitBoardJoin.test.ts",
  "src/studio/industries/electrical/ElectricalDraftResult.tsx",
];
for (const path of paths) {
  const target = resolve(root, path);
  const rel = relative(root, target);
  if (rel.startsWith("..")) throw new Error("Refusing a path outside the clone.");
  execFileSync("git", ["restore", "--source", ref, "--worktree", "--", path], { cwd: root });
}
console.log("Restored " + paths.length + " owned source files from " + ref + " without changing the index.");