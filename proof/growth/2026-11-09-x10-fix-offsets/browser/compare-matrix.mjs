// X-10 offsets fix: the detection matrix before and after (wk-b12, 2026-11-09). Reads two result files of the SAME census script (x10-boundary-census.mjs, copy cmp identical):
//   before = proof/growth/2026-11-09-x10-secret-boundary/browser/x10-boundary-census.json (run at 1a85fd352, before the fix)
//   after  = browser/x10-boundary-census.json in this folder (run after the fix)
// Every transform is reduced to "caught" or "not caught" (a check that passed is caught; a GAP is not caught; a failed check is reported as it is) and the two are compared one by one. The claim to
// show is: exactly the transforms the fix targets changed, and every other transform and every control is exactly as before.
//   node compare-matrix.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const here = import.meta.dirname, root = join(here, "..", "..", "..", "..");
const before = JSON.parse(readFileSync(join(root, "proof/growth/2026-11-09-x10-secret-boundary/browser/x10-boundary-census.json"), "utf8"));
const after = JSON.parse(readFileSync(join(here, "x10-boundary-census.json"), "utf8"));
const norm = (id) => id.replace(/^(caught|new-caught|named-uncaught-now-caught|not-caught|route-refuses|route-delivers|control-not-refused|control)-/, (_, p) => (p.startsWith("route") ? "route:" : p === "control-not-refused" || p === "control" ? "control:" : ""));
const table = (run) => { const m = new Map(); for (const c of run.checks) m.set(norm(c.id), c.pass ? (/^(caught|new-caught|named-uncaught|route-refuses)/.test(c.id) ? "caught" : "ok") : "FAILED"); for (const g of run.gaps) m.set(norm(g.id), "not caught"); return m; };
const b = table(before), a = table(after);
const ids = [...new Set([...b.keys(), ...a.keys()])].sort();
const changed = ids.filter((id) => b.get(id) !== a.get(id)).map((id) => ({ id, before: b.get(id) ?? "(not in the run)", after: a.get(id) ?? "(not in the run)" }));
const unchanged = ids.length - changed.length;
const stillNotCaught = ids.filter((id) => a.get(id) === "not caught");
const expectedChanged = ["base32-of-longer-text-key-at-offset-1", "base64-in-a-data-url", "base64-of-a-sentence-with-the-key", "base64-of-longer-text-key-at-offset-1", "base64-of-longer-text-key-at-offset-2", "route:base64-of-a-sentence-with-the-key"];
const evidence = { schema: "xray.x10.offsets-fix-matrix/v1", beforeCommit: before.source.commit, afterCommit: after.source.commit, rows: ids.length, unchanged, changed, stillNotCaught, expectedChanged,
  exactlyTheTargetedRowsChanged: JSON.stringify(changed.map((c) => c.id).sort()) === JSON.stringify([...expectedChanged].sort()),
  noRowGotWorse: changed.every((c) => c.before === "not caught" && (c.after === "caught" || c.after === "ok")),
  controlsAllOk: [...a.entries()].filter(([id]) => id.startsWith("control:")).every(([, v]) => v === "ok"),
  checksBefore: before.counts, checksAfter: after.counts };
writeFileSync(join(here, "compare-matrix.json"), JSON.stringify(evidence, null, 2) + "\n");
console.log(`rows ${ids.length}; unchanged ${unchanged}; changed ${changed.length}`);
for (const c of changed) console.log(`  ${c.id}: ${c.before} -> ${c.after}`);
console.log("still not caught: " + stillNotCaught.join(", "));
console.log(`exactly the targeted rows changed: ${evidence.exactlyTheTargetedRowsChanged}; no row got worse: ${evidence.noRowGotWorse}; controls all ok: ${evidence.controlsAllOk}`);
process.exit(evidence.exactlyTheTargetedRowsChanged && evidence.noRowGotWorse && evidence.controlsAllOk ? 0 : 1);
