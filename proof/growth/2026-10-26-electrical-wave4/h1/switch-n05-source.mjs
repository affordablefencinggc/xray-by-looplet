import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "../../../..");
const baseline = "0494c560cca7dcff9f3f2480dd2a5228873955c1";
const h0 = "3ca2f0fb2a4a098cd772455b2f6fc1d09d76c8fb";
const files = [
  "src/studio/industries/electrical/ElectricalDraftPanel.tsx",
  "src/studio/industries/electrical/ElectricalDraftResult.tsx",
  "src/studio/industries/electrical/electricalForm.ts",
  "src/studio/industries/electrical/lightingCheck.ts",
];
const mode = process.argv[2];
if (mode !== "baseline" && mode !== "current") throw Error("Pass baseline or current.");
const revision = mode === "baseline" ? baseline : h0;
const output = (args, options = {}) => execFileSync("git", args, { cwd: root, maxBuffer: 1 << 28, ...options });
const hash = (buffer) => createHash("sha256").update(buffer).digest("hex");
const actual = output(["rev-parse", "--verify", revision + "^{commit}"]).toString().trim();
if ((mode === "baseline" && actual !== baseline) || (mode === "current" && actual !== h0)) {
  throw Error("Expected " + revision + ", found " + actual);
}
for (const file of files) {
  const bytes = output(["show", actual + ":" + file]);
  writeFileSync(resolve(root, file), bytes);
  console.log(mode.toUpperCase() + " " + actual + " " + hash(bytes) + " " + file);
}
const status = output(["status", "--porcelain", "--", ...files]).toString().trim();
if (mode === "current" && status) throw Error("Product source files are not restored to the H0 commit:\n" + status);
console.log("SOURCE_STATUS " + (status || "clean"));