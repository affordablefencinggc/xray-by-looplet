import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../../../", import.meta.url));
const output = new URL("./", import.meta.url);
const files = JSON.parse(readFileSync(new URL("../../../../scripts/src-test-files.json", import.meta.url), "utf8"));
mkdirSync(output, { recursive: true });
const summary = { files: files.length, batches: [], tests: 0, passed: 0, failed: 0, skipped: 0 };

for (let offset = 0; offset < files.length; offset += 40) {
  const batch = files.slice(offset, offset + 40);
  const result = spawnSync(process.execPath, ["--experimental-strip-types", "--test", ...batch], {
    cwd: root,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
    windowsHide: true,
  });
  const number = summary.batches.length + 1;
  const log = `${result.stdout ?? ""}${result.stderr ?? ""}`;
  writeFileSync(new URL(`./manifest-batch-${String(number).padStart(2, "0")}.tap`, output), log);
  const count = (label) => Number(log.match(new RegExp(`ℹ ${label} (\\d+)`))?.[1] ?? 0);
  const batchSummary = {
    batch: number,
    files: batch.length,
    tests: count("tests"),
    passed: count("pass"),
    failed: count("fail"),
    skipped: count("skipped"),
    exitCode: result.status,
  };
  summary.batches.push(batchSummary);
  for (const key of ["tests", "passed", "failed", "skipped"]) summary[key] += batchSummary[key];
  if (result.error) throw result.error;
  if (result.status !== 0) {
    writeFileSync(new URL("./manifest-batches-summary.json", output), JSON.stringify(summary, null, 2) + "\n");
    process.exitCode = result.status ?? 1;
    break;
  }
}

writeFileSync(new URL("./manifest-batches-summary.json", output), JSON.stringify(summary, null, 2) + "\n");
console.log(JSON.stringify(summary, null, 2));
