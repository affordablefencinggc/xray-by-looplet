// EXTENDED 2026-11-08 (w-editor, the IFC report's collective line): this is proof/growth/2026-11-08-i14-analysis/probe/carry-matrix.ts with two changes (the exact diff -u is in ../diffs/): the IFC report's collective line, the
// editable-design entry, is recognised the way the PDF's is, and the probe ENDS by asserting that no report leaves a dropped category named nowhere (exit 1 if one does). Run on the code before the line existed it reads
// 7 named nowhere for the IFC (carry-matrix.before.out.txt, exit 1); after it, 0 (carry-matrix.out.txt, exit 0). The method and everything else are the original's:
//
// I-14 analysis (2026-11-08): "Every conversion lists supported scope and detected losses". The journeys hold each report against its file on the DEMONSTRATION design. This probe asks the other half: for a design
// that holds a little of everything, which parts of the design does each export DROP, and does that format's report say so?
//
// Method (no report text is trusted): a category is CARRIED by an export when the exported file changes if the category is changed in (or taken out of) the design. The base design is the rich design fixture
// (three layers, curves, a block twice, notes, free dimensions, an issued set, a saved alteration draft) plus a rectangle room driven by parameters, a project origin and a local origin, a plot style, a wall rate,
// the design's notes, a drafted line and circle, exported by the application's own exporters (exportDxf, exportIfc, exportDrawingPdf, exportReferenceGeoJson). Each category is changed in a copy and the copy
// exported again. Files are compared as the file (GeoJSON), as the file without the embedded-model comment lines (DXF "drawn"; the embedded model carries the whole design for X-Ray itself and is reported
// separately), as the IFC text and, for the PDF, as every inflated TEXT stream (the page content: the operators with their coordinates, colours, widths and text; a binary font program is left out because one
// differed between two exports of the same design in some runs and not in others, probably a time the font subsetter writes). The only things normalised are the two time stamps the exporters write (the IFC FILE_NAME time and the PDF CreationDate and ModDate, found by comparing exports a second
// apart); an export run twice on the same design a second apart must then give the same file, and an unchanged copy must too (the control line), or the comparison would be noise, and the probe says so. Then the format's own report (conversionReport / geoJsonReport, for this very design) is searched for an entry that names the category: a short word
// pattern per category, and the matched fragment is printed so a reader can judge the match instead of trusting it. Result per format and category: carried; not carried and the report names it (a match to
// judge); NOT carried and the report is SILENT.
//
//   run from the repository root:  node --experimental-strip-types --no-warnings proof/growth/2026-11-08-i14-ifc-collective/probe/carry-matrix.ts [--out=carry-matrix.before.out.txt]      writes carry-matrix.out.txt (or the name given) next to this file
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { richDesign } from "../../../../src/studio/architect/richDesign.fixture.ts";
import { revise, validateProject, type ArchitectProject } from "../../../../src/studio/architect/model.ts";
import { addRectangleRoom } from "../../../../src/studio/architect/parameters.ts";
import { addLocalOrigin, setProjectOrigin } from "../../../../src/studio/architect/coordinateSystems.ts";
import { exportDxf } from "../../../../src/studio/architect/exchange.ts";
import { exportIfc } from "../../../../src/studio/architect/ifc.ts";
import { exportDrawingPdf } from "../../../../src/studio/architect/sheets.ts";
import { exportReferenceGeoJson } from "../../../../src/studio/architect/geoJsonExchange.ts";
import { conversionReport } from "../../../../src/studio/architect/conversionReport.ts";
import { geoJsonReport } from "../../../../src/studio/architect/exchangeReports.ts";
import { contentStreams } from "../../2026-10-27-c13-plot-styles/browser/pdf-marks.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const lines: string[] = [];
const say = (t = "") => { const s = [...t].map((c) => (c.charCodeAt(0) > 126 ? "?" : c)).join(""); lines.push(s); console.log(s); };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ---- the base design ----
function base(): ArchitectProject {
  let p: ArchitectProject = richDesign("i14-carry");
  const level = p.levels[0]!.id;
  p = addRectangleRoom(p, { levelId: level, origin: [40000, 0], widthName: "Width", width: 4000, depthName: "Depth", depth: 3000 }).project;
  p = revise(p, setProjectOrigin(p, { easting: 500000, northing: 6900000, height: 12 }));
  p = revise(p, addLocalOrigin(p, "Site A", 1000, 2000, 15).draft);
  const q = structuredClone(p);
  q.plotStyles = { wall: { colour: "#112233", weightMm: 0.5 }, hatch: { weightMm: 0.18 } };
  const layer = q.walls[0]!.layers[0]!; layer.rateM2 = 85; layer.supplierReference = "SUP-1"; layer.rateRevision = "R1";
  q.notes = "Design notes for the probe.";
  q.lines.push({ id: "00000000-0000-4000-8000-000000000f01", revision: 1, levelId: level, a: [100, 100], b: [900, 300] });
  q.circles.push({ id: "00000000-0000-4000-8000-000000000f02", revision: 1, levelId: level, center: [3000, -2600], radius: 250 });
  return validateProject(revise(p, q));
}

