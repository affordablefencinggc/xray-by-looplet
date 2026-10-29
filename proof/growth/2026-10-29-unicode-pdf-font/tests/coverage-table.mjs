// Print the TypeScript source of src/studio/architect/pdfCoverage.ts: which code points the PDF fonts can draw, as ranges, measured from the font files themselves.
//   node proof/growth/2026-10-29-unicode-pdf-font/tests/coverage-table.mjs > src/studio/architect/pdfCoverage.ts
// The unit test "the coverage table is true to the fonts" compares the table with the fonts again on every run, so a font file that changes makes the test say so.
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../../..");
const require = createRequire(join(root, "package.json"));
const fontkit = require("@pdf-lib/fontkit");
const { PDFDocument, StandardFonts } = require("pdf-lib");

const file = (name) => readFileSync(join(root, "public/pdfjs/standard_fonts", name));
const setOf = (name) => new Set(fontkit.create(file(name)).characterSet);
const regular = setOf("LiberationSans-Regular.ttf"), bold = setOf("LiberationSans-Bold.ttf");
// Left out on purpose even when a font has them: the control characters (a line break inside a field would split it), the Private Use Area and the noncharacters U+FFFE and U+FFFF, which mean
// something different in every font, so a person who typed one gets the question mark rather than whatever picture a font keeps there.
const kept = (code) => code >= 0x20 && !(code >= 0x7f && code <= 0x9f) && !(code >= 0xe000 && code <= 0xf8ff) && code !== 0xfffe && code !== 0xffff;
// A character the table says can be drawn must be drawable in both faces: the table is the intersection.
const both = [...regular].filter((code) => bold.has(code));
const liberation = both.filter(kept).sort((a, b) => a - b);
const onlyOne = [...regular].filter((code) => !bold.has(code)).length + [...bold].filter((code) => !regular.has(code)).length;
const doc = await PDFDocument.create();
const everyDingbat = [...doc.embedStandardFont(StandardFonts.ZapfDingbats).getCharacterSet()];
const dingbats = everyDingbat.filter(kept).sort((a, b) => a - b);
const leftOut = both.length - liberation.length + everyDingbat.length - dingbats.length;

const ranges = (codes) => {
  const out = [];
  for (const code of codes) {
    const last = out.at(-1);
    if (last && code === last[1] + 1) last[1] = code;
    else out.push([code, code]);
  }
  return out;
};
const hex = (n) => "0x" + n.toString(16);
const literal = (list) => list.map(([a, b]) => `[${hex(a)}, ${hex(b)}]`).join(", ");
const wrapped = (list) => {
  const lines = []; let line = "  ";
  for (const piece of list.map(([a, b]) => `[${hex(a)}, ${hex(b)}],`)) {
    if ((line + piece).length > 190) { lines.push(line.trimEnd()); line = "  "; }
    line += piece + " ";
  }
  lines.push(line.trimEnd());
  return lines.join("\n");
};

console.log(`/**
 * Which code points the fonts of the drawing PDFs can draw, as inclusive ranges: Liberation Sans (public/pdfjs/standard_fonts, regular and bold alike) and pdf-lib's built-in ZapfDingbats. It lets the
 * model decide what a PDF will print without loading a font (pdfText.ts printable). Generated from the font files by proof/growth/2026-10-29-unicode-pdf-font/tests/coverage-table.mjs, not by hand;
 * the unit test "the coverage table is true to the fonts" measures it against the fonts again on every run.
 * Liberation Sans: ${liberation.length} code points, the ones both faces have (${onlyOne} are in only one face and are left out). ZapfDingbats: ${dingbats.length} code points.
 * ${leftOut} more that the fonts hold are left out on purpose: control characters, the Private Use Area and the noncharacters U+FFFE and U+FFFF (they mean something different in every font).
 */
export type Ranges = readonly (readonly [number, number])[];
export const LIBERATION_RANGES: Ranges = [
${wrapped(ranges(liberation))}
];
export const DINGBATS_RANGES: Ranges = [
${wrapped(ranges(dingbats))}
];

/** Is the code point inside one of the (sorted, disjoint) ranges? */
export function inRanges(ranges: Ranges, code: number): boolean {
  let low = 0, high = ranges.length - 1;
  while (low <= high) {
    const middle = (low + high) >> 1, [start, end] = ranges[middle];
    if (code < start) high = middle - 1;
    else if (code > end) low = middle + 1;
    else return true;
  }
  return false;
}`);
