// Runs the final src/studio/hideShowEffects.test.ts against the four source files AS THEY WERE before the fixes (git show 094598cf5:<file>), then puts the fixed files back byte for byte.
//   node red-before-fix.mjs     writes ../evidence/h0-red-before-fix.txt (ASCII only)
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..", "..", "..", "..");
const BEFORE = "094598cf5334a49474f0824b203bad96e8b3cc03";
const FILES = ["src/studio/architect/useDesignConfirmation.tsx", "src/studio/TakeoffTransferPanel.tsx", "src/studio/persistence/ProjectPortableArchive.tsx", "src/studio/assistant/NccLibraryPanel.tsx"];
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const saved = new Map(FILES.map((f) => [f, readFileSync(join(root, f))]));
let output;
try {
  for (const f of FILES) writeFileSync(join(root, f), execFileSync("git", ["show", `${BEFORE}:${f}`], { cwd: root, maxBuffer: 1 << 26 }));
  const diffNow = execFileSync("git", ["diff", "--stat", BEFORE, "--", ...FILES], { cwd: root, encoding: "utf8" }).trim();
  const r = spawnSync(process.execPath, ["--experimental-strip-types", "--test", "src/studio/hideShowEffects.test.ts"], { cwd: root, encoding: "utf8", maxBuffer: 1 << 26 });
  output = `# hideShowEffects.test.ts against the four source files as they were at ${BEFORE} (before the fixes)\n# git diff --stat ${BEFORE.slice(0, 9)} -- <the four files> while it ran: ${diffNow === "" ? "empty (they are the unfixed files)" : diffNow}\n# node ${process.version}\n${r.stdout}${r.stderr}`;
} finally {
  for (const [f, bytes] of saved) writeFileSync(join(root, f), bytes);
}
const restored = FILES.every((f) => sha(readFileSync(join(root, f))) === sha(saved.get(f)));
// ASCII only: strip colour codes, name the runner's symbols.
const ascii = output.replace(/\u001b\[[0-9;]*m/g, "")
  .replaceAll(String.fromCharCode(0x2714), "ok").replaceAll(String.fromCharCode(0x2716), "FAIL").replaceAll(String.fromCharCode(0x2139), "i").replaceAll(String.fromCharCode(0x25B6), ">")
  .replace(/[^\x09\x0A\x0D\x20-\x7E]/g, "?");
writeFileSync(join(import.meta.dirname, "..", "evidence", "h0-red-before-fix.txt"), ascii + `\n# the four fixed files were put back byte for byte: ${restored}\n`);
console.log(restored ? "written; restored" : "NOT RESTORED");
process.exitCode = restored ? 0 : 1;
