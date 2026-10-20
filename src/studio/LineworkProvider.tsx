import { useLayoutEffect, useMemo } from "react";
import { extractPdfLinework, type PdfPageLike } from "./pdfLinework.ts";
import {
  lineworkKey,
  lineworkSourceScope,
  lineworkSourceScopeMatches,
  useLineworkStore,
} from "./lineworkSource.ts";
import { useCadViewFor } from "./useCadView";
import { useStudio } from "./store";

/**
 * Keeps the snap geometry of the open sheet current. A CAD sheet brings its own
 * exact lines from the engine; a PDF is read for its vector paths. Anything else
 * (a scan, an image, a legacy drawing) has none, and snapping then says so
 * instead of guessing.
 */
export function LineworkProvider() {
  const job = useStudio(state => state.job);
  const activePlanProjectId = useStudio(state => state.activePlanProjectId);
  const activePlanBinary = useStudio(state => state.activePlanBinary);
  const sheet = useStudio(state => state.sheet);
  const sourceScope = useMemo(
    () => lineworkSourceScope({ job, activePlanProjectId, activePlanBinary }),
    [job, activePlanProjectId, activePlanBinary],
  );
  // Do not let departing Project A bytes become Project B's snap geometry
  // during a store transition, even when the copied drawing has the same ID
  // and SHA-256 in both projects.
  const binary = sourceScope ? activePlanBinary : null;
  const cad = useCadViewFor(binary);
  const kind = binary?.kind ?? null;
  const key = sourceScope ? lineworkKey(sourceScope.projectId, sourceScope.documentId, sourceScope.sourceSha256, sheet) : null;
  const cadLinework = cad.status === "ready" ? cad.view?.linework ?? null : null;

  // Layout effect clears a departing source before the next project paints,
  // rather than allowing a one-frame status or snap-geometry flash.
  useLayoutEffect(() => {
    const store = useLineworkStore.getState();
    if (!key || !binary) { store.setUnavailable(null, "none"); return; }
    const stillCurrent = () => sourceScope !== null && lineworkSourceScopeMatches(useStudio.getState(), sourceScope);
    if (kind === "dxf") {
      if (cad.status === "loading") store.setLoading(key);
      else if (cad.status === "ready") {
        if (!stillCurrent()) return;
        if (cadLinework) store.setReady(key, "cad", cadLinework);
        else store.setUnavailable(key, "empty");
      } else if (stillCurrent()) store.setUnavailable(key, "none");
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
      if (!cancelled && stillCurrent()) useLineworkStore.getState().setReady(key, "pdf", linework);
    })().catch(() => {
      if (!cancelled && stillCurrent()) useLineworkStore.getState().setUnavailable(key, "error");
    });
    return () => { cancelled = true; void destroy?.().catch(() => {}); };
  }, [key, kind, binary, sheet, cad.status, cadLinework, sourceScope]);

  return null;
}
