// Counts the checks of the green run per journey and viewport, from browser/r14-green.json. node summarise-green.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const r = JSON.parse(readFileSync(join(import.meta.dirname, "..", "browser", "r14-green.json"), "utf8"));
const journeyOf = (id) => /^(A0|A1|png|jpeg|webp|large|C|D|render):/.test(id) && !/^(png|jpeg|webp):.*(site)/.test(id) && !/^E:/.test(id) ? "A render page (AI render, keyboard, accessibility tree, discard, reload)"
  : /^sheet:/.test(id) ? "D sheet PNG by keyboard" : /^(E|site):/.test(id) ? "E Looplet site (preview keyboard, AI visualisation download)" : "B 3D exports (read by two readers), blank refusals, scale 2 and 3, reload, empty scenes";
const rows = {};
for (const run of r.runs) for (const c of run.checks) { const k = journeyOf(c.id); rows[k] ??= {}; rows[k][run.name] ??= { total: 0, failed: 0 }; rows[k][run.name].total++; if (!c.pass) rows[k][run.name].failed++; }
let out = `green run at ${r.source.commit}, source changes in the listed code paths: "${r.source.changes}", ${r.summary.total} checks, ${r.summary.failed} failed, ${r.screenshots.length} captures, started ${r.startedAt}, finished ${r.finishedAt}\n`;
for (const [k, v] of Object.entries(rows)) out += `${k}\n` + Object.entries(v).map(([vp, n]) => `   ${vp}: ${n.total} checks, ${n.failed} failed`).join("\n") + "\n";
out += "observations (not checks): " + JSON.stringify(r.runs[0].observations.map((o) => o.id + " = " + o.value)) + "\n";
writeFileSync(join(import.meta.dirname, "green-summary.txt"), out); console.log(out);
