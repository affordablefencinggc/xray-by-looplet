// Wave 38 (2026-10-30): w-editor C-11 parameters (gap -> partial); C-05 C-06 C-10 D-07 re-proved at 0bec18396.
import { readFileSync, writeFileSync } from "node:fs";
const p = "PROFESSIONAL-A-Z-CHECKLIST.md";
const L = readFileSync(p, "utf8").split("\n");
const find = (id) => { const i = L.findIndex((l) => /^- \[[ x]\] \*\*/.test(l) && l.includes(`**${id} `)); if (i < 0) throw new Error(id); return i; };
const ascii = (id, s) => { if (/[^\x20-\x7e]/.test(s)) throw new Error(`${id} ascii ${s.match(/.{20}[^\x20-\x7e]/)}`); };
const ap = (id, s) => { ascii(id, s); const i = find(id); const cr = L[i].endsWith("\r") ? "\r" : ""; L[i] = L[i].replace(/\r$/, "") + " " + s + cr; };
const read = (f) => readFileSync(f, "utf8").replace(/\r/g, "").replace(/\s*\n\s*/g, " ").replace(/\s+/g, " ");
const pin = (dir) => {
  const r = read(`proof/growth/${dir}/README.md`);
  const at = r.lastIndexOf("Code commit `");
  let end = r.indexOf("`.", r.indexOf("Re-proof: `", at)) + 2;
  if (at < 0 || end < 2) throw new Error(dir + " pin");
  return r.slice(at, end);
};

// C-11: gap -> partial.
const ci = find("C-11");
const oldState = "State: gap (assessed 2026-09-10). No geometric or dimensional constraint solver exists. Wall-hosted dimensions report geometry; they do not drive it.";
if (!L[ci].includes(oldState)) throw new Error("C-11 state text");
const rd = read("proof/growth/2026-10-30-c11-parameters/README.md");
const a = rd.indexOf("State: partial (assessed 2026-10-30).");
const b = rd.indexOf(" [section 02]", a);
if (a < 0 || b < 0) throw new Error("C-11 proposed text");
let state = rd.slice(a, b);
const pa = rd.indexOf("Pin: Code commit `");
const pb = rd.indexOf("`.", rd.indexOf("Proof: `", pa)) + 2;
if (pa < 0 || pb < 2) throw new Error("C-11 pin");
const cpin = rd.slice(pa + 5, pb);
state += " Before 2026-10-30: no geometric or dimensional constraint solver existed. (w-editor 2026-10-30, wave 38; Jev review pending.) " + cpin;
ascii("C-11", state);
L[ci] = L[ci].replace(oldState, state);

const row = { "C-05": "c11-reprove-C-05", "C-06": "c11-reprove-C-06", "C-10": "c11-reprove-C-10", "D-07": "c11-reprove-D-07" };
for (const [id, d] of Object.entries(row)) {
  ap(id, `Re-run 2026-10-30 (w-editor, wave 38, after the C-11 parameters work changed this row's files): harness copied unchanged, PASS at desktop 1280x800 and tablet 834x1112. ${pin("2026-10-30-" + d)}`);
}

// Counts: partial 131 -> 132, gap 148 -> 147, coverage 207 -> 208.
const swap = (idx, x, y) => { if (!L[idx].includes(x)) throw new Error("missing: " + x); L[idx] = L[idx].replace(x, y); };
const ri = L.findIndex((l) => l.startsWith("Current reconciliation, 2026-10-29:"));
swap(ri, "**207 / 375 state coverage = 76 verified + 131 partial**; planned 0, gaps 148,", "**208 / 375 state coverage = 76 verified + 132 partial**; planned 0, gaps 147,");
L[ri] = L[ri].replace(/\r?$/, (m) => " Wave 38: C-11 parameters gap to partial (w-editor); C-05 C-06 C-10 D-07 re-proved." + m);
const pi = L.findIndex((l) => l.startsWith("| partial | 131 |")); L[pi] = L[pi].replace("| partial | 131 |", "| partial | 132 |");
const gi = L.findIndex((l) => l.startsWith("| gap | 148 |")); L[gi] = L[gi].replace("| gap | 148 |", "| gap | 147 |");
writeFileSync(p, L.join("\n"));
console.log("ok");
