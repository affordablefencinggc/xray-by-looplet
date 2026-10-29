import { PDFDict, PDFDocument, PDFName, StandardFonts, type Color, type PDFFont, type PDFPage } from "pdf-lib";
import { DINGBATS_RANGES } from "./pdfCoverage.ts";
import { inLiberation, printable, printableWinAnsi } from "./pdfText.ts";

/**
 * The fonts the drawing PDFs are written with, and the one object every writer draws and measures text through.
 *
 * A drawing used to be written in the standard Helvetica font, which draws only Latin-1 and a few more signs: a macron (a Maori place name such as Otahuhu) or a letter of another alphabet printed as a
 * question mark. The text is now drawn in Liberation Sans, a TrueType font that ships with the app (public/pdfjs/standard_fonts, beside LICENSE_LIBERATION), embedded as a subset of only the glyphs the
 * drawing uses. It has the macron vowels, Greek, Cyrillic and the usual signs but no check mark: a character it lacks that the standard ZapfDingbats font has (the tick, heavy tick, cross, ballot cross
 * and star) is drawn in that font as a run of its own, and a character neither has prints as a question mark (pdfText.ts printable). The TrueType file is loaded when a PDF is made (fetched in the
 * browser, read from disk in the tests); if it cannot be loaded or read, the PDF is made in Helvetica with the old character set instead, so an export is never lost for want of a font. Which path a PDF
 * took is visible in the PDF itself: its font list names a subset of LiberationSans, or only Helvetica.
 *
 * Liberation Sans is metric-compatible with Arial, and Arial with Helvetica, so a line of ASCII text is as wide in the new font as it was in the old one and every fit keeps its place.
 */
type FontkitLibrary = Parameters<PDFDocument["registerFontkit"]>[0];
export type FontFile = "LiberationSans-Regular.ttf" | "LiberationSans-Bold.ttf";
export type FontLoader = (file: FontFile) => Promise<Uint8Array>;

const defaultLoader: FontLoader = async (file) => {
  if (typeof location !== "undefined" && typeof fetch === "function") {
    const response = await fetch(new URL(`/pdfjs/standard_fonts/${file}`, location.href));
    if (!response.ok) throw Error(`The font file ${file} could not be loaded (${response.status}).`);
    return new Uint8Array(await response.arrayBuffer());
  }
  // Outside a browser (the tests, a script) the same file is read from the public folder, found by walking up from the working directory (import.meta is avoided: a test harness that compiles this
  // module as CommonJS cannot parse it). The module names are held apart from the calls so the browser bundle neither resolves nor copies them.
  const fsSpecifier = "node:fs/promises", pathSpecifier = "node:path";
  const { readFile } = (await import(/* @vite-ignore */ fsSpecifier)) as typeof import("node:fs/promises");
  const { dirname, join } = (await import(/* @vite-ignore */ pathSpecifier)) as typeof import("node:path");
  let directory = process.cwd();
  for (let up = 0; up < 8; up++, directory = dirname(directory)) {
    try { return new Uint8Array(await readFile(join(directory, "public", "pdfjs", "standard_fonts", file))); } catch { /* not in this folder: try the one above */ }
  }
  throw Error(`The font file ${file} was not found.`);
};
let loader: FontLoader = defaultLoader;
const loaded = new Map<FontFile, Promise<Uint8Array>>();
/** Replace how the font files are loaded (a test makes them fail or hands over a broken file); null puts the default back. */
export function setPdfFontLoader(next: FontLoader | null) {
  loader = next ?? defaultLoader;
  loaded.clear();
}
function fontBytes(file: FontFile): Promise<Uint8Array> {
  let bytes = loaded.get(file);
  if (!bytes) {
    bytes = loader(file).catch((error) => { loaded.delete(file); throw error; });
    loaded.set(file, bytes);
  }
  return bytes;
}

/**
 * The six capital letters a PDF subset font name starts with ("ABCDEF+LiberationSans"), made from a key that names the document's content. The same key always gives the same tag, so a design that is
 * exported twice still gives the same bytes; two documents get different tags unless their keys match, so a PDF that holds the subsets of several of them never has two different subsets under one
 * name, which the PDF specification forbids. (pdf-lib's own name for an embedded font is the same in every new document, so without a key every document's subset would be named alike.)
 */
export function subsetTag(key: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < key.length; index++) hash = Math.imul(hash ^ key.charCodeAt(index), 0x01000193) >>> 0;
  let rest = hash % 26 ** 6, tag = "";
  for (let letter = 0; letter < 6; letter++, rest = Math.floor(rest / 26)) tag = String.fromCharCode(65 + (rest % 26)) + tag;
  return tag;
}

export type TextKit = {
  /** The text as this kit will draw it: composed (NFC), each character one of its fonts has, any other a question mark. */
  printable(text: string): string;
  /** The width of the text in points, as drawn. */
  width(text: string, size: number): number;
  /** Draw the text with its left end at x on the baseline y (points). */
  draw(page: PDFPage, text: string, at: { x: number; y: number; size: number; color?: Color }): void;
  /** The text broken into lines no wider than maxWidth, at spaces where it can be, inside a word where one word is wider than the line. */
  wrap(text: string, size: number, maxWidth: number): string[];
  /** The main font, for fixed ASCII that needs the font itself (a rotated, see-through watermark). */
  font: PDFFont;
  /** Call once, after the last draw and before the document is saved: it lets text read back out of the PDF (search, copy) say a tick where a tick is drawn. */
  finish(): Promise<void>;
  /** Which fonts the kit draws in: Liberation Sans with ZapfDingbats, or Helvetica when the TrueType file could not be loaded. */
  path: "unicode" | "standard";
};

