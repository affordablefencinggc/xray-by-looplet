// Temporarily run R-07 against the committed pre-change SourceModelViewer, then
// restore the working file byte-for-byte even when the browser harness fails.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(fileURLToPath(new URL(".", import.meta.url)), "..", "..", "..", "..");
const source = join(root, "src", "studio", "SourceModelViewer.tsx");
const harness = join(root, "proof", "growth", "2026-10-27-r08-r07-recorded-view-backup-export", "browser", "r07-recorded-png.mjs");
const log = join(root, "proof", "growth", "2026-10-27-r08-r07-recorded-view-backup-export", "h0", "red-browser-r07-without-note.log");
const hash = bytes => createHash("sha256").update(bytes).digest("hex");
const current = readFileSync(source);
const baseline = execFileSync("git", ["show", "HEAD:src/studio/SourceModelViewer.tsx"], { cwd: root, maxBuffer: 8 * 1024 * 1024 });
let run;
try {
  writeFileSync(source, baseline);
  run = spawnSync(process.execPath, [harness, "http://127.0.0.1:8123/", "--expect-red", "--tag=without-note"], { cwd: root, encoding: "utf8", timeout: 240000, maxBuffer: 8 * 1024 * 1024 });
} finally {
  writeFileSync(source, current);
}
const restored = readFileSync(source);
assert.equal(hash(restored), hash(current), "the SourceModelViewer working bytes must be restored exactly");
const output = [
  "R-07 browser red run against committed pre-change SourceModelViewer",
  `baseline sha256: ${hash(baseline)}`,
  `working sha256 restored: ${hash(restored)}`,
  `harness exit: ${run?.status ?? "not started"}`,
  "--- stdout ---",
  run?.stdout ?? "",
  "--- stderr ---",
  run?.stderr ?? "",
  "--- source restore ---",
  "byte-identical: yes",
].join("\n") + "\n";
writeFileSync(log, output, "ascii");
process.stdout.write(output);
if (run?.error) throw run.error;
assert.equal(run?.status, 0, "the --expect-red harness must observe the missing saved-view PNG note");
assert.match(run?.stdout ?? "", /expected/i, "red run should be classified as expected by the harness");
