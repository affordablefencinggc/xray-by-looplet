// Reads the marks out of an exported sheet PDF: effective stroke width in points, stroke and fill colour, dash, and text size and colour.
// It follows the PDF graphics state (q, Q, cm, w, RG, rg, d, Tf) so a path drawn through a scale transform is measured as the paper sees it.
import { inflateSync } from "node:zlib";

const NUM = "(-?[\\d.]+(?:e[+-]?\\d+)?)";
const CM = new RegExp(`^${[1, 2, 3, 4, 5, 6].map(() => NUM).join(" ")} cm$`);
const W = new RegExp(`^${NUM} w$`);
const RG_STROKE = new RegExp(`^${NUM} ${NUM} ${NUM} RG$`);
const RG_FILL = new RegExp(`^${NUM} ${NUM} ${NUM} rg$`);

export function contentStreams(bytes) {
  const text = Buffer.from(bytes).toString("latin1");
  const out = [];
  // The delimiter before "endstream" is the single LF pdf-lib writes. An optional CR in the pattern would take a data byte 0x0D (a deflate stream can end in one) for part of it and drop that stream.
  for (const m of text.matchAll(/stream\r?\n([\s\S]*?)\nendstream/g)) {
    try { out.push(inflateSync(Buffer.from(m[1], "latin1")).toString("latin1")); } catch { /* not a deflated content stream */ }
  }
  return out;
}

export function readMarks(content) {
  const inks = [], texts = [];
  let st = { scale: 1, w: 1, stroke: [0, 0, 0], fill: [0, 0, 0], dash: false };
  const stack = [];
  let size = 0;
  for (const raw of content.split(/\r?\n/)) {
    const line = raw.trim();
    let m;
    if (line === "q") stack.push({ ...st });
    else if (line === "Q") st = stack.pop() ?? st;
    else if ((m = line.match(CM))) st = { ...st, scale: st.scale * Math.sqrt(Math.abs(Number(m[1]) * Number(m[4]) - Number(m[2]) * Number(m[3]))) };
    else if ((m = line.match(W))) st = { ...st, w: Number(m[1]) };
    else if ((m = line.match(RG_STROKE))) st = { ...st, stroke: [Number(m[1]), Number(m[2]), Number(m[3])] };
    else if ((m = line.match(RG_FILL))) st = { ...st, fill: [Number(m[1]), Number(m[2]), Number(m[3])] };
    else if ((m = line.match(/^\[(.*)\] [\d.]+ d$/))) st = { ...st, dash: m[1].trim().length > 0 };
    else if ((m = line.match(/^\/\S+ ([\d.]+) Tf$/))) size = Number(m[1]);
    else if (/ Tj$/.test(line)) texts.push({ size, fill: st.fill });
    else if (/^(S|s)$/.test(line)) inks.push({ paint: "stroke", width: st.w * st.scale, stroke: st.stroke, fill: st.fill, dash: st.dash });
    else if (/^(B|b|B\*|b\*)$/.test(line)) inks.push({ paint: "both", width: st.w * st.scale, stroke: st.stroke, fill: st.fill, dash: st.dash });
    else if (/^(f|F|f\*)$/.test(line)) inks.push({ paint: "fill", width: 0, stroke: st.stroke, fill: st.fill, dash: st.dash });
  }
  return { inks, texts };
}

export function marksOfPdf(bytes) {
  const parsed = contentStreams(bytes).map(readMarks);
  return { inks: parsed.flatMap((p) => p.inks), texts: parsed.flatMap((p) => p.texts) };
}

export const hexOf = (c) => "#" + c.map((x) => Math.round(x * 255).toString(16).padStart(2, "0")).join("");
