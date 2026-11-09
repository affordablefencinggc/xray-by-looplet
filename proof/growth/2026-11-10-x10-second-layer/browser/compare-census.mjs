// X-10 second-layer fix: the wave 124 census (x10-boundary-census.mjs, a cmp-identical copy) on three states of src/lib/secretBoundary.ts, joined row by row (wk-b12, 2026-11-10):
//   A = before the first fix (1a85fd352, proof/growth/2026-11-09-x10-secret-boundary/browser/x10-boundary-census.json)
//   B = after the first fix (4621786b8, proof/growth/2026-11-09-x10-fix-offsets/browser/x10-boundary-census.json)
//   C = after the second-layer fix (this folder)
// Each transform is reduced to "caught", "not caught" (a GAP) or "ok" (a control that held). The claim to show: B to C changes no row (the census holds no second-layer row), no row anywhere gets worse, controls are ok.
//   node compare-census.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const here = import.meta.dirname, root = join(here, "..", "..", "..", "..");
const read = (p) => JSON.parse(readFileSync(join(root, p), "utf8"));
const A = read("proof/growth/2026-11-09-x10-secret-boundary/browser/x10-boundary-census.json"), B = read("proof/growth/2026-11-09-x10-fix-offsets/browser/x10-boundary-census.json"), C = JSON.parse(readFileSync(join(here, "x10-boundary-census.json"), "utf8"));
const norm = (id) => id.replace(/^(caught|new-caught|named-uncaught-now-caught|not-caught|route-refuses|route-delivers|control-not-refused|control)-/, (_, p) => (p.startsWith("route") ? "route:" : p === "control-not-refused" || p === "control" ? "control:" : ""));
const table = (run) => { const m = new Map(); for (const c of run.checks) m.set(norm(c.id), c.pass ? (/^(caught|new-caught|named-uncaught|route-refuses)/.test(c.id) ? "caught" : "ok") : "FAILED"); for (const g of run.gaps) m.set(norm(g.id), "not caught"); return m; };
const a = table(A), b = table(B), c = table(C);
const ids = [...new Set([...a.keys(), ...b.keys(), ...c.keys()])].sort();
const diff = (x, y) => ids.filter((id) => x.get(id) !== y.get(id)).map((id) => ({ id, from: x.get(id) ?? "(not in the run)", to: y.get(id) ?? "(not in the run)" }));
const AB = diff(a, b), BC = diff(b, c);
const evidence = { schema: "xray.x10.census-three-states/v1", commits: { A: A.source.commit, B: B.source.commit, C: C.source.commit }, rows: ids.length, firstFixChangedRows: AB.length, secondFixChangedRows: BC, counts: { A: A.counts, B: B.counts, C: C.counts },
  stillNotCaught: ids.filter((id) => c.get(id) === "not caught"), noRowGotWorse: [...AB, ...BC].every((d) => d.from === "not caught" && (d.to === "caught" || d.to === "ok")), controlsAllOk: [...c.entries()].filter(([id]) => id.startsWith("control:")).every(([, v]) => v === "ok") };
writeFileSync(join(here, "compare-census.json"), JSON.stringify(evidence, null, 2) + "\n");
console.log(`rows ${ids.length}; A to B changed ${AB.length} (the first fix); B to C changed ${BC.length}`);
for (const d of BC) console.log(`  ${d.id}: ${d.from} -> ${d.to}`);
console.log("still not caught: " + evidence.stillNotCaught.join(", "));
console.log(`no row got worse: ${evidence.noRowGotWorse}; controls all ok: ${evidence.controlsAllOk}`);
process.exit(evidence.noRowGotWorse && evidence.controlsAllOk ? 0 : 1);