// ---- categories: how each is changed in a copy, and which words in a report would name it ----
type Cat = { key: string; label: string; present: (p: ArchitectProject) => boolean; change: (q: any) => void; words: RegExp };
const bump = (list: any[], f: (e: any) => void) => { for (const e of list ?? []) f(e); };
const CATS: Cat[] = [
  { key: "layers-thickness", label: "wall layer build-ups (thickness)", present: () => true, change: (q) => bump(q.walls, (w) => bump(w.layers, (l) => { l.thickness += 7; })), words: /build-?ups?|layer thickness|\bwalls?\b/i },
  { key: "openings", label: "doors and windows", present: (p) => p.openings.length > 0, change: (q) => { q.openings = []; }, words: /\b(doors?|windows?|openings?)\b/i },
  { key: "slabs", label: "slabs", present: (p) => p.slabs.length > 0, change: (q) => { q.slabs = []; }, words: /\bslabs?\b/i },
  { key: "roofs", label: "roofs", present: (p) => p.roofs.length > 0, change: (q) => { q.roofs = []; }, words: /\broofs?\b/i },
  { key: "roomTags", label: "room tags", present: (p) => p.roomTags.length > 0, change: (q) => { q.roomTags = []; }, words: /\brooms?\b/i },
  { key: "dimensions", label: "wall dimensions", present: (p) => p.dimensions.length > 0, change: (q) => { q.dimensions = []; }, words: /\bdimensions?\b/i },
  { key: "freeDimensions", label: "free dimensions", present: (p) => (p.freeDimensions?.length ?? 0) > 0, change: (q) => { q.freeDimensions = []; }, words: /\bdimensions?\b/i },
  { key: "grids", label: "grid lines", present: (p) => p.grids.length > 0, change: (q) => { q.grids = []; }, words: /\bgrids?\b/i },
  { key: "lines", label: "drafted lines", present: (p) => p.lines.length > 0, change: (q) => { q.lines = []; }, words: /\bdraft/i },
  { key: "circles", label: "drafted circles", present: (p) => p.circles.length > 0, change: (q) => { q.circles = []; }, words: /\bcircles?\b/i },
  { key: "polylines", label: "polylines", present: (p) => (p.polylines?.length ?? 0) > 0, change: (q) => { q.polylines = []; }, words: /\bpolylines?\b/i },
  { key: "splines", label: "splines", present: (p) => (p.splines?.length ?? 0) > 0, change: (q) => { q.splines = []; }, words: /\bsplines?\b/i },
  { key: "blockInstances", label: "block instances", present: (p) => (p.blockInstances?.length ?? 0) > 0, change: (q) => { q.blockInstances = []; }, words: /\bblocks?\b/i },
  { key: "placedNotes", label: "placed notes", present: (p) => (p.placedNotes?.length ?? 0) > 0, change: (q) => { q.placedNotes = []; }, words: /\bnotes?\b|annotation/i },
  { key: "drawingLayers", label: "drawing layers (names)", present: (p) => (p.drawingLayers?.length ?? 0) > 0, change: (q) => bump(q.drawingLayers, (l) => { l.name = l.name + "Z"; }), words: /drawing layers?|layer names?|hidden layers?|\blayers\b/i },
  { key: "plotStyles", label: "plot styles (pen colours and weights)", present: (p) => Boolean(p.plotStyles), change: (q) => { delete q.plotStyles; }, words: /plot styles?|pen colours?/i },
  { key: "parameters", label: "parameters and constraints (design intent)", present: (p) => (p.parameters?.length ?? 0) > 0, change: (q) => { delete q.parameters; delete q.constraints; }, words: /parameters?|constraints?/i },
  { key: "coordinates", label: "project origin and local origins", present: (p) => Boolean(p.coordinateSystems), change: (q) => { delete q.coordinateSystems; }, words: /origin|coordinate|\bUCS\b/i },
  { key: "lifecycle", label: "element status (existing, new, demolished)", present: (p) => p.walls.some((w) => w.lifecycle), change: (q) => bump([...q.walls, ...q.openings, ...q.slabs, ...q.roofs], (e) => { delete e.lifecycle; }), words: /\b(existing|demolish\w*|lifecycle|status)\b/i },
  { key: "rates", label: "rates and supplier references", present: (p) => p.walls.some((w) => w.layers.some((l) => l.rateM2 !== null)), change: (q) => bump(q.walls, (w) => bump(w.layers, (l) => { l.rateM2 = null; l.supplierReference = ""; l.rateRevision = ""; })), words: /\brates?\b|\bcost|supplier/i },
  { key: "issues", label: "the issued drawing set (revision history)", present: (p) => (p.issues?.length ?? 0) > 0, change: (q) => { q.issues = []; delete q.alterationDrafts; }, words: /\bissue|revision history/i },
  { key: "alterationDrafts", label: "a saved alteration draft", present: (p) => (p.alterationDrafts?.length ?? 0) > 0, change: (q) => { delete q.alterationDrafts; }, words: /alteration/i },
  { key: "designNotes", label: "the design's free-text notes", present: (p) => Boolean(p.notes), change: (q) => { q.notes = ""; }, words: /design notes|free-text/i },
  { key: "address", label: "project address and design revision", present: (p) => Boolean(p.address), change: (q) => { q.address = "Elsewhere"; q.designRevision = "Z"; }, words: /address|design revision/i },
];

