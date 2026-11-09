// Q-04 analysis probe: what the Model viewer's mesh check (analyzeModelIntegrity: "floating faces" and "duplicate surfaces") says about solids that are broken in the ways the sentence names
// ("invalid solids ... missing faces"). Plain node over the app's own function; the box and the faults are written here as plain numbers.
//   node --experimental-strip-types probe-mesh-check.mjs   (prints a table and writes probe-mesh-check.json)
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { analyzeModelIntegrity } from "../../../../src/studio/modelIntegrity.ts";

// A unit box as 8 vertices and 12 triangles (two per side), wound outwards.
const V = [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]];
const T = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]];
const mesh = (id, tris, verts = V) => ({ id, label: id, positions: verts.flat(), indices: tris.flat() });
const openEdges = (tris) => { const n = new Map(); for (const t of tris) for (let i = 0; i < 3; i++) { const a = t[i], b = t[(i + 1) % 3], k = a < b ? `${a}-${b}` : `${b}-${a}`; n.set(k, (n.get(k) ?? 0) + 1); } return [...n.values()].filter((c) => c === 1).length; };
const cases = [
  { id: "closed-box", what: "a closed unit box (12 triangles)", meshes: [mesh("box", T)], truth: `closed: ${openEdges(T)} edges used by one triangle` },
  { id: "missing-face", what: "the top face (2 triangles) removed", meshes: [mesh("box", T.filter((_, i) => i !== 2 && i !== 3))], truth: `open: ${openEdges(T.filter((_, i) => i !== 2 && i !== 3))} edges used by one triangle (a hole in the solid)` },
  { id: "flipped-face", what: "the top face wound the wrong way (an inverted normal)", meshes: [mesh("box", T.map((t, i) => (i === 2 || i === 3 ? [t[0], t[2], t[1]] : t)))], truth: "closed but one side faces inwards" },
  { id: "duplicated-face", what: "the top face present twice in one mesh", meshes: [mesh("box", [...T, T[2], T[3]])], truth: "a surface doubled" },
  { id: "two-boxes-same-place", what: "the same box twice as two parts (a duplicated wall)", meshes: [mesh("box-a", T), mesh("box-b", T)], truth: "two solids in the same place" },
  { id: "stray-triangle-own-part", what: "a small triangle far from the box, as a part of its own", meshes: [mesh("box", T), { id: "stray", label: "stray", positions: [5, 5, 5, 5.1, 5, 5, 5, 5.1, 5], indices: [0, 1, 2] }], truth: "a detached face (a separate part)" },
  { id: "stray-triangle-same-part", what: "a small triangle far from the box, inside the box's own mesh", meshes: [mesh("box", [...T, [8, 9, 10]], [...V, [5, 5, 5], [5.1, 5, 5], [5, 5.1, 5]])], truth: "a detached face (inside one part)" },
  { id: "degenerate-triangle", what: "a triangle with two equal corners", meshes: [mesh("box", [...T, [0, 0, 1]])], truth: "a zero-area face" },
];
const rows = [];
for (const c of cases) {
  const r = analyzeModelIntegrity(c.meshes, { tolerance: 0.001 });
  rows.push({ id: c.id, what: c.what, truth: c.truth, scanned: r.scannedFaces, skipped: r.skippedFaces, findings: r.findings.map((f) => f.kind), warnings: r.warnings });
  console.log(`${c.id.padEnd(22)} truth: ${c.truth.padEnd(70)} | mesh check: scanned ${r.scannedFaces}, skipped ${r.skippedFaces}, findings ${r.findings.length ? r.findings.map((f) => f.kind).join(", ") : "(none)"}`);
}
writeFileSync(join(import.meta.dirname, "probe-mesh-check.json"), JSON.stringify({ schema: "xray.q04-mesh-probe/v1", rows }, null, 2) + "\n");
