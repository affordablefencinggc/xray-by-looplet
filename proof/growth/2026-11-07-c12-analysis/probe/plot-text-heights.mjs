// C-12 analysis, the clause "plot legibly at scale": how tall does the text come out on paper? Builds one synthetic design (the demonstration house, a free dimension, four notes of 1.5, 2.5, 3.5 and 5 mm), sets the
// sheet scale, writes the REAL PDF (exportDrawingPdf) and the REAL DXF (exportDxf) with the app's own exporters, reads the text back out of the PDF (pdf.js, through the test reader) and out of the DXF (TEXT entities,
// group 1 text, group 40 height), and prints the height each kind of text has on paper. Nothing is changed in the app; node only, no browser.
//
//   node --experimental-strip-types --no-warnings plot-text-heights.mjs      writes plot-text-heights.out.txt and plot-text-heights.json next to this file
//
// A PDF font size is the em size. The sheet embeds a subset of LiberationSans (pdfFonts.ts); the probe measures the font file's own capital height and digit height (OS/2 capHeight and the glyph 0) and prints the height of the
// capitals (for letters) or of the digits (for a dimension reading) next to the em size. A DXF TEXT height (group 40) is the capital height.
// On paper at 1:N a DXF text of height h model millimetres is h / N millimetres tall (the file is written in model millimetres, 1 unit = 1 mm).
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import * as fontkitModule from "@pdf-lib/fontkit";
import { demonstration, validateProject } from "../../../../src/studio/architect/model.ts";
import { exportDrawingPdf } from "../../../../src/studio/architect/sheets.ts";
import { exportDxf } from "../../../../src/studio/architect/exchange.ts";
import { pdfAllTextRuns } from "../../../../src/studio/architect/pdfTestReader.ts";

const fontkit = fontkitModule.default ?? fontkitModule;
const font = fontkit.create(readFileSync(new URL("../../../../public/pdfjs/standard_fonts/LiberationSans-Regular.ttf", import.meta.url)));
const CAP = font.capHeight / font.unitsPerEm, DIGIT = font.glyphForCodePoint(48).bbox.maxY / font.unitsPerEm;
const PT_TO_MM = 25.4 / 72;
const SCALES = [20, 50, 100, 200, 500];
const NOTE_HEIGHTS = [1.5, 2.5, 3.5, 5];
const round = (n, d = 2) => Math.round(n * 10 ** d) / 10 ** d;

function design(scale) {
  const p = demonstration("c12-plot-legibility"), level = p.levels[0].id;
  p.sheet = { ...p.sheet, scale: String(scale) };
  p.freeDimensions = [{ id: "probe-free", revision: 1, levelId: level, a: [0, -1500], b: [7300, -1500], offset: 650 }];
  p.placedNotes = NOTE_HEIGHTS.map((h, i) => ({ id: `probe-note-${i}`, revision: 1, levelId: level, point: [1000, 7000 + i * 1500], text: `NOTE ${h} MM`, heightMm: h }));
  return validateProject(p);
}
const kindOf = (text) => (/^NOTE [\d.]+ MM$/.test(text) ? "note" : /^\d{3,6}$/.test(text) ? "dimension reading" : "other");

function dxfTexts(dxf) {
  const lines = (Array.isArray(dxf) ? dxf.join("\n") : String(dxf)).split(/\r?\n/), out = [];
  let current = null;
  for (let i = 0; i + 1 < lines.length; i += 2) {
    const code = lines[i].trim(), value = lines[i + 1];
    if (code === "0") { if (current) out.push(current); current = value.trim() === "TEXT" ? { text: "", height: NaN } : null; }
    else if (current && code === "1") current.text = value;
    else if (current && code === "40") current.height = Number(value);
  }
  if (current) out.push(current);
  return out;
}