type Run = { font: PDFFont; text: string };

function makeKit(font: PDFFont, filter: (text: string) => string, fontFor: (code: number) => PDFFont, path: TextKit["path"], finish: () => Promise<void>): TextKit {
  // Consecutive characters that one font draws are a run; a run is one drawText call.
  const runs = (text: string): Run[] => {
    const out: Run[] = [];
    for (const character of filter(text)) {
      const runFont = fontFor(character.codePointAt(0)!), last = out.at(-1);
      if (last && last.font === runFont) last.text += character;
      else out.push({ font: runFont, text: character });
    }
    return out;
  };
  const width = (text: string, size: number) => runs(text).reduce((total, run) => total + run.font.widthOfTextAtSize(run.text, size), 0);
  return {
    printable: filter,
    width,
    draw(page, text, { x, y, size, color }) {
      let at = x;
      for (const run of runs(text)) {
        page.drawText(run.text, { x: at, y, size, font: run.font, color });
        at += run.font.widthOfTextAtSize(run.text, size);
      }
    },
    wrap(text, size, maxWidth) {
      const lines: string[] = [];
      let line = "";
      for (const word of filter(text).split(" ")) {
        const joined = line ? `${line} ${word}` : word;
        if (width(joined, size) <= maxWidth) { line = joined; continue; }
        if (line) { lines.push(line); line = ""; }
        // A word wider than a whole line is broken where it must be, by characters, so nothing runs off the page or is lost.
        let rest = Array.from(word);
        while (rest.length > 1 && width(rest.join(""), size) > maxWidth) {
          let keep = rest.length - 1;
          while (keep > 1 && width(rest.slice(0, keep).join(""), size) > maxWidth) keep--;
          lines.push(rest.slice(0, keep).join(""));
          rest = rest.slice(keep);
        }
        line = rest.join("");
      }
      lines.push(line);
      return lines;
    },
    font,
    finish,
    path,
  };
}

/**
 * The standard ZapfDingbats font holds its signs at the codes of ordinary letters and digits (a tick is the digit 3), and a PDF that says nothing more is read back as those letters. This gives the font
 * a ToUnicode table, from the code each sign has in the font to the character it is, so that searching or copying text out of the PDF finds the tick. Only the signs Liberation Sans lacks are listed,
 * since those are the only ones drawn in this font.
 */
function dingbatsToUnicode(doc: PDFDocument, font: PDFFont) {
  const pairs: string[] = [];
  for (const [first, last] of DINGBATS_RANGES)
    for (let code = first; code <= last; code++)
      if (!inLiberation(code)) pairs.push(`${font.encodeText(String.fromCodePoint(code)).toString()} <${code.toString(16).padStart(4, "0")}>`);
  const cmap = [
    "/CIDInit /ProcSet findresource begin", "12 dict begin", "begincmap", "/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def", "/CMapName /Adobe-Identity-UCS def", "/CMapType 2 def",
    "1 begincodespacerange", "<00> <FF>", "endcodespacerange", `${pairs.length} beginbfchar`, ...pairs, "endbfchar", "endcmap", "CMapName currentdict /CMap defineresource pop", "end", "end",
  ].join(String.fromCharCode(10));
  return doc.context.register(doc.context.flateStream(cmap));
}

/**
 * The kit a writer draws its text through, for one PDF document. `bold` is the bold face (the stamp on a recreated issued sheet). `key` names what the document holds, so its font subset gets a name
 * of its own (see subsetTag): the design's id and revision and the sheet, for a drawing.
 */
export async function textKit(doc: PDFDocument, options: { bold?: boolean; key?: string } = {}): Promise<TextKit> {
  const bold = Boolean(options.bold);
  try {
    const bytes = await fontBytes(bold ? "LiberationSans-Bold.ttf" : "LiberationSans-Regular.ttf");
    // An ES module hands over the library as its default export, a CommonJS module (a test harness that compiles this file so) as the module itself.
    const fontkitModule = (await import("@pdf-lib/fontkit")) as unknown as FontkitLibrary & { default?: FontkitLibrary };
    doc.registerFontkit(fontkitModule.default ?? fontkitModule);
    const main = await doc.embedFont(bytes, { subset: true, customName: `${subsetTag(options.key ?? "")}+${bold ? "LiberationSans-Bold" : "LiberationSans"}` });
    let dingbats: PDFFont | null = null;
    const secondary = () => (dingbats ??= doc.embedStandardFont(StandardFonts.ZapfDingbats));
    const finish = async () => {
      if (!dingbats) return;
      // The table is made first because encoding a character marks the font as changed; the font dictionary is then written now rather than at save, so the table can be put in it, and save finds it already written.
      const table = dingbatsToUnicode(doc, dingbats);
      await dingbats.embed();
      doc.context.lookup(dingbats.ref, PDFDict).set(PDFName.of("ToUnicode"), table);
    };
    return makeKit(main, printable, (code) => (inLiberation(code) ? main : secondary()), "unicode", finish);
  } catch {
    const font = await doc.embedFont(bold ? StandardFonts.HelveticaBold : StandardFonts.Helvetica);
    return makeKit(font, printableWinAnsi, () => font, "standard", async () => {});
  }
}