// ---- canonical file forms (only the two time stamps are normalised) ----
const normIfc = (t: string) => t.replace(/(FILE_NAME\('[^']*',')[^']*(')/, "$1<time>$2");
const normPdf = (t: string) => t.replace(/\/(ModDate|CreationDate) \(D:[^)]*\)/g, "/$1 (D:<time>)");
const strongDxf = (t: string) => t.replace(/^999\r?\nXRAY_MODEL:.*(\r?\n|$)/gm, "");
type Forms = { dxfDrawn: string; dxfAll: string; ifc: string; ifcRaw: string; pdf: string; pdfRaw: string; geo: string };
const guard = async <T,>(f: () => T | Promise<T>): Promise<string> => { try { return String(await f()); } catch (e) { return "REFUSED: " + (e as Error).message; } };
async function forms(p: ArchitectProject): Promise<Forms> {
  const dxf = await guard(() => exportDxf(p)), ifc = await guard(() => exportIfc(p)), geo = await guard(() => exportReferenceGeoJson(p, { longitude: 153.4, latitude: -28 }));
  // Page content and the object streams are text; a font program is binary (it holds NUL bytes) and one differed between two exports of the same design in some runs (probably a time the font subsetter writes), so it is left out of the compared form (the drawn text is still compared:
  // it is in the content streams as glyph ids).
  let pdfRaw = "", pdfText = "";
  try { const streams = contentStreams(await exportDrawingPdf(p)) as string[]; pdfRaw = streams.join("\n=== stream ===\n"); pdfText = streams.filter((s) => !s.includes("\u0000")).map(normPdf).join("\n=== stream ===\n"); } catch (e) { pdfRaw = pdfText = "REFUSED: " + (e as Error).message; }
  return { dxfDrawn: strongDxf(dxf), dxfAll: dxf, ifc: normIfc(ifc), ifcRaw: ifc, pdf: pdfText, pdfRaw, geo };
}

// ---- reports ----
type Entry = { id: string; where: "kept" | "lost"; short: string; detail: string };
function reportOf(format: string, p: ArchitectProject) {
  const r: any = format === "geo" ? geoJsonReport(p) : conversionReport(p, format as "dxf" | "ifc" | "pdf");
  return { name: r.name as string, scope: r.scope as string, entries: [...r.kept.map((e: any) => ({ id: e.id, where: "kept", short: e.short, detail: e.detail })), ...r.lost.map((e: any) => ({ id: e.id, where: "lost", short: e.short, detail: e.detail }))] as Entry[] };
}
const fragment = (text: string, re: RegExp) => { const m = re.exec(text); if (!m) return ""; const a = Math.max(0, m.index - 22), b = Math.min(text.length, m.index + m[0].length + 22); return (a > 0 ? "..." : "") + text.slice(a, b) + (b < text.length ? "..." : ""); };
function said(rep: ReturnType<typeof reportOf>, words: RegExp): string[] {
  const out: string[] = [];
  const s = fragment(rep.scope, words); if (s) out.push(`scope: "${s}"`);
  for (const e of rep.entries) { const f = fragment(`${e.short}: ${e.detail}`, words); if (f) out.push(`${e.id}(${e.where}): "${f}"`); }
  return out;
}

