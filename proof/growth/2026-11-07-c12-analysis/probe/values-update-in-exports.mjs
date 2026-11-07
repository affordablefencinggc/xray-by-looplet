// C-12 analysis, the clause "annotation values update": does a changed measurement reach the file that is plotted? Builds the demonstration house with three dimensions on its first wall's line: the wall's own hosted
// dimension, a free dimension ATTACHED to the wall's two ends (it follows them), and a free dimension of FIXED points of the same length. Writes the real PDF and the real DXF, lengthens Wall 1 from 9000 to 9500 mm
// through revise() (the call every edit makes), writes both again, and reads the dimension readings back out of the PDF (pdf.js, through the test reader) and out of the DXF (TEXT entities). Node only, no browser.
//
//   node --experimental-strip-types --no-warnings values-update-in-exports.mjs      writes values-update-in-exports.out.txt next to this file
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { demonstration, revise, validateProject } from "../../../../src/studio/architect/model.ts";
import { exportDrawingPdf } from "../../../../src/studio/architect/sheets.ts";
import { exportDxf } from "../../../../src/studio/architect/exchange.ts";
import { pdfAllTextRuns } from "../../../../src/studio/architect/pdfTestReader.ts";

const out = [];
const say = (line = "") => { out.push(line); console.log(line); };
const p0 = demonstration("c12-values-update"), level = p0.levels[0].id, wall = p0.walls[0];
p0.freeDimensions = [
  { id: "attached", revision: 1, levelId: level, a: [...wall.a], b: [...wall.b], offset: 650, aRef: { id: wall.id, end: "a" }, bRef: { id: wall.id, end: "b" } },
  { id: "fixed", revision: 1, levelId: level, a: [0, -1500], b: [9000, -1500], offset: 650 },
];
const before = validateProject(p0);
const after = revise(before, { ...before, walls: before.walls.map((w) => (w.id === wall.id ? { ...w, b: [9500, 0] } : w)) });
const length = (w) => Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);

function dxfTexts(dxf) {
  const lines = (Array.isArray(dxf) ? dxf.join("\n") : String(dxf)).split(/\r?\n/), found = [];
  let current = null;
  for (let i = 0; i + 1 < lines.length; i += 2) {
    const code = lines[i].trim(), value = lines[i + 1];
    if (code === "0") { if (current) found.push(current); current = value.trim() === "TEXT" ? { text: "" } : null; }
    else if (current && code === "1") current.text = value;
  }
  if (current) found.push(current);
  return found.map((t) => t.text);
}
const readings = (texts) => texts.filter((t) => /^\d{3,6}$/.test(t)).sort();
const tally = (list) => list.reduce((m, t) => ({ ...m, [t]: (m[t] ?? 0) + 1 }), {});

say(`Wall 1 before: ${length(before.walls[0])} mm; after: ${length(after.walls[0])} mm`);
const stored = (project, id) => project.freeDimensions.find((d) => d.id === id);
say(`attached free dimension stored points before ${JSON.stringify([stored(before, "attached").a, stored(before, "attached").b])}, after ${JSON.stringify([stored(after, "attached").a, stored(after, "attached").b])}`);
say(`fixed free dimension stored points before ${JSON.stringify([stored(before, "fixed").a, stored(before, "fixed").b])}, after ${JSON.stringify([stored(after, "fixed").a, stored(after, "fixed").b])}`);
for (const [name, project] of [["before", before], ["after", after]]) {
  const pdf = readings((await pdfAllTextRuns(await exportDrawingPdf(project))).map((r) => r.text));
  const dxf = readings(dxfTexts(await exportDxf(project)));
  say(`${name.padEnd(6)} PDF dimension readings ${JSON.stringify(tally(pdf))}`);
  say(`${name.padEnd(6)} DXF dimension readings ${JSON.stringify(tally(dxf))}`);
}
say("Reading it: the hosted dimension of Wall 1 and the attached free dimension are two readings of the wall's length; the fixed free dimension is a reading of its own two points.");
writeFileSync(join(import.meta.dirname, "values-update-in-exports.out.txt"), out.join("\n") + "\n");
