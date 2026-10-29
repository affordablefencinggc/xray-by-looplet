import type { PlanBinary } from "./documentContract.ts";
import { parseImperialScale } from "./units.ts";

/** A scale ratio printed as text on a sheet, how many times it appears, and, for an imperial scale, how it was printed (U-11). */
export type FoundScale = Readonly<{ denominator: number; count: number; printed?: string }>;

/** An imperial architect's or engineer's scale as printed: 1/4" = 1'-0", 3/4"=1'-0", 1" = 20'-0", 1-1/2" = 1'-0". */
const IMPERIAL_SCALE = /(?<![\d/.])(?:\d+[ -]\d+\/\d+|\d+\/\d+|\d+(?:\.\d+)?)\s*"\s*=\s*\d+(?:\.\d+)?\s*'(?:\s*-?\s*\d+(?:\s+\d+\/\d+)?\s*")?/g;

/**
 * Scales written as text on a sheet: "SCALE 1:100 @ A3", "1 : 50", and imperial scales such as 1/4" = 1'-0" (read as 1:48). The denominator is kept
 * when it is between 2 and 100000; "1:1", times ("11:30"), decimals and longer ratios are not scales. The one printed most often comes first.
 */
export function printedScalesIn(text: string): FoundScale[] {
  const found = new Map<number, { count: number; printed?: string }>();
  const add = (denominator: number, printed?: string) => {
    if (!(denominator >= 2 && denominator <= 100000)) return;
    const entry = found.get(denominator) ?? { count: 0 };
    found.set(denominator, { count: entry.count + 1, printed: entry.printed ?? printed });
  };
  for (const match of text.matchAll(/(?<![\d.:/])1\s*:\s*(\d{1,6})(?![\d.:])/g)) add(Number(match[1]));
  // PDF text often uses typographic marks for feet and inches; they are read as ' and ".
  const plain = text.replace(/[\u2033\u201C\u201D]/g, '"').replace(/[\u2032\u2018\u2019]/g, "'");
  for (const match of plain.matchAll(IMPERIAL_SCALE)) { const ratio = parseImperialScale(match[0]); if (ratio !== null && Number.isInteger(ratio)) add(ratio, match[0].trim()); }
  return [...found].map(([denominator, entry]) => (entry.printed ? { denominator, count: entry.count, printed: entry.printed } : { denominator, count: entry.count }))
    .sort((a, b) => b.count - a.count || a.denominator - b.denominator);
}

const named = (item: FoundScale) => item.printed ? `${item.printed} (1:${item.denominator})` : `1:${item.denominator}`;

/** The sentence that says what was found, or that nothing was, so the person knows where the number in the field came from. */
export function printedScaleFoundNote(found: readonly FoundScale[]): string {
  if (!found.length) return "No scale text was found on this sheet. Type the ratio printed on the drawing.";
  const [first, ...others] = found;
  const list = found.map(named);
  return others.length
    ? `Scale text found on this sheet: ${list.join(", ")}. The field has ${named(first!)}, the one printed most; check it against the drawing.`
    : `Scale text found on this sheet: ${named(first!)}. It is in the field; check it against the drawing, then apply it.`;
}

/** Reads the text of one sheet of a PDF drawing and returns the scales printed on it. Throws when the PDF cannot be read. */
export async function readSheetScales(binary: Pick<PlanBinary, "bytes" | "kind">, sheetIndex: number): Promise<FoundScale[]> {
  if (binary.kind !== "pdf") return [];
  const [{ getDocument, GlobalWorkerOptions }, { default: workerUrl }] = await Promise.all([
    import("pdfjs-dist/legacy/build/pdf.mjs"),
    import("pdfjs-dist/legacy/build/pdf.worker.mjs?url"),
  ]);
  GlobalWorkerOptions.workerSrc = workerUrl;
  const task = getDocument({
    data: Uint8Array.from(binary.bytes),
    wasmUrl: new URL("/pdfjs/wasm/", location.href).href,
    standardFontDataUrl: new URL("/pdfjs/standard_fonts/", location.href).href,
  });
  try {
    const doc = await task.promise;
    if (sheetIndex < 0 || sheetIndex >= doc.numPages) return [];
    const page = await doc.getPage(sheetIndex + 1);
    const content = await page.getTextContent();
    const text = content.items.map((item) => ("str" in item ? item.str : "")).join(" ");
    page.cleanup();
    return printedScalesIn(text);
  } finally {
    await task.destroy();
  }
}
