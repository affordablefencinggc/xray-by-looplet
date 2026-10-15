import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { useStudio, type Markup, type Tool } from "./store";

type PageSize = { width: number; height: number };

export function SourceDrawingViewer({
  url,
  page,
  pageName,
  kind,
}: {
  url: string;
  page: number;
  pageName: string;
  kind: "pdf" | "svg";
}) {
  const s = useStudio();
  const [size, setSize] = useState<PageSize | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [fitScale, setFitScale] = useState(1);
  const [viewport, setViewport] = useState({ width: 0, height: 0 });
  const [hover, setHover] = useState<{ x: number; y: number } | null>(null);
  const [pdfDocument, setPdfDocument] = useState<PDFDocumentProxy | null>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    setSize(null);
    setLoadError(null);
  }, [url, page, kind]);

  useEffect(() => {
    setPdfDocument(null);
  }, [url, kind]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const observer = new ResizeObserver(() =>
      setViewport({ width: host.clientWidth, height: host.clientHeight }),
    );
    observer.observe(host);
    setViewport({ width: host.clientWidth, height: host.clientHeight });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!size || !viewport.width || !viewport.height) return;
    setFitScale(measuredFitScale(size, viewport));
  }, [size, viewport.height, viewport.width]);

  useEffect(() => {
    if (kind !== "pdf") return;
    let cancelled = false;
    let destroyDocument: (() => Promise<void>) | undefined;

    void (async () => {
      try {
        const [pdfjs, worker] = await Promise.all([
          import("pdfjs-dist"),
          import("pdfjs-dist/build/pdf.worker.min.mjs?url"),
        ]);
        if (cancelled) return;
        pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
        const loadingTask = pdfjs.getDocument({ url });
        destroyDocument = () => loadingTask.destroy();
        const pdf = await loadingTask.promise;
        if (cancelled) return;
        setPdfDocument(pdf);
        s.setSourcePageCount(pdf.numPages);
        if (s.sheet >= pdf.numPages) s.setSheet(Math.max(0, pdf.numPages - 1));
      } catch (error) {
        if (!cancelled) {
          setLoadError(error instanceof Error ? error.message : "The source page could not be rendered.");
        }
      }
    })();

    return () => {
      cancelled = true;
      void destroyDocument?.();
    };
  }, [kind, url, s.setSourcePageCount, s.setSheet]);

  useEffect(() => {
    if (kind !== "pdf" || !pdfDocument || !viewport.width || !viewport.height) return;
    let cancelled = false;
    let cancelRender: (() => void) | undefined;
    void (async () => {
      try {
        const safePage = Math.max(1, Math.min(page, pdfDocument.numPages));
        const pdfPage = await pdfDocument.getPage(safePage);
        if (cancelled) return;
        const baseViewport = pdfPage.getViewport({ scale: 1 });
        setSize({ width: baseViewport.width, height: baseViewport.height });
        const canvas = canvasRef.current;
        const context = canvas?.getContext("2d");
        if (!canvas || !context) throw new Error("This browser could not draw the source page.");
        const nextFitScale = measuredFitScale(
          { width: baseViewport.width, height: baseViewport.height },
          viewport,
        );
        setFitScale(nextFitScale);
        const displayViewport = pdfPage.getViewport({ scale: Math.max(0.0001, nextFitScale * s.zoom2d) });
        const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.ceil(displayViewport.width * pixelRatio);
        canvas.height = Math.ceil(displayViewport.height * pixelRatio);
        canvas.style.width = `${displayViewport.width}px`;
        canvas.style.height = `${displayViewport.height}px`;
        const renderTask = pdfPage.render({
          canvas,
          canvasContext: context,
          viewport: displayViewport,
          transform: pixelRatio === 1 ? undefined : [pixelRatio, 0, 0, pixelRatio, 0, 0],
          background: "#fff",
        });
        cancelRender = () => renderTask.cancel();
        await renderTask.promise;
      } catch (error) {
        if (!cancelled) setLoadError(error instanceof Error ? error.message : "The source page could not be rendered.");
      }
    })();
    return () => {
      cancelled = true;
      cancelRender?.();
    };
  }, [kind, page, pdfDocument, s.zoom2d, viewport.height, viewport.width]);

  const currentMarkup = useMemo(
    () => s.markups.filter((markup) => markup.sheet === page - 1),
    [page, s.markups],
  );

  const highlightBoxes = useMemo(
    // Engine boxes are in PDF points, which is only the viewer's space for PDFs.
    () => (kind === "pdf" ? (s.highlight?.boxes.filter((box) => box.page === page - 1) ?? []) : []),
    [kind, page, s.highlight],
  );

  const resetZoom = useCallback(() => {
    s.setZoom2d(1);
    hostRef.current?.scrollTo({ top: 0, left: 0, behavior: "smooth" });
  }, [s.setZoom2d]);

  const showSize = useCallback((width: number, height: number) => {
    if (width > 0 && height > 0) setSize({ width, height });
  }, []);

  const onPointerDown = (event: React.PointerEvent<SVGSVGElement>) => {
    if (event.button !== 0 || s.tool === "none" || !size) return;
    event.preventDefault();
    const point = sourcePoint(event, size);
    s.addPoint(point);
    setHover(point);
  };

  const onPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (s.tool !== "none" && size) setHover(sourcePoint(event, size));
  };

  const scale = size
    ? Math.max(0.0001, (fitScale || measuredFitScale(size, viewport)) * s.zoom2d)
    : 1;
  const frameWidth = size ? size.width * scale : undefined;
  const frameHeight = size ? size.height * scale : undefined;
  const pageCount = s.sourcePageCount || takeoffPageCount(s.takeoff);

  return (
    <section className="flex min-h-[320px] flex-1 flex-col overflow-hidden rounded-[18px] border border-line bg-[#e8e7e1] lg:min-h-[480px]">
      <div className="flex flex-wrap items-center gap-1.5 border-b border-line bg-card px-2.5 py-2">
        <strong className="mr-auto min-w-0 truncate px-1 text-xs font-medium text-ink" title={pageName}>
          {pageName} · page {page}{pageCount ? ` of ${pageCount}` : ""}
        </strong>
        <button type="button" className="pill" aria-label="Previous page" disabled={page <= 1} onClick={() => s.setSheet(page - 2)}>‹</button>
        <button type="button" className="pill" aria-label="Next page" disabled={Boolean(pageCount && page >= pageCount)} onClick={() => s.setSheet(page)}>›</button>
        <span className="mx-1 hidden h-5 border-l border-line sm:block" />
        <button type="button" className="pill" aria-label="Zoom out" onClick={() => s.setZoom2d(Math.max(0.2, s.zoom2d / 1.2))}>−</button>
        <span className="min-w-12 text-center font-mono text-[10px] text-muted">{Math.round(s.zoom2d * 100)}%</span>
        <button type="button" className="pill" aria-label="Zoom in" onClick={() => s.setZoom2d(Math.min(5, s.zoom2d * 1.2))}>+</button>
        <button type="button" className="pill" onClick={resetZoom}>Fit page</button>
      </div>
      <div ref={hostRef} className="relative min-h-0 flex-1 overflow-auto p-4" aria-label="Source drawing page">
        {kind === "svg" && (
          <>
            {!size && <img src={url} alt="" className="sr-only" onLoad={(event) => { showSize(event.currentTarget.naturalWidth, event.currentTarget.naturalHeight); s.setSourcePageCount(1); if (s.sheet > 0) s.setSheet(0); }} onError={() => setLoadError("This SVG page could not be opened.")} />}
            {size && <div className="relative mx-auto my-auto w-fit overflow-hidden bg-white shadow-sm" style={{ width: frameWidth, height: frameHeight }}>
              <img src={url} alt={`${pageName}, page ${page}`} className="absolute inset-0 size-full select-none object-fill" draggable={false} />
              <MarkupOverlay size={size} markups={currentMarkup} highlights={highlightBoxes} tool={s.tool} pending={s.pending} hover={hover} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerLeave={() => setHover(null)} />
            </div>}
          </>
        )}
        {kind === "pdf" && (
          <div className="relative mx-auto my-auto w-fit overflow-hidden bg-white shadow-sm" style={{ width: frameWidth, height: frameHeight }}>
            <canvas ref={canvasRef} className="absolute inset-0 block" />
            {size && <MarkupOverlay size={size} markups={currentMarkup} highlights={highlightBoxes} tool={s.tool} pending={s.pending} hover={hover} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerLeave={() => setHover(null)} />}
          </div>
        )}
        {loadError && <div role="alert" className="absolute inset-4 grid place-items-center rounded-xl border border-amber-700/20 bg-white/95 p-5 text-center text-sm text-muted">{loadError}</div>}
        {!size && !loadError && <div className="absolute inset-4 grid place-items-center text-sm text-muted">Loading source page…</div>}
      </div>
      <div className="flex items-center justify-between gap-3 border-t border-line bg-card/80 px-3 py-1.5 text-[10px] text-muted">
        <span>{s.tool === "none" ? "Choose a tool in Measure or Sketch to mark this source page." : toolHint(s.tool)}</span>
        <span className="shrink-0 font-mono">{currentMarkup.length} marks on this page{highlightBoxes.length ? ` · ${highlightBoxes.length} evidence` : ""}</span>
      </div>
    </section>
  );
}