const FORMATS = [
  { key: "dxf", name: "DXF (the drawn entities, as another CAD application sees them; the embedded model is listed apart)", form: "dxfDrawn" as const },
  { key: "ifc", name: "IFC", form: "ifc" as const },
  { key: "pdf", name: "Sheet PDF (page content: every operator with its coordinates, colours, widths and drawn text; the binary font programs are left out)", form: "pdf" as const },
  { key: "geo", name: "GeoJSON reference lines", form: "geo" as const },
];

const p0 = base();
const f0 = await forms(p0);
await sleep(1100);
const f0b = await forms(p0);
say("I-14 analysis: which parts of a design does each export drop, and does its report say so?");
say(`Base design: ${p0.walls.length} walls, ${p0.openings.length} openings, ${p0.slabs.length} slab(s), ${p0.roofs.length} roof(s), ${p0.roomTags.length} room tags, ${p0.polylines?.length ?? 0} polylines, ${p0.splines?.length ?? 0} spline(s), ${p0.blockInstances?.length ?? 0} block instances, ${p0.placedNotes?.length ?? 0} placed notes, ${p0.drawingLayers?.length ?? 0} drawing layers, ${p0.dimensions.length} wall and ${p0.freeDimensions?.length ?? 0} free dimensions, ${p0.parameters?.length ?? 0} parameters, ${p0.constraints?.length ?? 0} constraints, ${p0.issues?.length ?? 0} issued set(s), ${p0.alterationDrafts?.length ?? 0} alteration draft(s), plot styles, a rate, a project origin and ${p0.coordinateSystems?.local.length ?? 0} local origin(s), a drafted line and circle.`);
say(`Determinism, two exports of the same design a second apart: IFC raw ${f0.ifcRaw === f0b.ifcRaw ? "equal" : "different"}, normalised ${f0.ifc === f0b.ifc ? "equal" : "DIFFERENT (the IFC comparison is noise)"}; PDF raw ${f0.pdfRaw === f0b.pdfRaw ? "equal" : "different"}, normalised ${f0.pdf === f0b.pdf ? "equal" : "DIFFERENT (the PDF comparison is noise)"}; DXF ${f0.dxfAll === f0b.dxfAll ? "equal" : "DIFFERENT"}; GeoJSON ${f0.geo === f0b.geo ? "equal" : "DIFFERENT"}.`);
const firstDifference = (name: string, a: string, b: string) => {
  if (a === b) return;
  const x = a.split("\n"), y = b.split("\n");
  for (let k = 0; k < Math.max(x.length, y.length); k++) if (x[k] !== y[k]) { say(`  first difference in ${name}, line ${k + 1}: A=${JSON.stringify((x[k] ?? "").slice(0, 150))} B=${JSON.stringify((y[k] ?? "").slice(0, 150))}`); return; }
};
firstDifference("normalised IFC", f0.ifc, f0b.ifc); firstDifference("normalised PDF", f0.pdf, f0b.pdf);
const fc = await forms(structuredClone(p0));
firstDifference("the unchanged copy's PDF", f0.pdf, fc.pdf);
say(`Control (an unchanged copy of the design, exported): DXF ${fc.dxfDrawn === f0.dxfDrawn ? "same" : "DIFFERENT"}, IFC ${fc.ifc === f0.ifc ? "same" : "DIFFERENT"}, PDF ${fc.pdf === f0.pdf ? "same" : "DIFFERENT"}, GeoJSON ${fc.geo === f0.geo ? "same" : "DIFFERENT"}; so a "carried" below is a real change in the file, not export noise. (The wall build-up row is the positive control: it must be carried by the DXF, IFC and PDF.)`);
say();

// ---- what each report says for this design ----
for (const f of FORMATS) {
  const rep = reportOf(f.key, p0);
  say(`REPORT ${rep.name} for this design`);
  say(`  scope: ${rep.scope}`);
  for (const e of rep.entries) say(`  [${e.where}] ${e.id}: ${e.short} -- ${e.detail}`.slice(0, 330));
  say();
}

