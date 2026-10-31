// Wave 36 (2026-10-30): w-editor C-10 blocks verified; C-05 C-06 D-07 D-13 D-15 re-proved by w-editor at 62a6a4e97.
import { readFileSync, writeFileSync } from "node:fs";
const p = "PROFESSIONAL-A-Z-CHECKLIST.md";
let text = readFileSync(p, "utf8");
const L = text.split("\n");
const find = (id) => { const i = L.findIndex((l) => /^- \[[ x]\] \*\*/.test(l) && l.includes(`**${id} `)); if (i < 0) throw new Error(id); return i; };
const ascii = (id, s) => { if (/[^\x20-\x7e]/.test(s)) throw new Error(`${id} ascii ${s.match(/.{20}[^\x20-\x7e]/)}`); };
const ap = (id, s) => { ascii(id, s); const i = find(id); const cr = L[i].endsWith("\r") ? "\r" : ""; L[i] = L[i].replace(/\r$/, "") + " " + s + cr; };
const read = (f) => readFileSync(f, "utf8").replace(/\r/g, "").replace(/\s*\n\s*/g, " ").replace(/\s+/g, " ");
const pin = (dir, sha) => {
  const r = read(`proof/growth/${dir}/README.md`);
  const at = r.lastIndexOf("Code commit `" + sha);
  let end = r.indexOf("`.", r.indexOf("Re-proof: `", at)) + 2;
  if (at < 0 || end < 2) throw new Error(dir + " pin");
  return r.slice(at, end);
};
const SHA = "62a6a4e97";

// C-10: tick and state.
const ci = find("C-10");
const oldState = "State: gap (assessed 2026-09-10). No block, symbol or instance definition exists.";
if (!L[ci].includes(oldState)) throw new Error("C-10 state text");
const newState = "State: verified (w-editor 2026-10-30, judged verified by the chief; Jev review pending). A design holds block definitions and instances; a block is made from selected drawn shapes with a base point and attributes, inserted with a place, turn and scale, redefined with every instance following and keeping its own attribute values for the tags that remain, exploded into drawn shapes, and deleted only when unused; an issue freezes blocks, and the revision delta and the issued-versus-model check see them; DXF writes and reads BLOCK, ATTDEF, INSERT and ATTRIB (read back by ezdxf), an unchanged file restores exactly and a changed block is read as geometry. Browser journey 86 checks at 1280x800 and 834x1112 with real pointer and keyboard input, 16 deliberate breaks at both sizes all caught, 54 unit mutations all caught, prior-code check red; the chief re-ran the journey on the wave 36 merged tree, PASS at both sizes. Limits: no nested blocks, drafted shapes only (not walls, openings, text or dimensions), one scale per instance, insertion by typed place (no click-to-place, no block library shared between designs), plain-text attributes, an exploded instance loses its attribute values, DXF read by ezdxf and not a CAD application, DWG translator not checked. Before 2026-10-30: no block, symbol or instance definition existed. Chief re-run: `proof/growth/2026-10-30-wave36-reprove-C-10/README.md`. Code commit `62a6a4e97`. Code: `src/studio/architect/blockSchema.ts`; `src/studio/architect/blockGeometry.ts`; `src/studio/architect/blocks.ts`; `src/studio/architect/BlocksSection.tsx`; `src/studio/architect/dxfBlocks.ts`; `src/studio/architect/model.ts`; `src/studio/architect/exchange.ts`; `src/studio/architect/drawing.ts`; `src/studio/architect/issueHistory.ts`; `src/studio/architect/annotationDelta.ts`. Proof: `proof/growth/2026-10-30-c10-blocks/README.md`.";
ascii("C-10", newState);
L[ci] = L[ci].replace("- [ ] **C-10 ", "- [x] **C-10 ").replace(oldState, newState);

const row = { "C-05": "c10-reprove-C-05", "C-06": "c10-reprove-C-06", "D-07": "c10-reprove-D-07", "D-13": "c10-reprove-D-13", "D-15": "c10-reprove-D-15" };
for (const [id, d] of Object.entries(row)) {
  ap(id, `Re-run 2026-10-30 (w-editor, wave 36, after the C-10 blocks work changed this row's files): harness copied unchanged, PASS at desktop 1280x800 and tablet 834x1112. ${pin("2026-10-30-" + d, SHA)}`);
}

// Counts: reconciliation line, state table, ticked list.
const swap = (idx, a, b) => { if (!L[idx].includes(a)) throw new Error("missing: " + a); L[idx] = L[idx].replace(a, b); };
const ri = L.findIndex((l) => l.startsWith("Current reconciliation, 2026-10-29:"));
swap(ri, "**206 / 375 state coverage = 75 verified + 131 partial**; planned 0, gaps 149,", "**207 / 375 state coverage = 76 verified + 131 partial**; planned 0, gaps 148,");
L[ri] = L[ri].replace(/\r?$/, (m) => " Wave 36: C-10 blocks verified (w-editor, re-run by the chief on the merged tree); C-05 C-06 D-07 D-13 D-15 re-proved." + m);
const vi = L.findIndex((l) => l.startsWith("| verified | 75 |")); L[vi] = L[vi].replace("| verified | 75 |", "| verified | 76 |");
const gi = L.findIndex((l) => l.startsWith("| gap | 149 |")); L[gi] = L[gi].replace("| gap | 149 |", "| gap | 148 |");
const ti = L.findIndex((l) => l.includes("rows carry a verified state, and 75 rows are ticked:"));
L[ti] = L[ti].replace("75 rows are ticked:", "76 rows are ticked:").replace(/\*\*75 A(.)Z rows/, "**76 A$1Z rows");
if (!L[ti].includes("`C-09`, `C-14`")) throw new Error("ticked list C-09");
L[ti] = L[ti].replace("`C-09`, `C-14`", "`C-09`, `C-10`, `C-14`");
writeFileSync(p, L.join("\n"));

// Crosswalk test and validation.json.
const tp = "planning/professional-coverage/audit-crosswalk.test.mjs";
let t = readFileSync(tp, "utf8");
const n = t.split('"C-09", "C-14"').length - 1;
if (n < 1) throw new Error("crosswalk list");
t = t.split('"C-09", "C-14"').join('"C-09", "C-10", "C-14"');
t = t.replace("assert.equal(verified.length, 75);", "assert.equal(verified.length, 76);")
  .replace("<strong>75</strong><span>Acceptance rows checked</span>", "<strong>76</strong><span>Acceptance rows checked</span>")
  .replace("<strong>75</strong><span>Rows assessed as verified</span>", "<strong>76</strong><span>Rows assessed as verified</span>")
  .replace("assert.equal(validation.verifiedRequirements, 75);", "assert.equal(validation.verifiedRequirements, 76);");
writeFileSync(tp, t);
const vp = "planning/professional-coverage/validation.json";
writeFileSync(vp, readFileSync(vp, "utf8").replace('"verifiedRequirements": 75,', '"verifiedRequirements": 76,'));
console.log("ok, crosswalk list occurrences:", n);
