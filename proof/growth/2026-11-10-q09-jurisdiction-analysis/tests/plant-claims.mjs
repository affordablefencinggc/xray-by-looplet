// Q-09: how much of the product does the claim guard see? One sentence is appended (as a // comment line) to ONE source file at a time, the guard test is run, the file is restored from a backup and its git blob hash compared.
// The guard: src/studio/industries/fire/fireForm.test.ts, test "Q-09: no service worksheet claims compliance, certification or conformance". Predictions: predictions-plants.json (committed before the first run).
//   node plant-claims.mjs <backup dir> [plant ...]      writes plant-claims.json and plant-claims.out.txt next to this file
import { spawnSync, execFileSync } from "node:child_process";
import { appendFileSync, copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
const root = resolve(import.meta.dirname, "..", "..", "..", "..");
const predictions = JSON.parse(readFileSync(join(import.meta.dirname, "predictions-plants.json"), "utf8"));
const [backupDir, ...only] = process.argv.slice(2);
if (!backupDir) { console.error("usage: node plant-claims.mjs <backup dir> [plant ...]"); process.exit(2); }
mkdirSync(backupDir, { recursive: true });
const SUITE = "src/studio/industries/fire/fireForm.test.ts", NAME = "Q-09: no service worksheet claims compliance, certification or conformance";
const strip = (s) => s.replace(/\x1b\[[0-9;]*m/g, "");
const blob = (f) => execFileSync("git", ["hash-object", join(root, f)], { cwd: root, encoding: "utf8" }).trim();
const runGuard = () => {
  const r = spawnSync(process.execPath, ["--experimental-strip-types", "--test", `--test-name-pattern=${NAME}`, SUITE], { cwd: root, encoding: "utf8", maxBuffer: 1 << 26 });
  const out = strip(r.stdout + r.stderr);
  const guardRed = new RegExp(`\\u2716 ${NAME.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`).test(out);
  const offender = (/\+\s+'([^']*(?:complies|accordance|meets|follows)[^']*)'/i.exec(out) ?? [])[1] ?? null;
  return { exit: r.status, red: guardRed, tests: Number(/^ℹ tests (\d+)/m.exec(out)?.[1] ?? NaN), pass: Number(/^ℹ pass (\d+)/m.exec(out)?.[1] ?? NaN), fail: Number(/^ℹ fail (\d+)/m.exec(out)?.[1] ?? NaN), offender, tail: out.split("\n").filter((l) => /offender|firePolicy|complies/.test(l)).slice(0, 4).join(" | ").slice(0, 300) };
};
const rows = [], lines = [], say = (s) => { lines.push(s); console.log(s); };
const base = runGuard();
say(`baseline (nothing planted): guard ${base.red ? "RED" : "green"}; ${base.pass} pass, ${base.fail} fail of ${base.tests} matching tests (exit ${base.exit})`);
for (const [name, p] of Object.entries(predictions.plants)) {
  if (only.length && !only.includes(name)) continue;
  const path = join(root, p.file), backup = join(backupDir, `${name}.orig`), sentence = predictions.sentences[p.sentence];
  const before = blob(p.file); copyFileSync(path, backup);
  appendFileSync(path, `\n// ${sentence}\n`);
  const during = blob(p.file); let run;
  try { run = runGuard(); } finally { copyFileSync(backup, path); }
  const after = blob(p.file);
  const row = { name, file: p.file, sentence, predicted: p.guard, found: run.red ? "red" : "green", asPredicted: (run.red ? "red" : "green") === p.guard, guardNamedTheSentence: !!run.offender, offender: run.offender, blobBefore: before, blobWithPlant: during, blobAfterRestore: after, restoredByteForByte: before === after, exit: run.exit };
  rows.push(row);
  say(`${name}: guard ${row.found.toUpperCase()} (predicted ${p.guard}); ${p.file.replace("src/studio/", "")}; "${sentence}"${run.offender ? ` -> named: ${run.offender.slice(0, 90)}` : ""}; restored ${row.restoredByteForByte}`);
}
say(rows.every((r) => r.asPredicted && r.restoredByteForByte) ? "ALL AS PREDICTED, ALL RESTORED" : "NOT ALL AS PREDICTED (see rows)");
writeFileSync(join(import.meta.dirname, "plant-claims.json"), JSON.stringify({ schema: "xray.q09-plants/v1", baseline: base, rows }, null, 2) + "\n");
writeFileSync(join(import.meta.dirname, "plant-claims.out.txt"), lines.join("\n") + "\n");