const report = [], text = [];
const say = (line = "") => { text.push(line); console.log(line); };
for (const scale of SCALES) {
  let project;
  try { project = design(scale); } catch (error) { say(`1:${scale}  the design was refused at this sheet scale: ${String(error.message).slice(0, 200)}`); report.push({ scale, refused: String(error.message).slice(0, 300) }); continue; }
  const pdf = await exportDrawingPdf(project), runs = await pdfAllTextRuns(pdf);
  const dxf = dxfTexts(await exportDxf(project));
  say(`=== sheet scale 1:${scale} (A3), PDF ${pdf.length} bytes, ${runs.length} text runs; DXF ${dxf.length} TEXT entities`);
  const bySize = (list, sizeOf) => {
    const groups = new Map();
    for (const item of list) { const key = `${kindOf(item.text)}|${round(sizeOf(item), 3)}`; const g = groups.get(key) ?? { kind: kindOf(item.text), size: round(sizeOf(item), 3), texts: [] }; g.texts.push(item.text); groups.set(key, g); }
    return [...groups.values()].sort((a, b) => a.kind.localeCompare(b.kind) || a.size - b.size);
  };
  const pdfRows = bySize(runs, (r) => r.size).map((g) => ({ kind: g.kind, pt: g.size, emMm: round(g.size * PT_TO_MM), capMm: round(g.size * PT_TO_MM * (g.kind === "dimension reading" ? DIGIT : CAP)), count: g.texts.length, sample: [...new Set(g.texts)].slice(0, 4) }));
  const dxfRows = bySize(dxf, (t) => t.height).map((g) => ({ kind: g.kind, modelMm: g.size, paperCapMm: round(g.size / scale), count: g.texts.length, sample: [...new Set(g.texts)].slice(0, 4) }));
  say(`  PDF text (font size = em; LiberationSans capitals = ${round(CAP, 3)} em, digits = ${round(DIGIT, 3)} em, measured from the font file):`);
  for (const r of pdfRows) say(`    ${r.kind.padEnd(18)} ${String(r.pt).padStart(7)} pt = ${String(r.emMm).padStart(5)} mm em, ${String(r.capMm).padStart(5)} mm ${r.kind === "dimension reading" ? "digits" : "capitals"}   x${r.count}   ${JSON.stringify(r.sample)}`);
  say("  DXF TEXT (height = capitals, model mm; on paper at this scale = height / scale):");
  for (const r of dxfRows) say(`    ${r.kind.padEnd(18)} ${String(r.modelMm).padStart(8)} model mm -> ${String(r.paperCapMm).padStart(5)} mm on paper   x${r.count}   ${JSON.stringify(r.sample)}`);
  report.push({ scale, pdf: pdfRows, dxf: dxfRows });
  say();
}
say("Summary: the dimension reading's height on paper (digits in the PDF, TEXT height in the DXF), per sheet scale");
say("  scale   PDF digits     DXF text       (2.5 mm is the smallest character height of the ISO 3098 series as I know it; the pass mark is the owner's)");
for (const r of report) {
  if (r.refused) continue;
  const pdfDim = r.pdf.find((x) => x.kind === "dimension reading"), dxfDim = r.dxf.find((x) => x.kind === "dimension reading");
  say(`  1:${String(r.scale).padEnd(5)} ${String(pdfDim?.capMm ?? "-").padStart(8)} mm   ${String(dxfDim?.paperCapMm ?? "-").padStart(8)} mm`);
}
// The files are kept ASCII (the PDF carries a superscript 2 in an area text): a character above 127 is written as its \u escape.
const ascii = (s) => s.replace(/[^\x00-\x7F]/g, (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"));
writeFileSync(join(import.meta.dirname, "plot-text-heights.out.txt"), ascii(text.join("\n") + "\n"));
writeFileSync(join(import.meta.dirname, "plot-text-heights.json"), ascii(JSON.stringify({ constants: { PT_TO_MM, CAP, DIGIT, font: font.postscriptName, unitsPerEm: font.unitsPerEm }, scales: SCALES, noteHeightsMm: NOTE_HEIGHTS, report }, null, 2) + "\n"));
