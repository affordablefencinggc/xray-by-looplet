// Runs every suite in scripts/src-test-files.json PLUS the suites this package adds (not yet registered; the chief registers them), in batches of 40 like
// scripts/run-src-tests.mjs. Usage: node proof/growth/2026-11-06-t14-batch-restore/tools/run-all-src-tests.mjs > log
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "../../../..");
const files = JSON.parse(readFileSync(resolve(root, "scripts/src-test-files.json"), "utf8"));
for (const extra of ["src/studio/removeSelectionGate.test.ts", "src/studio/takeoffBulkCounted.test.ts"]) if (!files.includes(extra)) files.push(extra);
let failed = false;
for (let offset = 0; offset < files.length; offset += 40) {
  const batch = files.slice(offset, offset + 40);
  console.log(`Source test batch ${Math.floor(offset / 40) + 1}: ${batch.length} files`);
  const result = spawnSync(process.execPath, ["--experimental-strip-types", "--test", ...batch], { cwd: root, stdio: "inherit", shell: false, windowsHide: true });
  if (result.status !== 0) failed = true;
}
console.log(failed ? "SOME SUITES FAILED" : `ALL ${files.length} SUITES PASSED`);
process.exitCode = failed ? 1 : 0;
