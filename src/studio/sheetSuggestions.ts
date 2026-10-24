/**
 * D-11: a suggested sheet name read from the text printed on a PDF page. It is a suggestion only: nothing here renames a sheet, the person
 * accepts, edits or ignores it, and it is always shown as coming from the page text and not confirmed. There is no OCR engine and no
 * confidence score: a page with no text layer (a scan) simply yields no suggestion and says so.
 */
export type PageTextItem = { str: string; height: number };
export type SheetSuggestion =
  | { state: "suggested"; text: string; basis: "page text" }
  | { state: "none"; reason: "no text found on this page" | "the page text has no usable title" };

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
