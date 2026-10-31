// Wave 37 (2026-10-30): w-services R-12 outside GLB federation (R-12 stays partial).
import { readFileSync, writeFileSync } from "node:fs";
const p = "PROFESSIONAL-A-Z-CHECKLIST.md";
const L = readFileSync(p, "utf8").split("\n");
const find = (id) => { const i = L.findIndex((l) => /^- \[[ x]\] \*\*/.test(l) && l.includes(`**${id} `)); if (i < 0) throw new Error(id); return i; };
const ap = (id, s) => { if (/[^\x20-\x7e]/.test(s)) throw new Error(`${id} ascii ${s.match(/.{20}[^\x20-\x7e]/)}`); const i = find(id); const cr = L[i].endsWith("\r") ? "\r" : ""; L[i] = L[i].replace(/\r$/, "") + " " + s + cr; };

ap("R-12", "Update 2026-10-30 (w-services, wave 37; stays partial): an outside GLB file the person supplies can be federated as model B (a file input in the Federate panel). It is read by an own reader with no package added (triangles placed by the file's node transforms, in metres), identified by the SHA-256 of its bytes and its file name, and refused in words when it is not a whole self-contained GLB (not a GLB, wrong length, an external file, sparse or compressed data, a node loop, over 40 MB or 4 million vertices). At desktop 1280x800 and tablet 834x1112 with a synthetic hand-made GLB (14 checks, 0 browser errors): its extents equal the hand transform of its bounds, the stated gap is the gap between the hand boxes, the hall's far top corner lands at the hand-calculated (35, 2.9, -14) m on a drawn vertex 0.000 m away, a saved alignment asks for the file again after a reload and puts back its version, discipline, origin and rotation, a file 1 mm longer with the same name reads as changed, and an IFC text file and an external-uri GLB are refused; red with the translation, the identity, the id, the units, the refusal and the restore each broken (6 breaks at both sizes); 8 unit tests, 27 deliberate breaks all caught. Code commit `63da94bd4`. Proof: `proof/growth/2026-10-30-review3d-R-12-glb/README.md`. Remaining now: no IFC; origins are typed and not read from a georeference; the overlap is of bounding boxes with no clash check; the point check measures to the nearest drawn vertex; only a synthetic GLB was tried, no real export from a design tool; the Federate panel's introduction still says 'bundled model'; the backup holds the alignment, not the models.");

const ri = L.findIndex((l) => l.startsWith("Current reconciliation, 2026-10-29:"));
L[ri] = L[ri].replace(/\r?$/, (m) => " Wave 37: R-12 outside GLB federation (stays partial)." + m);
writeFileSync(p, L.join("\n"));
console.log("ok");
