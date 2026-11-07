// Compares the 2026-10-29 selection-batch evidence with a fresh run of the same, unchanged harness: for every viewport and scenario, the number of checks, the text of every check id in order, whether each held,
// and (informational) how many detail texts differ. Exit 1 when anything differs from 10-29 in id, count or outcome.
//   node compare-with-10-29.mjs <old selection-batch.json> <new selection-batch.json>
import { readFileSync } from "node:fs";

const [oldPath, newPath] = process.argv.slice(2);
const a = JSON.parse(readFileSync(oldPath, "utf8")), b = JSON.parse(readFileSync(newPath, "utf8"));
const key = (w) => `${w.name}/${w.scenario}`;
const wa = new Map(a.walks.map((w) => [key(w), w])), wb = new Map(b.walks.map((w) => [key(w), w]));
const lines = [`old: ${oldPath}`, `     commit ${a.source.commit.slice(0, 9)}, result ${a.result}, ${a.walks.reduce((n, w) => n + w.checks.length, 0)} checks`, `new: ${newPath}`, `     commit ${b.source.commit.slice(0, 9)}, result ${b.result}, ${b.walks.reduce((n, w) => n + w.checks.length, 0)} checks, browser errors ${b.browserErrors.length}`];
let problems = 0;
for (const [k, x] of wa) {
  const y = wb.get(k);
  if (!y) { lines.push(`MISSING in the new run: ${k}`); problems++; continue; }
  const sameIds = JSON.stringify(x.checks.map((c) => c.name)) === JSON.stringify(y.checks.map((c) => c.name));
  const allHeld = y.checks.every((c) => c.ok), sameCount = x.checks.length === y.checks.length;
  const detailDiffs = x.checks.filter((c, i) => y.checks[i] && String(c.detail) !== String(y.checks[i].detail));
  lines.push(`${k.padEnd(28)} checks ${String(x.checks.length).padStart(2)} then ${String(y.checks.length).padStart(2)}   ids identical: ${sameIds}   all held now: ${allHeld}   detail texts that differ: ${detailDiffs.length}`);
  for (const c of detailDiffs.slice(0, 3)) lines.push(`     differs: ${c.name.slice(0, 90)}`);
  if (!sameIds || !allHeld || !sameCount) problems++;
}
for (const k of wb.keys()) if (!wa.has(k)) { lines.push(`EXTRA in the new run: ${k}`); problems++; }
lines.push(problems ? `${problems} PROBLEM(S): something differs from 10-29 in id, count or outcome` : "SAME: every viewport and scenario has the same checks, in the same order with the same ids, as in 10-29, and every one held");
console.log(lines.join("\n"));
process.exitCode = problems ? 1 : 0;
