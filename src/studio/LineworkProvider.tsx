import { useEffect } from "react";
import { extractPdfLinework, type PdfPageLike } from "./pdfLinework.ts";
import { lineworkKey, useLineworkStore } from "./lineworkSource.ts";
import { useCadViewFor } from "./useCadView";
import { useStudio } from "./store";

/**
 * Keeps the snap geometry of the open sheet current. A CAD sheet brings its own
 * exact lines from the engine; a PDF is read for its vector paths. Anything else
 * (a scan, an image, a legacy drawing) has none, and snapping then says so
 * instead of guessing.
 */
export function LineworkProvider() {
  const binary = useStudio(state => state.activePlanBinary);
  const sheet = useStudio(state => state.sheet);
  const cad = useCadViewFor(binary);
  const documentId = binary?.documentId ?? null;
  const sha = binary?.sha256 ?? null;
  const kind = binary?.kind ?? null;
  const key = documentId && sha ? lineworkKey(documentId, sha, sheet) : null;
  const cadLinework = cad.status === "ready" ? cad.view?.linework ?? null : null;

  useEffect(() => {
    const store = useLineworkStore.getState();
    if (!key || !binary) { store.setUnavailable(null, "none"); return; }
    if (kind === "dxf") {
      if (cad.status === "loading") store.setLoading(key);
      else if (cad.status === "ready") {
        if (cadLinework) store.setReady(key, "cad", cadLinework);
        else store.setUnavailable(key, "empty");
      } else store.setUnavailable(key, "none");
      return;
    }
    if (kind !== "pdf") { store.setUnavailable(key, "none"); return; }

    let cancelled = false;
    let destroy: (() => Promise<void>) | undefined;
    store.setLoading(key);
    void (async () => {
      const [pdfjs, { default: workerUrl }] = await Promise.all([
        import("pdfjs-dist/legacy/build/pdf.mjs"),
        import("pdfjs-dist/legacy/build/pdf.worker.mjs?url"),
      ]);
      if (cancelled) return;
      pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
      const task = pdfjs.getDocument({
        data: Uint8Array.from(binary.bytes),
        wasmUrl: new URL("/pdfjs/wasm/", location.href).href,
        standardFontDataUrl: new URL("/pdfjs/standard_fonts/", location.href).href,
      });
      destroy = () => task.destroy();
      const document = await task.promise;
      if (cancelled) return;
      if (sheet + 1 > document.numPages) throw Error("The PDF page is unavailable.");
      const page = await document.getPage(sheet + 1);
      const layers = await document.getOptionalContentConfig().catch(() => null);
      const linework = await extractPdfLinework(page as unknown as PdfPageLike, pdfjs as never, layers);
      if (!cancelled) useLineworkStore.getState().setReady(key, "pdf", linework);
    })().catch(() => {
      if (!cancelled) useLineworkStore.getState().setUnavailable(key, "error");
    });
    return () => { cancelled = true; void destroy?.().catch(() => {}); };
  }, [key, kind, binary, sheet, cad.status, cadLinework]);

  return null;
}
