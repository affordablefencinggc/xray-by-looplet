import test from "node:test";
import assert from "node:assert/strict";
import { inflateSync } from "node:zlib";
import { demonstration, validateProject } from "./model.ts";
import { primitives } from "./drawing.ts";
import { exportDrawingPdf, sheetViewports } from "./sheets.ts";

// C-13: the exported PDF carries the same declared styles as the screen drawing. The screen draws each primitive at its declared width in
// drawing units; the PDF draws it at width x (paper mm per drawing mm) points, limited to a legible band. This reads the PDF's own drawing
// operators and compares them with the primitives the screen uses, so a style that drifts between the two fails here.
const MIN_PT = 0.18, MAX_PT = 0.9;

function contentOperators(bytes: Uint8Array): string[] {
  const text = Buffer.from(bytes).toString("latin1");
  const out: string[] = [];
  for (const m of text.matchAll(/stream\r?\n([\s\S]*?)\r?\nendstream/g)) {
    try { out.push(inflateSync(Buffer.from(m[1], "latin1")).toString("latin1")); } catch { /* not a deflated content stream */ }
  }
  return out;
}

/** Stroke width and stroke colour pairs in drawing order, taken from `w` and `RG` operators. */
function strokes(content: string): Array<{ width: number; rgb: string }> {
  const list: Array<{ width: number; rgb: string }> = [];
  let width = 1, rgb = "0 0 0";
  for (const line of content.split(/\r?\n/)) {
    const w = line.match(/^(-?[\d.]+) w$/); if (w) width = Number(w[1]);
    const c = line.match(/^([\d.]+) ([\d.]+) ([\d.]+) RG$/); if (c) rgb = `${c[1]} ${c[2]} ${c[3]}`;
    if (/^S$|^s$|^B$|^b$|^B\*$/.test(line)) list.push({ width, rgb });
  }
  return list;
}
const hex = (h: string) => { const v = h.replace("#", ""); return [0, 2, 4].map(i => parseInt(v.slice(i, i + 2), 16) / 255); };
const close = (a: number, b: number) => Math.abs(a - b) < 0.002;

test("every line the screen draws is drawn in the PDF with its declared width (within the legible band) and its declared colour", async () => {
  const project = validateProject(demonstration("job-c13"));
  const bytes = await exportDrawingPdf(project);
  const pdfStrokes = contentOperators(bytes).flatMap(strokes);
  assert.ok(pdfStrokes.length > 50, "the PDF has drawing operators: " + pdfStrokes.length);
  const mm = 72 / 25.4;
  const expected: Array<{ width: number; rgb: number[]; id?: string }> = [];
  for (const v of sheetViewports(project)) {
    const s = mm / Number(v.scale);
    for (const item of primitives(project, v.levelId, v.view)) {
      if (item.kind !== "line" || !item.stroke) continue;
      expected.push({ width: Math.max(MIN_PT, Math.min(MAX_PT, (item.width ?? 10) * s)), rgb: hex(item.stroke), id: item.id });
    }
  }
  assert.ok(expected.length > 50);
  // Every expected (width, colour) pair must be present in the PDF at least as often as the screen draws it.
  const key = (w: number, c: number[]) => `${w.toFixed(2)}|${c.map(x => x.toFixed(3)).join(" ")}`;
  const have = new Map<string, number>();
  for (const s of pdfStrokes) have.set(key(s.width, s.rgb.split(" ").map(Number)), (have.get(key(s.width, s.rgb.split(" ").map(Number))) ?? 0) + 1);
  const want = new Map<string, number>();
  for (const e of expected) want.set(key(e.width, e.rgb), (want.get(key(e.width, e.rgb)) ?? 0) + 1);
  const missing: string[] = [];
  for (const [k, n] of want) if ((have.get(k) ?? 0) < n) missing.push(`${k} wanted ${n} found ${have.get(k) ?? 0}`);
  assert.deepEqual(missing, [], "styles on screen that the PDF does not carry");
});

test("line weights do not collapse in the PDF, no stroke has a zero width, and the screen draws each primitive at its declared width", async () => {
  const project = validateProject(demonstration("job-c13"));
  const pdfStrokes = contentOperators(await exportDrawingPdf(project)).flatMap(strokes);
  assert.ok(new Set(pdfStrokes.map(s => s.width.toFixed(2))).size >= 3, "at least three distinct line weights survive into the PDF");
  assert.ok(pdfStrokes.every(s => s.width > 0), "no stroke is drawn at zero width");
  const screen = (await import("node:fs")).readFileSync(new URL("./DrawingPrimitives.tsx", import.meta.url), "utf8");
  assert.ok(screen.includes("(p.width ?? 10)") && screen.includes("p.id === selected ? Math.max(p.width ?? 10, 24)"), "the screen draws a primitive at its declared width, wider only when selected");
});