type Row = { cat: Cat; carried: Record<string, boolean | null>; refused: Record<string, boolean>; embedded: boolean; said: Record<string, string[]> };
const rows: Row[] = [];
for (const cat of CATS) {
  if (!cat.present(p0)) { say(`(not present in the base design, not tested: ${cat.label})`); continue; }
  const q = structuredClone(p0); cat.change(q);
  const fq = await forms(q);
  const carried: Record<string, boolean | null> = {}, refused: Record<string, boolean> = {}, s: Record<string, string[]> = {};
  for (const f of FORMATS) {
    carried[f.key] = fq[f.form] !== f0[f.form];
    refused[f.key] = fq[f.form].startsWith("REFUSED");
    s[f.key] = said(reportOf(f.key, p0), cat.words);
  }
  rows.push({ cat, carried, refused, embedded: fq.dxfAll !== f0.dxfAll, said: s });
}

// Each report also has one line that covers everything it does not carry as a whole. A category that no entry names is "covered only collectively" when the format has such a line, else "NOT named at all".
const collectiveLine = (format: string, rep: ReturnType<typeof reportOf>): string | null => {
  if (format === "dxf") return rep.entries.some((e) => e.id === "embedded-design") ? 'embedded-design (kept): "the full X-Ray design ... other CAD applications ignore it"' : null;
  if (format === "pdf") return rep.entries.some((e) => e.id === "editable-design") ? 'editable-design (lost): "a PDF holds drawn lines and text only"' : null;
  if (format === "ifc") return rep.entries.some((e) => e.id === "editable-design") ? 'editable-design (lost): "an IFC holds the model, not the design around it ..." (the line this change adds)' : null;
  if (format === "geo") return /Nothing else in the design is written/.test(rep.scope) ? 'scope: "Nothing else in the design is written."' : null;
  return null;
};
const w = (s: string, n: number) => s.slice(0, n).padEnd(n);
const totals: Record<string, { carried: number; embeddedOnly: number; named: number; collective: number; unnamed: number }> = {};
for (const f of FORMATS) {
  say(`== ${f.name}`);
  const rep = reportOf(f.key, p0), coll = collectiveLine(f.key, rep);
  say(`   collective line in this report: ${coll ?? "none (the scope is a positive list of what is written; nothing says what else is not)"}`);
  const t = { carried: 0, embeddedOnly: 0, named: 0, collective: 0, unnamed: 0 };
  for (const r of rows) {
    const c = r.carried[f.key]!, s = r.said[f.key];
    const embeddedOnly = f.key === "dxf" && !c && r.embedded;
    let verdict: string;
    if (c) { verdict = r.refused[f.key] ? "carried (the export is refused without it)" : "carried"; t.carried++; }
    else if (embeddedOnly) { verdict = "not drawn; only in the embedded model" + (s.length ? "; an entry matches (judge it)" : ""); t.embeddedOnly++; }
    else if (s.length) { verdict = "NOT carried; an entry matches (judge it)"; t.named++; }
    else if (coll) { verdict = "NOT carried; covered only by the collective line"; t.collective++; }
    else { verdict = "NOT carried; NOT named anywhere in the report"; t.unnamed++; }
    say(w(r.cat.label, 46) + " " + verdict);
    if (!c) for (const line of s.slice(0, 3)) say("      " + line.slice(0, 200));
  }
  totals[f.key] = t;
  say(`   -> ${t.carried} carried; ${t.embeddedOnly} drawn nowhere but kept in the embedded model; ${t.named} dropped with an entry that matches by words (judge each); ${t.collective} dropped, covered only by the collective line; ${t.unnamed} dropped and NOT named anywhere.`);
  say();
}
const nowhere = Object.fromEntries(FORMATS.map((f) => [f.key, totals[f.key]!.unnamed]));
const everyoneNamed = Object.values(nowhere).every((n) => n === 0);
say(`RESULT: dropped categories named nowhere in the report, per format: DXF ${nowhere.dxf}, IFC ${nowhere.ifc}, PDF ${nowhere.pdf}, GeoJSON ${nowhere.geo}. ${everyoneNamed ? "Every report names (individually or by its collective line) every category it drops." : "NOT every report names every category it drops."}`);
const outName = (process.argv.find((a) => a.startsWith("--out=")) ?? "").slice(6) || "carry-matrix.out.txt";
writeFileSync(join(here, outName), lines.join("\n") + "\n", "ascii");
process.exitCode = everyoneNamed ? 0 : 1;
