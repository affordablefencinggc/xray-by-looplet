import { ocrLines, suggestSheetNameFromOcr, type SheetSuggestion } from "./sheetSuggestions";

/**
 * D-11: reads the printed text of a PDF page that has no text layer (a scan) with the OCR bundled with the app (tesseract.js and its English
 * data, served from /ocr). Nothing leaves the browser and nothing is fetched from elsewhere. The result is only a suggested sheet name labelled
 * as OCR with its confidence; it is never added to the page's text.
 */
type PdfPage = { getViewport(options: { scale: number }): { width: number; height: number }; render(options: { canvas: HTMLCanvasElement; canvasContext: CanvasRenderingContext2D; viewport: unknown }): { promise: Promise<unknown> } };

export async function ocrSuggestions(pages: readonly PdfPage[], progress: (text: string) => void, signal?: AbortSignal): Promise<SheetSuggestion[]> {
  if (!pages.length) return [];
  const { createWorker } = await import("tesseract.js");
  const worker = await createWorker("eng", 1, {
    workerPath: new URL("/ocr/worker.min.js", location.href).href,
    corePath: new URL("/ocr", location.href).href,
    langPath: new URL("/ocr", location.href).href,
    gzip: false,
    cacheMethod: "none",
  });
  const out: SheetSuggestion[] = [];
  try {
    for (const [index, page] of pages.entries()) {
      if (signal?.aborted) throw Error("Suggestion cancelled. Nothing was changed.");
      progress(`Reading page image ${index + 1} of ${pages.length} with OCR...`);
      const base = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: Math.min(2, 4096 / Math.max(base.width, base.height)) });
      const canvas = document.createElement("canvas");
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      try {
        await page.render({ canvas, canvasContext: canvas.getContext("2d")!, viewport }).promise;
        const result = await worker.recognize(canvas, {}, { blocks: true });
        out.push(suggestSheetNameFromOcr(ocrLines(result.data.blocks as Parameters<typeof ocrLines>[0])));
      } catch (failure) {
        if (signal?.aborted) throw failure;
        out.push({ state: "none", reason: "the page image could not be read by OCR" });
      } finally {
        canvas.width = 0;
        canvas.height = 0;
      }
    }
  } finally {
    await worker.terminate();
  }
  return out;
}
