import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { resolve, relative } from "node:path";

const root = process.cwd();
const ref = process.argv[2] === "baseline" ? "c65a5bcfd8963b149d6ae6c01cefc981be0dd226" : process.argv[2] === "head" ? "HEAD" : null;
if (!ref) throw new Error("Use baseline or head.");
const paths = [
  "src/studio/industries/electrical/ElectricalDraftPanel.tsx",
  "src/studio/industries/electrical/electricalForm.ts",
  "src/studio/industries/industryDrafts.css",
];
for (const path of paths) {
  const target = resolve(root, path);
  const rel = relative(root, target);
  if (rel.startsWith("..")) throw new Error("Refusing a path outside the clone.");
  const bytes = execFileSync("git", ["show", ref + ":" + path], { cwd: root, maxBuffer: 4 * 1024 * 1024 });
  writeFileSync(target, bytes);
}
console.log("Wrote " + paths.length + " owned source files from " + ref + ".");