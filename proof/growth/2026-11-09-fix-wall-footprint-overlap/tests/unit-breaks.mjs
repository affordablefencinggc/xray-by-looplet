// Breaks the fix on purpose, one change at a time, and compares the tests that go red with predictions-unit-breaks.json (committed before the first run).
// For each break: the old text must occur exactly once in the file; the file is backed up, changed, the two suites are run, the file is put back from the backup and its git blob hash must equal the one before.
//   node unit-breaks.mjs <backup dir> [break name ...]     writes unit-breaks.json and unit-breaks.out.txt next to this file
import { spawnSync, execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
const root = resolve(import.meta.dirname, "..", "..", "..", "..");
const predictions = JSON.parse(readFileSync(join(import.meta.dirname, "predictions-unit-breaks.json"), "utf8"));
const [backupDir, ...only] = process.argv.slice(2);
if (!backupDir) { console.error("usage: node unit-breaks.mjs <backup dir> [break ...]"); process.exit(2); }
mkdirSync(backupDir, { recursive: true });
const SUITES = ["src/studio/architect/wallFootprintOverlap.test.ts", "src/studio/architect/modelCheck.test.ts"];
const blob = (f) => execFileSync("git", ["hash-object", join(root, f)], { cwd: root, encoding: "utf8" }).trim();
const strip = (s) => s.replace(/\x1b\[[0-9;]*m/g, "");
const runSuites = () => {
  const r = spawnSync(process.execPath, ["--test", ...SUITES], { cwd: root, encoding: "utf8", maxBuffer: 1 << 26 });
  const out = strip(r.stdout + r.stderr);
  const red = [...new Set([...out.matchAll(/^[ \t]*✖ (.+?) \([\d.]+ms\)\s*$/gm)].map((m) => m[1]))].filter((t) => !SUITES.some((s) => t.includes(s.split("/").pop())));
  const tests = Number(/^ℹ tests (\d+)/m.exec(out)?.[1] ?? NaN), fail = Number(/^ℹ fail (\d+)/m.exec(out)?.[1] ?? NaN);
  return { exit: r.status, tests, fail, red };
};
const keyOf = (title) => Object.entries(predictions.tests).find(([, prefix]) => title.startsWith(prefix))?.[0] ?? null;
const results = [], lines = [];
const say = (s) => { lines.push(s); console.log(s); };
const baseline = runSuites();
say(`baseline (no break): ${baseline.tests} tests, ${baseline.fail} failing (exit ${baseline.exit})`);
for (const [name, b] of Object.entries(predictions.breaks)) {
  if (only.length && !only.includes(name)) continue;
  const path = join(root, b.file), backup = join(backupDir, `${name}.orig`);
  const before = blob(b.file); copyFileSync(path, backup);
  const text = readFileSync(path, "utf8"), n = text.split(b.from).length - 1;
  if (n !== 1) { say(`${name}: the old text occurs ${n} times in ${b.file}; skipped`); continue; }
  writeFileSync(path, text.replace(b.from, () => b.to));
  const during = blob(b.file); let run;
  try { run = runSuites(); } finally { copyFileSync(backup, path); }
  const after = blob(b.file);
  const newRed = [], olderRed = [];
  for (const t of run.red) { const k = keyOf(t); if (k) newRed.push(k); else olderRed.push(t); }
  const predicted = b.red, missing = predicted.filter((k) => !newRed.includes(k)), extra = newRed.filter((k) => !predicted.includes(k));
  const row = { name, what: b.what, file: b.file, blobBefore: before, blobWithBreak: during, blobAfterRestore: after, restoredByteForByte: before === after, tests: run.tests, failing: run.fail, newRed: newRed.sort(), predicted, predictedButGreen: missing, redButNotPredicted: extra, olderTestsRed: olderRed.length, olderTitles: olderRed.slice(0, 12), asPredicted: !missing.length && !extra.length };
  results.push(row);
  say(`${name}: ${run.fail} failing of ${run.tests}; new tests red ${JSON.stringify(row.newRed)}; predicted ${JSON.stringify(predicted)}; predicted but green ${JSON.stringify(missing)}; red but not predicted ${JSON.stringify(extra)}; older tests red ${olderRed.length}; restored byte for byte ${row.restoredByteForByte}`);
}
say(results.every((r) => r.asPredicted && r.restoredByteForByte) ? "ALL AS PREDICTED, ALL RESTORED" : "NOT ALL AS PREDICTED (see rows)");
writeFileSync(join(import.meta.dirname, "unit-breaks.json"), JSON.stringify({ schema: "xray.fix-wall-solids-breaks/v1", baseline, results }, null, 2) + "\n");
writeFileSync(join(import.meta.dirname, "unit-breaks.out.txt"), lines.join("\n") + "\n");
