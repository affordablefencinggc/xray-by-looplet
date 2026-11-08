// C-13 analysis, the clause "plot output matches declared styles", PDF side: what the legible band (0.18 to 0.9 pt, sheets.ts:147) does to the app's OWN weights at 1:50, 1:100 and 1:200, in plan, section and
// elevation, and whether hatch and outline weights stay distinct on paper. The existing parity tests derive the PDF width WITH the clamp (pdfStyleParity.test.ts clampPt), so the clamp can never fail them; this
// reads the REAL PDF (graphics-state-aware, like that test), predicts each stroke from the marks the PDF is drawn from, and counts the marks the band moves. Then the declared case (a weight in paper mm is exact)
// and what the working canvas draws against what the paper draws (the canvas takes the marks straight from primitives(), the paper through applyPlotStyles). Node only, no browser.
//
//   node --experimental-strip-types --no-warnings pdf-weight-bands.mjs      writes pdf-weight-bands.out.txt and pdf-weight-bands.json next to this file
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { demonstration, validateProject } from "../../../../src/studio/architect/model.ts";
import { primitives } from "../../../../src/studio/architect/drawing.ts";
import { exportDrawingPdf, viewportBox } from "../../../../src/studio/architect/sheets.ts";
import { pdfPageOperators } from "../../../../src/studio/architect/pdfTestReader.ts";

const MM = 72 / 25.4, MIN_PT = 0.18, MAX_PT = 0.9;
const NUM = "(-?[\\d.]+(?:e[+-]?\\d+)?)";
const round = (n, d = 3) => Math.round(n * 10 ** d) / 10 ** d;
const out = [], say = (line = "") => { out.push(line); console.log(line); };

// The PDF's strokes in the units the paper sees: the effective width in points (w x the scale of every cm in force), read the way pdfStyleParity.test.ts reads them.
function strokesOf(content) {
  const found = [], stack = [];
  let st = { scale: 1, w: 1 };
  const cm = new RegExp(`^${[1, 2, 3, 4, 5, 6].map(() => NUM).join(" ")} cm$`), wRe = new RegExp(`^${NUM} w$`);
  for (const raw of content.split(/\r?\n/)) {
    const line = raw.trim();
    let m;
    if (line === "q") stack.push({ ...st });
    else if (line === "Q") st = stack.pop() ?? st;
    else if ((m = line.match(cm))) st = { ...st, scale: st.scale * Math.sqrt(Math.abs(Number(m[1]) * Number(m[4]) - Number(m[2]) * Number(m[3]))) };
    else if ((m = line.match(wRe))) st = { ...st, w: Number(m[1]) };
    else if (/^(S|s|B|b|B\*|b\*)$/.test(line)) found.push(round(st.w * st.scale, 2));
  }
  return found;
}
const histogram = (list) => list.reduce((h, v) => ({ ...h, [v]: (h[v] ?? 0) + 1 }), {});
const sortedKeys = (h) => Object.keys(h).map(Number).sort((a, b) => a - b);

function sheetOf(base, view, scale, plotStyles) {
  const level = base.levels[0].id;
  return validateProject({ ...base, plotStyles, sheet: { ...base.sheet, scale: String(scale), viewports: [{ id: "vp", view, levelId: level, x: 12, y: 12, width: 380, height: 250, scale: String(scale) }] } });
}

