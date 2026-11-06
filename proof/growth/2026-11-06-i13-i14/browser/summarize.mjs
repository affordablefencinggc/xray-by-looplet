// Prints the numbers the README quotes, from the evidence JSON files in this folder.   node summarize.mjs
import { readdirSync, readFileSync } from "node:fs";
for (const name of readdirSync(import.meta.dirname).filter((n) => /^i1[34]-.*\.json$/.test(n)).sort()) {
  const j = JSON.parse(readFileSync(new URL(name, import.meta.url), "utf8"));
  const runs = [...new Set(j.checks.map((c) => c.run))];
  const per = runs.map((r) => { const cs = j.checks.filter((c) => c.run === r); return `${r}: ${cs.filter((c) => c.pass).length}/${cs.length}`; }).join(" | ");
  const wording = (j.wording ?? []).filter((w) => !w.pass).length;
  console.log(`${name}\n  ${j.result} ${j.mode} commit ${j.source.commit.slice(0, 9)} src.changes=${JSON.stringify(j.source.changes)} final=${JSON.stringify(j.source.finalChanges ?? null)}\n  ${per}; captures ${j.screenshots.length}; cases ${j.cases?.length ?? "-"}; wording findings ${wording}; defects ${j.defects?.length ?? 0}${j.redVerdict ? "\n  red: " + JSON.stringify(j.redVerdict) : ""}`);
}