function MarkupOverlay({
  size,
  markups,
  highlights,
  tool,
  pending,
  hover,
  onPointerDown,
  onPointerMove,
  onPointerLeave,
}: {
  size: PageSize;
  markups: Markup[];
  highlights: { bbox: [number, number, number, number]; raw: string }[];
  tool: Tool;
  pending: { x: number; y: number }[];
  hover: { x: number; y: number } | null;
  onPointerDown: (event: React.PointerEvent<SVGSVGElement>) => void;
  onPointerMove: (event: React.PointerEvent<SVGSVGElement>) => void;
  onPointerLeave: () => void;
}) {
  const path = (points: { x: number; y: number }[]) => points.map((point, index) => `${index ? "L" : "M"}${point.x},${point.y}`).join(" ");
  const pendingPoints = hover && tool !== "none" && !(tool === "calibrate" && pending.length >= 2)
    ? [...pending, hover]
    : pending;

  return (
    <svg
      viewBox={`0 0 ${size.width} ${size.height}`}
      preserveAspectRatio="none"
      className={`absolute inset-0 size-full ${tool === "none" ? "pointer-events-none" : "cursor-crosshair"}`}
      role={tool === "none" ? undefined : "application"}
      aria-label={tool === "none" ? undefined : `${toolHint(tool)} Click the drawing to add a point.`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
    >
      {highlights.map((box, index) => {
        const unit = Math.max(size.width, size.height);
        const pad = unit / 300;
        const [x0, y0, x1, y1] = box.bbox;
        const cx = (x0 + x1) / 2;
        const cy = (y0 + y1) / 2;
        return (
          <g key={`evidence-${index}`} pointerEvents="none">
            <circle cx={cx} cy={cy} r={unit / 55 + Math.max(x1 - x0, y1 - y0) / 2} fill="none" stroke="#d68c2f" strokeWidth={unit / 500} strokeDasharray={`${unit / 120} ${unit / 160}`} />
            <rect x={x0 - pad} y={y0 - pad} width={x1 - x0 + pad * 2} height={y1 - y0 + pad * 2} fill="rgba(214,140,47,.22)" stroke="#b86d12" strokeWidth={unit / 700} />
            <title>{box.raw}</title>
          </g>
        );
      })}
      {markups.map((markup) => <ExistingMarkup key={markup.id} markup={markup} path={path(markup.points)} pageSize={size} />)}
      {pending.length > 0 && (
        <>
          <path d={path(pendingPoints)} fill={tool === "area" ? "rgba(20,94,83,.12)" : "none"} stroke="#d68c2f" strokeWidth={Math.max(size.width, size.height) / 500} strokeDasharray={`${Math.max(size.width, size.height) / 80} ${Math.max(size.width, size.height) / 110}`} strokeLinejoin="round" />
          {pending.map((point, index) => <circle key={`${point.x}:${point.y}:${index}`} cx={point.x} cy={point.y} r={Math.max(size.width, size.height) / 180} fill="#d68c2f" stroke="white" strokeWidth={Math.max(size.width, size.height) / 600} />)}
        </>
      )}
    </svg>
  );
}

function ExistingMarkup({ markup, path, pageSize }: { markup: Markup; path: string; pageSize: PageSize }) {
  const color = markup.kind === "sketch" ? "#3e7caa" : "#147562";
  const point = markup.points[0];
  const last = markup.points.at(-1);
  const middle = markup.points[Math.floor(markup.points.length / 2)];
  const size = Math.max(pageSize.width, pageSize.height);
  const sw = size / 650;
  if (markup.kind === "count" && point) {
    return <g><circle cx={point.x} cy={point.y} r={size / 110} fill="#d68c2f" stroke="white" strokeWidth={sw} /><text x={point.x} y={point.y} textAnchor="middle" dominantBaseline="central" fontSize={size / 90} fontWeight="700" fill="#fff">{Math.max(1, Math.round(markup.value))}</text></g>;
  }
  return <g>
    <path d={`${path}${markup.kind === "area" ? " Z" : ""}`} fill={markup.kind === "area" ? `${color}22` : "none"} stroke={color} strokeWidth={sw} strokeLinejoin="round" strokeLinecap="round" />
    {point && markup.kind === "length" && <circle cx={point.x} cy={point.y} r={size / 220} fill={color} />}
    {last && markup.kind === "length" && <circle cx={last.x} cy={last.y} r={size / 220} fill={color} />}
    {middle && <text x={middle.x} y={middle.y - size / 90} textAnchor="middle" fontSize={size / 100} fontWeight="600" fill={color} stroke="white" strokeWidth={size / 240} paintOrder="stroke">{markup.value.toFixed(markup.kind === "count" ? 0 : 2)} {markup.unit}</text>}
  </g>;
}

function sourcePoint(event: React.PointerEvent<SVGSVGElement>, size: PageSize) {
  const rect = event.currentTarget.getBoundingClientRect();
  return {
    x: Math.max(0, Math.min(size.width, ((event.clientX - rect.left) / rect.width) * size.width)),
    y: Math.max(0, Math.min(size.height, ((event.clientY - rect.top) / rect.height) * size.height)),
  };
}

function measuredFitScale(size: PageSize, viewport: { width: number; height: number }) {
  return Math.min(Math.max(1, viewport.width - 40) / size.width, Math.max(1, viewport.height - 40) / size.height);
}

function takeoffPageCount(takeoff: unknown | null) {
  if (!takeoff || typeof takeoff !== "object") return 0;
  const document = (takeoff as { document?: unknown }).document;
  if (!document || typeof document !== "object") return 0;
  const pages = (document as { pages?: unknown }).pages;
  return Array.isArray(pages) ? pages.length : 0;
}

function toolHint(tool: Tool) {
  return tool === "length" ? "Length: click two points." : tool === "area" ? "Area: add polygon points, then press Enter to close." : tool === "count" ? "Count: click to place a marker." : tool === "sketch" ? "Manual trace: click points, then press Enter to commit." : tool === "calibrate" ? "Calibration: select both ends of a labelled dimension." : "";
}
