import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(fileURLToPath(new URL(".", import.meta.url)), "..", "..", "..", "..");
const baselineCommit = "c4aec021e5292b6541bc6eb71ec70bc9457cd3b8";
const relativePaths = [
  "src/studio/projectBackup.ts",
  "src/studio/projectBackupStorage.ts",
  "src/studio/ProjectBackups.tsx",
  "src/studio/BackupRestoreReview.tsx",
  "src/studio/backupRestorePreflight.ts",
  "src/studio/workspaceRestorePlan.ts"
];
const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const files = relativePaths.map(path => ({
  path,
  absolute: join(root, path),
  current: readFileSync(join(root, path)),
  baseline: execFileSync("git", ["show", baselineCommit + ":" + path], { cwd: root, maxBuffer: 16 * 1024 * 1024 })
}));
const harness = join(root, "proof/growth/2026-10-28-t7-backup-restore-review/browser/r08-backup-restore.mjs");
const logPath = join(root, "proof/growth/2026-10-28-t7-backup-restore-review/browser/expected-red-baseline.log");
let run;
try {
  for (const file of files) writeFileSync(file.absolute, file.baseline);
  run = spawnSync(process.execPath, [harness, "http://127.0.0.1:8121/", "--expect-red", "--tag=pre-review-fixes"], {
    cwd: root, encoding: "utf8", timeout: 300000, maxBuffer: 8 * 1024 * 1024
  });
} finally {
  for (const file of files) writeFileSync(file.absolute, file.current);
}
const restored = files.map(file => ({ path: file.path, byteIdentical: sha(readFileSync(file.absolute)) === sha(file.current) }));
assert.ok(restored.every(file => file.byteIdentical), "all temporary baselines must be restored exactly");
const output = [
  "R-08 expected-red browser run against pre-review-fix source from c4aec021",
  "baseline: " + baselineCommit,
  "harness exit: " + (run ? run.status : "not started"),
  "--- stdout ---",
  run ? run.stdout : "",
  "--- stderr ---",
  run ? run.stderr : "",
  "--- source restore ---",
  ...restored.map(file => file.path + ": byte-identical " + (file.byteIdentical ? "yes" : "no"))
].join("\n") + "\n";
writeFileSync(logPath, output, "ascii");
process.stdout.write(output);
if (run && run.error) throw run.error;
assert.equal(run ? run.status : null, 0, "expected-red harness should exit zero when the baseline defect is observed");