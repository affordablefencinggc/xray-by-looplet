// E-06 expected-red runs: the journey is run once per break with --mutate=<name> (ONE module is changed in flight by a browser route; no source file is edited), at desktop and tablet,
// and the failing checks are compared with predictions-breaks.json (committed before the first run).   node run-breaks.mjs [break ...]       (dev server on 127.0.0.1:8121 from this clone)
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
const dir = import.meta.dirname, root = resolve(dir, "..", "..", "..", "..");
const predictions = JSON.parse(readFileSync(join(dir, "predictions-breaks.json"), "utf8"));
const only = process.argv.slice(2);
const results = [], lines = [], say = (s) => { lines.push(s); console.log(s); };
for (const [name, b] of Object.entries(predictions.breaks)) {
  if (only.length && !only.includes(name)) continue;
  const r = spawnSync(process.execPath, [join(dir, "e06-apply-analysis-journey.mjs"), "http://127.0.0.1:8121/", `--tag=break-${name}`, `--mutate=${name}`], { cwd: root, encoding: "utf8", maxBuffer: 1 << 26 });
  let ev; try { ev = JSON.parse(readFileSync(join(dir, `e06-apply-analysis-break-${name}.json`), "utf8")); } catch { say(`${name}: no result file (exit ${r.status}): ${(r.stderr || r.stdout).slice(-300)}`); continue; }
  const sizeRows = Object.entries(ev.failedIds).map(([size, red]) => { const missing = b.red.filter((id) => !red.includes(id)), extra = red.filter((id) => !b.red.includes(id)); return { size, red, predicted: b.red, predictedButGreen: missing, redButNotPredicted: extra, asPredicted: !missing.length && !extra.length }; });
  results.push({ name, what: b.what, sizes: sizeRows, asPredicted: sizeRows.every((x) => x.asPredicted) });
  for (const x of sizeRows) say(`${name} | ${x.size}: ${x.red.length} red, predicted ${x.predicted.length}; predicted but green ${JSON.stringify(x.predictedButGreen)}; red but not predicted ${JSON.stringify(x.redButNotPredicted)}`);
}
say(results.length && results.every((r) => r.asPredicted) ? "ALL AS PREDICTED" : "NOT ALL AS PREDICTED (see rows)");
writeFileSync(join(dir, "breaks-result.json"), JSON.stringify({ schema: "xray.e06-analysis-breaks/v1", results }, null, 2) + "\n");
writeFileSync(join(dir, "breaks-result.txt"), lines.join("\n") + "\n");
