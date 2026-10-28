/**
 * D-11: a suggested sheet name read from the text printed on a PDF page. It is a suggestion only: nothing here renames a sheet, the person
 * accepts, edits or ignores it, and it is always shown as coming from the page text and not confirmed. Page text has no confidence score.
 * A page with no text layer (a scan) is read by the OCR bundled with the app, on this device: that suggestion says it came from OCR and
 * carries OCR's own confidence, and text OCR is unsure of is not offered. OCR text is only ever a suggested name; it is never added to the
 * page's text or read by the plan trace.
 */
export type PageTextItem = { str: string; height: number };
export type SheetSuggestion =
  | { state: "suggested"; text: string; basis: "page text" }
  | { state: "suggested"; text: string; basis: "OCR"; confidence: number }
  | { state: "none"; reason: "no text found on this page" | "the page text has no usable title" | "OCR found no text on the page image" | "OCR found no text it is sure of" | "the page image could not be read by OCR" };
export type OcrLine = { text: string; confidence: number; height: number };

const clean = (s: string) => s.replace(/\s+/g, " ").trim();
const usable = (s: string) => s.length >= 3 && s.length <= 80 && /[A-Za-z]/.test(s);

/** The largest usable printed text on the page; the first one in reading order when several share the largest size. */
export function suggestSheetName(items: readonly PageTextItem[]): SheetSuggestion {
  const all = items.map(item => ({ text: clean(item.str), height: item.height })).filter(item => item.text);
  if (!all.length) return { state: "none", reason: "no text found on this page" };
  const candidates = all.filter(item => usable(item.text));
  if (!candidates.length) return { state: "none", reason: "the page text has no usable title" };
  const biggest = Math.max(...candidates.map(item => item.height));
  const pick = candidates.find(item => Math.abs(item.height - biggest) < 0.01)!;
  return { state: "suggested", text: pick.text.slice(0, 120), basis: "page text" };
}

/** A line OCR read with less confidence than this (0 to 100, tesseract's own measure) is not offered as a name. */
export const OCR_MIN_CONFIDENCE = 60;

/** The tallest usable line OCR is sure of, labelled as OCR with its confidence rounded to a whole percent. */
export function suggestSheetNameFromOcr(lines: readonly OcrLine[]): SheetSuggestion {
  const all = lines.map(line => ({ ...line, text: clean(line.text) })).filter(line => line.text);
  if (!all.length) return { state: "none", reason: "OCR found no text on the page image" };
  const sure = all.filter(line => line.confidence >= OCR_MIN_CONFIDENCE && usable(line.text));
  if (!sure.length) return { state: "none", reason: "OCR found no text it is sure of" };
  const tallest = Math.max(...sure.map(line => line.height));
  const pick = sure.find(line => line.height === tallest)!;
  return { state: "suggested", text: pick.text.slice(0, 120), basis: "OCR", confidence: Math.round(pick.confidence) };
}

type OcrBlock = { paragraphs: { lines: { text: string; confidence: number; bbox: { y0: number; y1: number } }[] }[] };
/** tesseract's blocks flattened to lines, each with its height in image pixels. */
export function ocrLines(blocks: readonly OcrBlock[] | null | undefined): OcrLine[] {
  return (blocks ?? []).flatMap(block => block.paragraphs.flatMap(paragraph => paragraph.lines.map(line => ({ text: clean(line.text), confidence: line.confidence, height: line.bbox.y1 - line.bbox.y0 }))));
}
