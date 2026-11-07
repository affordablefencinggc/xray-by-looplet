// Unit-level expected-red runs for the assistant-tab fix (wk-b12, 2026-11-07). Each break is one line in projectRecycleBin.ts, applied in place, the suite run, the file restored byte for byte
// (SHA-256 before and after, and `git diff` empty). PREDICTIONS, written before the run: a break of the Restore hook fails the three integration tests that restore a binned project
// ("Restore puts the project's assistant tab back where it was", "the tab comes back at its place even when the other tabs changed", "two binned projects each come back to their own place") and
// the delete test's last assertion; a break of the Move-to-bin hook fails the same tests (nothing is remembered, so nothing is restored); a break of the delete hook fails only the delete test.
//   node unit-red.mjs
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const repo = resolve(import.meta.dirname, "..", "..", "..", "..");
const file = join(repo, "src/studio/projectRecycleBin.ts");
const sha = (b) => createHash("sha256").update(b).digest("hex");
const BREAKS = [
  { name: "restore-hook-off", from: "  restoreBinnedTab(storage, id);", to: "  /* restoreBinnedTab(storage, id); */",
    predicted: ["Restore puts the project's assistant tab back where it was", "the tab comes back at its place even when the other tabs changed in the meantime", "two binned projects each come back to their own place, in either order", "a permanent delete forgets the remembered place and leaves other projects' memory alone"] },
  { name: "remember-hook-off", from: "  rememberBinnedTab(storage, id); // B-08: the assistant prunes the tab of a binned project; Restore puts it back where it was", to: "  // rememberBinnedTab off",
    predicted: ["Restore puts the project's assistant tab back where it was", "the tab comes back at its place even when the other tabs changed in the meantime", "two binned projects each come back to their own place, in either order", "a permanent delete forgets the remembered place and leaves other projects' memory alone"] },
  { name: "forget-hook-off", from: "  forgetBinnedTab(storage, id);", to: "  /* forgetBinnedTab(storage, id); */",
    predicted: ["a permanent delete forgets the remembered place and leaves other projects' memory alone"] },
];
const original = readFileSync(file), before = sha(original), text = original.toString("utf8"), out = [];
for (const b of BREAKS) {
  if (text.split(b.from).length !== 2) throw new Error(b.name + ": the line to break must occur exactly once");
  writeFileSync(file, text.replace(b.from, () => b.to));
  let failed = [], exit = null;
  try {
    const r = spawnSync(process.execPath, ["--experimental-strip-types", "--test", "src/studio/projectRecycleBinTabs.test.ts"], { cwd: repo, encoding: "utf8" });
    exit = r.status;
    failed = [...(r.stdout + r.stderr).matchAll(/^\s*✖ (.+?) \(\d/gm)].map((m) => m[1]);
  } finally { writeFileSync(file, original); }
  const restored = sha(readFileSync(file)) === before;
  const exact = JSON.stringify([...new Set(failed)].sort()) === JSON.stringify([...b.predicted].sort());
  out.push({ name: b.name, from: b.from.trim(), to: b.to.trim(), exit, failed: [...new Set(failed)], predicted: b.predicted, matchesPrediction: exact, restoredByteForByte: restored });
  console.log(b.name, "exit", exit, "failed", JSON.stringify([...new Set(failed)]), exact ? "AS PREDICTED" : "DIFFERENT", restored ? "restored" : "NOT RESTORED");
}
writeFileSync(join(import.meta.dirname, "unit-red.json"), JSON.stringify({ file: "src/studio/projectRecycleBin.ts", sha256: before, runs: out }, null, 2) + "\n");
