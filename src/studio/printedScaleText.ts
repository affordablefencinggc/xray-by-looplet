import type { PlanBinary } from "./documentContract.ts";

/** A scale ratio printed as text on a sheet, and how many times it appears. */
export type FoundScale = Readonly<{ denominator: number; count: number }>;

/**
 * Scales written as text on a sheet: "SCALE 1:100 @ A3", "1 : 50". The denominator is kept when it is between 2 and 100000; "1:1", times ("11:30"),
 * decimals and longer ratios are not scales. The one printed most often comes first.
 */
export function printedScalesIn(text: string): FoundScale[] {
  const found = new Map<number, number>();
  for (const match of text.matchAll(/(?<![\d.:/])1\s*:\s*(\d{1,6})(?![\d.:])/g)) {
    const denominator = Number(match[1]);
    if (denominator >= 2 && denominator <= 100000) found.set(denominator, (found.get(denominator) ?? 0) + 1);
  }
  return [...found].map(([denominator, count]) => ({ denominator, count })).sort((a, b) => b.count - a.count || a.denominator - b.denominator);
}

/** The sentence that says what was found, or that nothing was, so the person knows where the number in the field came from. */
export function printedScaleFoundNote(found: readonly FoundScale[]): string {
  if (!found.length) return "No scale text was found on this sheet. Type the ratio printed on the drawing.";
  const [first, ...others] = found;
  const list = found.map((item) => `1:${item.denominator}`);
  return others.length
    ? `Scale text found on this sheet: ${list.join(", ")}. The field has 1:${first!.denominator}, the one printed most; check it against the drawing.`
    : `Scale text found on this sheet: 1:${first!.denominator}. It is in the field; check it against the drawing, then apply it.`;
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
