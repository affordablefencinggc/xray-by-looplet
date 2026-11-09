// Q-10 expected-red runs, one break at a time: apply one exact-string change (the old text must occur exactly once), run the journey at desktop and tablet, restore from the backup, compare git blob hashes, compare the red checks with
// predictions-q10-breaks.json (committed before the first run).   node run-breaks.mjs <backup dir> [break ...]       (dev server on 127.0.0.1:8121 from this clone)
import { spawnSync, execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
const root = resolve(import.meta.dirname, "..", "..", "..", "..");
const predictions = JSON.parse(readFileSync(join(import.meta.dirname, "predictions-q10-breaks.json"), "utf8"));
const [backupDir, ...only] = process.argv.slice(2);
if (!backupDir) { console.error("usage: node run-breaks.mjs <backup dir> [break ...]"); process.exit(2); }
mkdirSync(backupDir, { recursive: true });
const blob = (f) => execFileSync("git", ["hash-object", join(root, f)], { cwd: root, encoding: "utf8" }).trim();
const results = [], lines = [];
const say = (s) => { lines.push(s); console.log(s); };
for (const [name, b] of Object.entries(predictions.breaks)) {
  if (only.length && !only.includes(name)) continue;
  const path = join(root, b.file), backup = join(backupDir, `${name}.orig`);
  const before = blob(b.file); copyFileSync(path, backup);
  const text = readFileSync(path, "utf8"), n = text.split(b.from).length - 1;
  if (n !== 1) { say(`${name}: the old text occurs ${n} times in ${b.file}; skipped`); continue; }
  writeFileSync(path, text.replace(b.from, () => b.to));
  const during = blob(b.file);
  await new Promise((r) => setTimeout(r, 4000));
  let run;
  try { run = spawnSync(process.execPath, [join(import.meta.dirname, "q10-sign-off-journey.mjs"), "http://127.0.0.1:8121/", `--tag=break-${name}`], { cwd: root, encoding: "utf8", maxBuffer: 1 << 26 }); }
  finally { copyFileSync(backup, path); }
  const after = blob(b.file);
  const evidence = JSON.parse(readFileSync(join(import.meta.dirname, `q10-sign-off-break-${name}.json`), "utf8"));
  const sizeRows = Object.entries(evidence.failedIds).map(([size, red]) => { const missing = b.red.filter((id) => !red.includes(id)), extra = red.filter((id) => !b.red.includes(id)); return { size, red, predicted: b.red, predictedButGreen: missing, redButNotPredicted: extra, asPredicted: !missing.length && !extra.length }; });
  const row = { name, what: b.what, file: b.file, blobBefore: before, blobWithBreak: during, blobAfterRestore: after, restoredByteForByte: before === after, sizes: sizeRows, asPredicted: sizeRows.every((r) => r.asPredicted), journeyResult: evidence.result };
  results.push(row);
  for (const r of sizeRows) say(`${name} | ${r.size}: ${r.red.length} red, predicted ${r.predicted.length}; predicted but green ${JSON.stringify(r.predictedButGreen)}; red but not predicted ${JSON.stringify(r.redButNotPredicted)}`);
  say(`${name}: restored byte for byte ${row.restoredByteForByte}`);
}
say(results.every((r) => r.asPredicted && r.restoredByteForByte) ? "ALL AS PREDICTED, ALL RESTORED" : "NOT ALL AS PREDICTED (see rows)");
writeFileSync(join(import.meta.dirname, "q10-breaks-result.json"), JSON.stringify({ schema: "xray.q10-breaks/v1", results }, null, 2) + "\n");
writeFileSync(join(import.meta.dirname, "q10-breaks-result.txt"), lines.join("\n") + "\n");
