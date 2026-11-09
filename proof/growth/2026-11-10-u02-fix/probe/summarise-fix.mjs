// U-02 fixes (2026-11-10): the numbers behind the README, read from the result files only (no browser).
//   run from the repository root:  node proof/growth/2026-11-10-u02-fix/probe/summarise-fix.mjs      writes summary.out.txt next to this file
//   1 the journey: before (the unchanged tip's production build), the C8 red run (dev, only the tip's WorkspaceDialog.tsx swapped in), after on production and on dev; failing checks by id
//   2 the findability sweep: the analysis's 110 queries before and after
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const here = import.meta.dirname, fix = join(here, ".."), G = join(fix, "..");
const lines = []; const say = (t = "") => { lines.push(t); console.log(t); };
const read = (f) => JSON.parse(readFileSync(join(fix, "browser", f), "utf8"));
say("== 1. The journey (browser/u02-fix-journey.mjs): checks per size, and the checks that FAIL, by id and name");
for (const [label, file] of [["BEFORE: the unchanged tip, production build (journey without the trusted-key checks and with the older J3 click check)", "u02-fix-journey-before-prod.json"], ["C8 RED: the dev server with only the tip's WorkspaceDialog.tsx swapped in", "u02-fix-journey-c8-red-dev.json"], ["AFTER: the fixed tree, production build", "u02-fix-journey-after-prod.json"], ["AFTER: the fixed tree, dev server", "u02-fix-journey-after-dev.json"]]) {
  const j = read(file);
  say(`${label}: ${j.results.map((r) => `${r.viewport} ${r.checks.filter((c) => c.ok).length} of ${r.checks.length} pass`).join("; ")}`);
  const first = j.results[0];
  for (const c of first.checks.filter((c) => !c.ok)) say(`   FAIL ${c.id} ${c.name}`);
}
say();
say("== 2. Findability (the analysis's 110 queries, palette-findability.mjs): before = proof/growth/2026-11-10-u02-analysis/probe/palette-findability.out.txt, after = probe/palette-findability.out.txt");
const parse = (f) => new Map(readFileSync(f, "utf8").split(/\r?\n/).map((l) => l.match(/^(.{24}) +(\d+)  (.*)$/)).filter(Boolean).map((m) => [m[1].trim(), { n: Number(m[2]), top: m[3] }]));
const b = parse(join(G, "2026-11-10-u02-analysis", "probe", "palette-findability.out.txt")), a = parse(join(here, "palette-findability.out.txt"));
say(`queries: ${b.size}; with a result before ${[...b.values()].filter((v) => v.n > 0).length}, after ${[...a.values()].filter((v) => v.n > 0).length}`);
for (const [q, v] of b) { const w = a.get(q); if (!w) continue; if ((v.n === 0) !== (w.n === 0) || v.top.split("  |  ")[0] !== w.top.split("  |  ")[0]) say(`   ${q.padEnd(22)} before: ${v.n} ${v.top.split("  |  ")[0].slice(0, 46) || "(nothing)"}  | after: ${w.n} ${w.top.split("  |  ")[0].slice(0, 46) || "(nothing)"}`); }
say("still nothing: " + [...a].filter(([, v]) => v.n === 0).map(([q]) => q).join(", "));
writeFileSync(join(here, "summary.out.txt"), lines.join("\n") + "\n", "ascii");
