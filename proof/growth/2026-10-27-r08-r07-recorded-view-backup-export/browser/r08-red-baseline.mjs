// Run the R-08 backup journey against the committed pre-T7 backup readers and
// restore every working file byte-for-byte after the expected missing-view red.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(fileURLToPath(new URL(".", import.meta.url)), "..", "..", "..", "..");
const relativePaths = [
  "src/studio/projectBackup.ts",
  "src/studio/projectBackupStorage.ts",
  "src/studio/ProjectBackups.tsx",
  "src/studio/BackupRestoreReview.tsx",
  "src/studio/backupRestorePreflight.ts",
  "src/studio/workspaceRestorePlan.ts",
];
const saved = relativePaths.map(path => ({ path: join(root, path), relative: path, current: readFileSync(join(root, path)), baseline: execFileSync("git", ["show", `HEAD:${path}`], { cwd: root, maxBuffer: 16 * 1024 * 1024 }) }));
const harness = join(root, "proof", "growth", "2026-10-27-r08-r07-recorded-view-backup-export", "browser", "r08-backup-restore.mjs");
const log = join(root, "proof", "growth", "2026-10-27-r08-r07-recorded-view-backup-export", "h0", "red-browser-r08-without-view-backup.log");
const hash = bytes => createHash("sha256").update(bytes).digest("hex");
let run;
try {
  for (const file of saved) writeFileSync(file.path, file.baseline);
  run = spawnSync(process.execPath, [harness, "http://127.0.0.1:8123/", "--expect-red", "--tag=without-view-backup"], { cwd: root, encoding: "utf8", timeout: 240000, maxBuffer: 8 * 1024 * 1024 });
} finally {
  for (const file of saved) writeFileSync(file.path, file.current);
}
const restored = saved.map(file => ({ path: file.relative, byteIdentical: hash(readFileSync(file.path)) === hash(file.current), sha256: hash(readFileSync(file.path)) }));
assert.ok(restored.every(file => file.byteIdentical), "all temporarily substituted files must be restored byte-for-byte");
const output = [
  "R-08 browser red run against committed pre-T7 backup files",
  ...saved.map(file => `baseline ${file.relative}: ${hash(file.baseline)}`),
  `harness exit: ${run?.status ?? "not started"}`,
  "--- stdout ---",
  run?.stdout ?? "",
  "--- stderr ---",
  run?.stderr ?? "",
  "--- source restores ---",
  ...restored.map(file => `${file.path}: byte-identical ${file.byteIdentical ? "yes" : "no"}; sha256 ${file.sha256}`),
].join("\n") + "\n";
writeFileSync(log, output, "ascii");
process.stdout.write(output);
if (run?.error) throw run.error;
assert.equal(run?.status, 0, "the --expect-red harness must observe the missing recorded-view backup");
assert.match(run?.stdout ?? "", /R-08 backup\/restore red run failed as expected at both viewports:/);
