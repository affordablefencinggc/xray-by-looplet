import { suggestSheetName, type PageTextItem, type SheetSuggestion } from "./sheetSuggestions";

/** Reads the text layer of every page of a PDF the person has already imported. Nothing leaves the browser. */
export async function suggestNamesFromPdf(bytes: Uint8Array, signal?: AbortSignal): Promise<SheetSuggestion[]> {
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
    return out;
  } finally { await task.destroy(); }
}