const report = { bands: [], declared: [], canvas: null };
say(`legible band for a weight that follows the sheet scale: ${MIN_PT} to ${MAX_PT} pt (${round(MIN_PT / MM, 3)} to ${round(MAX_PT / MM, 3)} mm)`);
say("");
say("1. The app's own weights (no plot style declared), the marks the PDF is drawn from, true-to-scale width = model width x 72/25.4/scale");
const base = demonstration("c13-probe");
for (const view of ["plan", "section", "east"]) {
  for (const scale of [50, 100, 200]) {
    const project = sheetOf(base, view, scale, undefined), v = project.sheet.viewports[0];
    const s = MM / scale, { items } = viewportBox(project, v);
    const strokes = items.filter((i) => i.kind !== "text" && i.stroke && i.stroke !== "none");
    const predicted = strokes.map((i) => round(Math.max(MIN_PT, Math.min(MAX_PT, (i.width ?? 10) * s)), 2));
    const real = (await pdfPageOperators(await exportDrawingPdf(project))).flatMap(strokesOf);
    const byRole = {};
    for (const i of strokes) {
      const trueW = (i.width ?? 10) * s, final = Math.max(MIN_PT, Math.min(MAX_PT, trueW)), r = (byRole[i.role] ??= { marks: 0, raised: 0, lowered: 0, trueMin: Infinity, trueMax: 0, finals: new Set() });
      r.marks++; r.raised += trueW < MIN_PT - 1e-9 ? 1 : 0; r.lowered += trueW > MAX_PT + 1e-9 ? 1 : 0; r.trueMin = Math.min(r.trueMin, trueW); r.trueMax = Math.max(r.trueMax, trueW); r.finals.add(round(final, 2));
    }
    const moved = strokes.filter((i) => { const t = (i.width ?? 10) * s; return t < MIN_PT - 1e-9 || t > MAX_PT + 1e-9; }).length;
    // Every predicted stroke must be in the PDF; what the PDF draws beyond the marks (the sheet frame, the title block rule, the scale bar) is reported as extra.
    const hp = histogram(predicted), hr = histogram(real.filter((w) => w > 0.0001)), missing = {}, extra = {};
    for (const k of new Set([...Object.keys(hp), ...Object.keys(hr)])) { const d = (hr[k] ?? 0) - (hp[k] ?? 0); if (d < 0) missing[k] = -d; if (d > 0) extra[k] = d; }
    const equalMultiset = Object.keys(missing).length === 0;
    const hatchFinals = [...(byRole.hatch?.finals ?? [])], wallFinals = [...(byRole.wall?.finals ?? [])];
    const distinct = hatchFinals.length && wallFinals.length ? !wallFinals.some((w) => hatchFinals.includes(w)) : null;
    say(`  ${view.padEnd(8)} 1:${String(scale).padEnd(4)} ${String(strokes.length).padStart(4)} stroked marks, ${String(moved).padStart(3)} moved by the band (${strokes.length ? Math.round((100 * moved) / strokes.length) : 0} %); PDF strokes read back ${real.length}; every predicted stroke is in the PDF: ${equalMultiset}, extra strokes beyond the marks ${JSON.stringify(extra)}; hatch weights ${JSON.stringify(hatchFinals)} pt, cut outline weights ${JSON.stringify(wallFinals)} pt, hatch distinct from every outline weight: ${distinct}`);
    report.bands.push({ view, scale, strokes: strokes.length, moved, realStrokes: real.length, everyPredictedStrokeInPdf: equalMultiset, extraStrokes: extra, hatch: hatchFinals, wall: wallFinals, distinct, roles: Object.fromEntries(Object.entries(byRole).map(([k, r]) => [k, { marks: r.marks, raised: r.raised, lowered: r.lowered, trueMinPt: round(r.trueMin), trueMaxPt: round(r.trueMax), finalPt: [...r.finals].sort((a, b) => a - b) }])) });
  }
}
say("");
say("   per role, plan view (true-to-scale pt min..max -> weights on paper pt; raised = under 0.18, lowered = over 0.9):");
for (const scale of [50, 100, 200]) {
  const r = report.bands.find((b) => b.view === "plan" && b.scale === scale);
  say(`   1:${scale}`);
  for (const [role, d] of Object.entries(r.roles)) say(`      ${role.padEnd(10)} ${String(d.marks).padStart(3)} marks, true ${String(d.trueMinPt).padStart(6)}..${String(d.trueMaxPt).padEnd(6)} -> ${JSON.stringify(d.finalPt)} pt   raised ${d.raised}, lowered ${d.lowered}`);
}

say("");
say("2. A declared weight in paper millimetres is exact (wall 0.5 mm, hatch 0.09 mm, dimension 0.18 mm), whatever the scale: PDF stroke widths read back");
const declared = { wall: { colour: "#112233", weightMm: 0.5 }, hatch: { colour: "#445566", weightMm: 0.09 }, dimension: { colour: "#aa1100", weightMm: 0.18 } };
for (const scale of [50, 100, 200]) {
  const project = sheetOf(base, "plan", scale, declared), real = (await pdfPageOperators(await exportDrawingPdf(project))).flatMap(strokesOf), h = histogram(real);
  const want = Object.fromEntries(Object.entries(declared).map(([role, d]) => [role, round(d.weightMm * MM, 2)]));
  say(`  1:${String(scale).padEnd(4)} declared in pt ${JSON.stringify(want)}; present in the PDF: ${JSON.stringify(Object.fromEntries(Object.values(want).map((w) => [w, h[w] ?? 0])))}`);
  report.declared.push({ scale, want, present: Object.fromEntries(Object.values(want).map((w) => [w, h[w] ?? 0])) });
}
say("  hatch spacing on paper (the pattern is fixed in model millimetres: 120 mm, or 70 mm for insulation, the horizontal one for brick): 1:50 " + round(120 / 50, 2) + " mm, 1:100 " + round(120 / 100, 2) + " mm, 1:200 " + round(120 / 200, 2) + " mm");
say("  a declared 0.09 mm hatch weight against that spacing: " + [50, 100, 200].map((n) => `1:${n} ${Math.round((0.09 / (120 / n)) * 100)} % of the paper covered by hatch lines`).join(", "));

say("");
say("3. What the WORKING CANVAS draws against what the PAPER draws, with plot styles declared (canvas: primitives(p, level, view), as ArchitectWorkspace.tsx:431; paper: viewportBox, as the sheet preview and the PDF)");
{
  const project = sheetOf(base, "plan", 50, { wall: { colour: "#112233", weightMm: 0.5 }, hatch: { colour: "#445566", weightMm: 0.09 }, dimension: { colour: "#aa1100", weightMm: 0.18 } });
  const canvas = primitives(project, project.levels[0].id, "plan"), paper = viewportBox(project, project.sheet.viewports[0]).items;
  const differ = canvas.map((c, i) => [c, paper[i]]).filter(([c, p]) => p && (c.stroke !== p.stroke || c.width !== p.width));
  const roles = [...new Set(differ.map(([c]) => c.role))].sort();
  say(`  ${canvas.length} marks on the canvas, ${paper.length} on the paper; ${differ.length} differ in stroke colour or width, in the roles ${JSON.stringify(roles)}; the canvas keeps its own colours and widths whatever is declared`);
  report.canvas = { canvasMarks: canvas.length, paperMarks: paper.length, differ: differ.length, roles };
}
const ascii = (s) => s.replace(/[^\x00-\x7F]/g, (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"));
writeFileSync(join(import.meta.dirname, "pdf-weight-bands.out.txt"), ascii(out.join("\n") + "\n"));
writeFileSync(join(import.meta.dirname, "pdf-weight-bands.json"), ascii(JSON.stringify(report, null, 2) + "\n"));
