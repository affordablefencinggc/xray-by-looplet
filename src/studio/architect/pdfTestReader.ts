import { PDFArray, PDFDict, PDFDocument, PDFHexString, PDFName, PDFRawStream, PDFString, decodePDFRawStream } from "pdf-lib";

/**
 * Test support: the text of a PDF read the way a viewer reads it (pdf.js), and the fonts and drawing operators behind it. A PDF written with an embedded TrueType font holds glyph numbers, not
 * characters, so its text cannot be read by decoding the strings of the content stream; pdf.js maps the glyphs back through the font's own ToUnicode table, and a non-embedded standard font through
 * its built-in encoding. One reader serves every test that needs the words on a page, whichever font drew them.
 */
export type PdfTextRun = { text: string; x: number; y: number; size: number };

async function openPdf(bytes: Uint8Array) {
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = getDocument({ data: Uint8Array.from(bytes), verbosity: 0 });
  return { doc: await task.promise, close: () => task.destroy() };
}

/**
 * The text drawn on one page (default the first), one run per drawn string, in drawing order, with the position and size it was drawn at (points from the page's bottom-left corner). A string drawn in
 * more than one font (a tick between words) is several pieces that touch end to end; they are joined back into the one string that was drawn. The characters are exactly what the PDF maps its glyphs
 * to: pdf.js's own clean-up of look-alike characters is switched off. pdf.js itself also joins two strings that sit close together on one baseline into one with a space between (the grid letters
 * A and B over a plan come back as "A B"), so a test looks for text that stands on a baseline of its own, and several spaces in a row are read back as one.
 */
export async function pdfTextRuns(bytes: Uint8Array, pageIndex = 0): Promise<PdfTextRun[]> {
  const { doc, close } = await openPdf(bytes);
  try {
    const content = await (await doc.getPage(pageIndex + 1)).getTextContent({ disableNormalization: true });
    const pieces: (PdfTextRun & { width: number })[] = [];
    for (const item of content.items) {
      if (!("str" in item) || item.str.length === 0) continue;
      pieces.push({ text: item.str, x: item.transform[4], y: item.transform[5], size: Math.abs(item.transform[3]) || Math.abs(item.transform[0]), width: item.width });
    }
    const runs: (PdfTextRun & { width: number })[] = [];
    for (const piece of pieces) {
      const last = runs.at(-1);
      // The next piece starts where the last one ends, on the same baseline: they were drawn as one string.
      if (last && Math.abs(last.y - piece.y) < 0.01 && Math.abs(last.x + last.width - piece.x) < 0.3) { last.text += piece.text; last.width += piece.width; }
      else runs.push({ ...piece });
    }
    return runs.map(({ text, x, y, size }) => ({ text, x, y, size }));
  } finally {
    await close();
  }
}

/** The runs of every page in page order, each with the index of its page. */
export async function pdfAllTextRuns(bytes: Uint8Array): Promise<(PdfTextRun & { page: number })[]> {
  const { doc, close } = await openPdf(bytes), pages = doc.numPages;
  await close();
  const out: (PdfTextRun & { page: number })[] = [];
  for (let page = 0; page < pages; page++) out.push(...(await pdfTextRuns(bytes, page)).map((run) => ({ ...run, page })));
  return out;
}

/** The text of every page as a flat list of drawn strings, in page order. */
export async function pdfTexts(bytes: Uint8Array): Promise<string[]> {
  return (await pdfAllTextRuns(bytes)).map((run) => run.text);
}

/** The names of the fonts the pages of a PDF use (the BaseFont of each font resource), without duplicates and sorted. The subset of an embedded font has a six-letter tag and a plus sign in front of its name. */
export async function pdfFontNames(bytes: Uint8Array): Promise<string[]> {
  const doc = await PDFDocument.load(bytes), names = new Set<string>();
  for (const page of doc.getPages()) {
    const fonts = page.node.Resources()?.lookupMaybe(PDFName.of("Font"), PDFDict);
    if (!fonts) continue;
    for (const key of fonts.keys()) {
      const base = fonts.lookupMaybe(key, PDFDict)?.get(PDFName.of("BaseFont"));
      if (base) names.add(String(base).replace(/^\//, ""));
    }
  }
  return [...names].sort();
}

/** The files attached to a PDF, by file name (a package PDF carries its original data as a JSON attachment). pdf.js does not list the attachments pdf-lib writes, so this reads the file specifications through pdf-lib. */
export async function pdfAttachments(bytes: Uint8Array): Promise<Record<string, Uint8Array>> {
  const doc = await PDFDocument.load(bytes), out: Record<string, Uint8Array> = {};
  for (const [, object] of doc.context.enumerateIndirectObjects()) {
    if (!(object instanceof PDFDict) || object.get(PDFName.of("Type"))?.toString() !== "/Filespec") continue;
    const name = object.lookup(PDFName.of("UF")) ?? object.lookup(PDFName.of("F")), stream = object.lookupMaybe(PDFName.of("EF"), PDFDict)?.lookup(PDFName.of("F"));
    if (name instanceof PDFString || name instanceof PDFHexString) if (stream instanceof PDFRawStream) out[name.decodeText()] = decodePDFRawStream(stream).decode();
  }
  return out;
}

/**
 * The decoded drawing operators of each page, read through pdf-lib. Scanning the bytes for "stream" and "endstream" would cut a stream whose last compressed byte is a carriage return (that byte is
 * taken for part of the delimiter) and would also pick up the font and character-map streams an embedded font adds; the page's own content streams are what is wanted.
 */
export async function pdfPageOperators(bytes: Uint8Array): Promise<string[]> {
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
