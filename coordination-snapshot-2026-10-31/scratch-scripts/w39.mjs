// Wave 39 (2026-10-30): w-editor review findings 15, 16, 17 (no row changes state); C-06 re-proved at ea84403f6.
import { readFileSync, writeFileSync } from "node:fs";
const p = "PROFESSIONAL-A-Z-CHECKLIST.md";
const L = readFileSync(p, "utf8").split("\n");
const find = (id) => { const i = L.findIndex((l) => /^- \[[ x]\] \*\*/.test(l) && l.includes(`**${id} `)); if (i < 0) throw new Error(id); return i; };
const ap = (id, s) => { if (/[^\x20-\x7e]/.test(s)) throw new Error(`${id} ascii ${s.match(/.{20}[^\x20-\x7e]/)}`); const i = find(id); const cr = L[i].endsWith("\r") ? "\r" : ""; L[i] = L[i].replace(/\r$/, "") + " " + s + cr; };
const read = (f) => readFileSync(f, "utf8").replace(/\r/g, "").replace(/\s*\n\s*/g, " ").replace(/\s+/g, " ");
const r = read("proof/growth/2026-10-30-review15-reprove-C-06/README.md");
const at = r.lastIndexOf("Code commit `");
const end = r.indexOf("`.", r.indexOf("Re-proof: `", at)) + 2;
if (at < 0 || end < 2) throw new Error("pin");
const pin = r.slice(at, end);
const pkg = "proof/growth/2026-10-30-review-findings-15-17/README.md";

ap("C-06", `Update 2026-10-30 (w-editor, wave 39, Codex A review finding 15 fixed): DXF layers are told apart by their whole names (case-insensitive, as a CAD program does); a name over 60 characters is cut to 60 and numbered _2, _3 when that is taken; each layer keeps its own objects and its frozen and locked state, and the import warning says what each long name became (the old code merged them: 3 layers where the finding's file has 5). Re-run: harnesses copied unchanged, PASS at desktop 1280x800 and tablet 834x1112 (layers 128 and isolate 54 checks). Package: \`${pkg}\`. ${pin}`);
ap("C-02", `Update 2026-10-30 (w-editor, wave 39, Codex A review finding 16 fixed): a spline piece is accepted only when every Bezier control point of it is within the tolerance of its chord, so the whole curve is within tolerance between sample points too (the old code let the finding's cubic stray 101.61 mm at a 100 mm tolerance); imported degrees 1 to 5 with uneven knots are covered. Package: \`${pkg}\`.`);
ap("Q-07", `Update 2026-10-30 (w-editor, wave 39, Codex A review finding 17 fixed): an issue that froze objects with layer ids but no layer table is reported as 'drawing layers were not measured' (never 'still shows the model'), and no layer difference is counted against the made-up General-only table; the state is unchanged (partial) and an old issue's layers cannot be recovered, the check says so. Package: \`${pkg}\`.`);

const ri = L.findIndex((l) => l.startsWith("Current reconciliation, 2026-10-29:"));
L[ri] = L[ri].replace(/\r?$/, (m) => " Wave 39: Codex A findings 15 16 17 fixed (w-editor); no row changes state; C-06 re-proved." + m);
writeFileSync(p, L.join("\n"));
console.log("ok");
