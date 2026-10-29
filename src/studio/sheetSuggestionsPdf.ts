import { suggestSheetName, type PageTextItem, type SheetSuggestion } from "./sheetSuggestions";
import { ocrSuggestions } from "./sheetOcr";

/** At most this many pages with no text layer are read by OCR in one go (each takes a few seconds); the rest say so. */
export const OCR_PAGE_LIMIT = 20;

/** Reads the text layer of every page of a PDF the person has already imported, then reads the pages that have no text layer with the bundled OCR. Nothing leaves the browser. */
export async function suggestNamesFromPdf(bytes: Uint8Array, signal?: AbortSignal, progress: (text: string) => void = () => {}): Promise<SheetSuggestion[]> {
  const [{ getDocument, GlobalWorkerOptions }, { default: workerUrl }] = await Promise.all([
    import("pdfjs-dist/legacy/build/pdf.mjs"),
    import("pdfjs-dist/legacy/build/pdf.worker.mjs?url"),
  ]);
  GlobalWorkerOptions.workerSrc = workerUrl;
  const task = getDocument({
    data: Uint8Array.from(bytes),
    wasmUrl: new URL("/pdfjs/wasm/", location.href).href,
    standardFontDataUrl: new URL("/pdfjs/standard_fonts/", location.href).href,
  });
  try {
    const doc = await task.promise;
    const out: SheetSuggestion[] = [];
    for (let n = 1; n <= doc.numPages; n++) {
      if (signal?.aborted) throw Error("Suggestion cancelled. Nothing was changed.");
      const content = await (await doc.getPage(n)).getTextContent();
      const items: PageTextItem[] = content.items
        .filter((item): item is typeof item & { str: string; transform: number[] } => "str" in item)
        .map(item => ({ str: item.str, height: Math.abs(item.transform?.[3] ?? 0) }));
      out.push(suggestSheetName(items));
    }
    // Only a page with no text layer at all is read by OCR; a page with text keeps its page-text answer, and OCR text is never mixed into it.
    const scanned = out.flatMap((entry, index) => entry.state === "none" && entry.reason === "no text found on this page" ? [index] : []);
    const read = scanned.slice(0, OCR_PAGE_LIMIT);
    if (read.length) {
      const pages = await Promise.all(read.map(index => doc.getPage(index + 1)));
      const results = await ocrSuggestions(pages as unknown as Parameters<typeof ocrSuggestions>[0], progress, signal);
      read.forEach((index, at) => { out[index] = results[at]; });
    }
    return out;
  } finally { await task.destroy(); }
}
