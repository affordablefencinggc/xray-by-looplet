// Reads an exported PDF the way a viewer does, page by page: the drawing operators (stroke widths in points, stroke and fill colours, lines of text), the text positions (pdf.js), and the keywords.
// A second reader written for this journey; the unit suite (src/studio/architect/alterationSheetMarks.test.ts) has its own. Page content streams are read through pdf-lib, never by scanning for "stream" and "endstream".
import { PDFArray, PDFDocument, PDFRawStream, StandardFonts, decodePDFRawStream } from "pdf-lib";

const NUM = "(-?[\\d.]+(?:e[+-]?\\d+)?)";
const CM = new RegExp(`^${[1, 2, 3, 4, 5, 6].map(() => NUM).join(" ")} cm$`);
const W = new RegExp(`^${NUM} w$`);
const RG_STROKE = new RegExp(`^${NUM} ${NUM} ${NUM} RG$`);
const RG_FILL = new RegExp(`^${NUM} ${NUM} ${NUM} rg$`);

/** The decoded drawing operators of each page, in page order. */
export async function pageOperators(bytes) {
  const doc = await PDFDocument.load(bytes);
  return doc.getPages().map((page) => {
    const contents = page.node.Contents();
    const parts = contents instanceof PDFArray ? contents.asArray() : contents ? [contents] : [];
    return parts.map((part) => {
      const stream = doc.context.lookup(part);
      return stream instanceof PDFRawStream ? Buffer.from(decodePDFRawStream(stream).decode()).toString("latin1") : "";
    }).join("\n");
  });
}

export async function keywordsOf(bytes) { return (await PDFDocument.load(bytes)).getKeywords() ?? ""; }

/** The marks of one page's content: one ink per stroke or fill (effective width in points, colours, dash) and one entry per line of text (size, fill). */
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

/** The drawn strings of a page (pdf.js), each with the left edge and baseline it was drawn at and its size, in points from the page's bottom-left corner. Two strings that touch end to end on one baseline are one string. */
export async function textRuns(bytes, pageIndex) {
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = getDocument({ data: Uint8Array.from(bytes), verbosity: 0 });
  try {
    const doc = await task.promise;
    const content = await (await doc.getPage(pageIndex + 1)).getTextContent({ disableNormalization: true });
    const runs = [];
    for (const item of content.items) {
      if (!("str" in item) || item.str.length === 0) continue;
      const piece = { text: item.str, x: item.transform[4], y: item.transform[5], size: Math.abs(item.transform[3]) || Math.abs(item.transform[0]), width: item.width };
      const last = runs.at(-1);
      if (last && Math.abs(last.y - piece.y) < 0.01 && Math.abs(last.x + last.width - piece.x) < 0.3) { last.text += piece.text; last.width += piece.width; }
      else runs.push(piece);
    }
    return runs.map(({ text, x, y, size }) => ({ text, x, y, size }));
  } finally { await task.destroy(); }
}

let helvetica;
/** The point a string of Helvetica was centred on: its left edge plus half its width. */
export async function centreOf(run) {
  helvetica ??= await (await PDFDocument.create()).embedFont(StandardFonts.Helvetica);
  return { x: run.x + helvetica.widthOfTextAtSize(run.text, run.size) / 2, y: run.y };
}
