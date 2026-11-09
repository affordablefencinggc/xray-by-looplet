// Q-09 whole-product guard: red-before. (1) PLANTS: one sentence is appended (as a // comment line) to ONE source file at a time and BOTH guards are run, the older one (fireForm.test.ts) and the new suite
// (src/studio/wholeProductClaimGuard.test.ts); the file is restored from a backup and its git blob hash compared. (2) SUITE BREAKS: one exact-string change in the new suite itself, the suite is run, restored.
// Predictions: predictions.json (committed before the first run).   node run-plants.mjs <backup dir> [name ...]     writes run-plants.json and run-plants.out.txt next to this file
import { spawnSync, execFileSync } from "node:child_process";
import { appendFileSync, copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
const root = resolve(import.meta.dirname, "..", "..", "..", "..");
const predictions = JSON.parse(readFileSync(join(import.meta.dirname, "predictions.json"), "utf8"));
const [backupDir, ...only] = process.argv.slice(2);
if (!backupDir) { console.error("usage: node run-plants.mjs <backup dir> [name ...]"); process.exit(2); }
mkdirSync(backupDir, { recursive: true });
const OLD = { suite: "src/studio/industries/fire/fireForm.test.ts", test: "Q-09: no service worksheet claims compliance, certification or conformance" };
const NEW = "src/studio/wholeProductClaimGuard.test.ts";
const strip = (s) => s.replace(/\x1b\[[0-9;]*m/g, "");
const blob = (f) => execFileSync("git", ["hash-object", join(root, f)], { cwd: root, encoding: "utf8" }).trim();
const run = (suite, pattern) => {
  const args = ["--experimental-strip-types", "--test", ...(pattern ? [`--test-name-pattern=${pattern}`] : []), suite];
  const r = spawnSync(process.execPath, args, { cwd: root, encoding: "utf8", maxBuffer: 1 << 26 });
  const out = strip(r.stdout + r.stderr);
  const failing = [...new Set([...out.matchAll(/^\u2716 (.+?) \([\d.]+ms\)\s*$/gm)].map((m) => m[1]))].filter((t) => !t.includes(".test.ts"));
  const offenders = [...out.matchAll(/^\s+\+\s+'([^']+)'/gm)].map((m) => m[1]);
  const diag = (/\u2139 (read \d+ source files[^\n]*)/.exec(out) ?? [])[1] ?? null;
  return { exit: r.status, red: failing.length > 0, failing, offenders, diag };
};
const rows = [], lines = [], say = (s) => { lines.push(s); console.log(s); };
const baseNew = run(NEW), baseOld = run(OLD.suite, OLD.test);
say(`baseline, nothing planted: new suite ${baseNew.red ? "RED" : "green"} (${baseNew.diag}); older guard ${baseOld.red ? "RED" : "green"}`);
for (const [name, p] of Object.entries(predictions.plants)) {
  if (only.length && !only.includes(name)) continue;
  const path = join(root, p.file), backup = join(backupDir, `${name}.orig`), sentence = predictions.sentences[p.sentence];
  const before = blob(p.file); copyFileSync(path, backup);
  appendFileSync(path, `\n// ${sentence}\n`);
  const during = blob(p.file); let oldR, newR;
  try { oldR = run(OLD.suite, OLD.test); newR = run(NEW, "Q-09 whole product: no source file"); } finally { copyFileSync(backup, path); }
  const after = blob(p.file);
  const row = { name, file: p.file, sentence, oldPredicted: p.old, oldFound: oldR.red ? "red" : "green", newPredicted: p.new, newFound: newR.red ? "red" : "green", newNamed: newR.offenders.slice(0, 2), restoredByteForByte: before === after, blobBefore: before, blobWithPlant: during, blobAfterRestore: after };
  row.asPredicted = row.oldFound === row.oldPredicted && row.newFound === row.newPredicted;
  rows.push(row);
  say(`${name}: older guard ${row.oldFound.toUpperCase()} (predicted ${p.old}); NEW guard ${row.newFound.toUpperCase()} (predicted ${p.new})${row.newNamed.length ? ` naming: ${row.newNamed[0].slice(0, 110)}` : ""}; restored ${row.restoredByteForByte}`);
}
const breaks = [];
for (const [name, b] of Object.entries(predictions.suiteBreaks)) {
  if (only.length && !only.includes(name)) continue;
  const path = join(root, b.file), backup = join(backupDir, `${name}.orig`);
  const before = blob(b.file); copyFileSync(path, backup);
  const text = readFileSync(path, "utf8"), n = text.split(b.from).length - 1;
  if (n !== 1) { say(`${name}: the old text occurs ${n} times; skipped`); continue; }
  writeFileSync(path, text.replace(b.from, () => b.to));
  let r; try { r = run(NEW); } finally { copyFileSync(backup, path); }
  const after = blob(b.file);
  const missing = b.red.filter((t) => !r.failing.some((f) => f.startsWith(t))), extra = r.failing.filter((f) => !b.red.some((t) => f.startsWith(t)));
  const row = { name, what: b.what, redFound: r.failing, predictedButGreen: missing, redButNotPredicted: extra, offenders: r.offenders.length, predictedOffenders: b.offenders ?? null, restoredByteForByte: before === after, asPredicted: !missing.length && !extra.length && (b.offenders === undefined || r.offenders.length === b.offenders) };
  breaks.push(row);
  say(`${name}: red ${JSON.stringify(r.failing.map((f) => f.slice(0, 70)))}; predicted but green ${JSON.stringify(missing)}; red but not predicted ${JSON.stringify(extra)}; offenders ${r.offenders.length}${b.offenders !== undefined ? ` (predicted ${b.offenders})` : ""}; restored ${row.restoredByteForByte}`);
}
say([...rows, ...breaks].every((r) => r.asPredicted && r.restoredByteForByte) ? "ALL AS PREDICTED, ALL RESTORED" : "NOT ALL AS PREDICTED (see rows)");
writeFileSync(join(import.meta.dirname, "run-plants.json"), JSON.stringify({ schema: "xray.q09-guard-suite-runs/v1", baseline: { newSuite: baseNew, olderGuard: baseOld }, plants: rows, suiteBreaks: breaks }, null, 2) + "\n");
writeFileSync(join(import.meta.dirname, "run-plants.out.txt"), lines.join("\n") + "\n");
