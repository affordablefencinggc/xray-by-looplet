import { useEffect, useMemo, useState } from "react";
import type { PlanBinary } from "./documentContract";
import { useStudio } from "./store";
import { AdjustableTopRow } from "./AdjustableTopRow";
import { DocumentPreview } from "./DocumentPreview";
import { generateLiveWireframe, pathData, type LiveWireframe } from "./liveWireframe";
import "./liveWireframe.css";

export function LiveWireframeViewer({ source, jobId, jobName, page, pageCount }: {
  source: PlanBinary; jobId: string; jobName: string; page: number; pageCount: number;
}) {
  const [result, setResult] = useState<LiveWireframe | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [running, setRunning] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [compare, setCompare] = useState(false);
  const engineAvailable = import.meta.env.DEV;
  useEffect(() => {
    if (!engineAvailable) {
      setResult(null); setRunning(false);
      setError("This build has no live Python connection. No example model was substituted.");
      return;
    }
    const controller = new AbortController();
    setResult(null); setError(null); setRunning(true); setZoom(1);
    // Hydration can restore the document before its selected sheet. Coalesce that
    // transient state instead of launching and immediately cancelling a worker.
    const timer = setTimeout(() => { void generateLiveWireframe(source, page, controller.signal).then(value => {
      const current = useStudio.getState();
      if (!controller.signal.aborted && current.job.id === jobId && current.job.activeDocumentId === source.documentId && current.activePlanBinary === source && current.sheet + 1 === page) setResult(value);
    }).catch(cause => {
      if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : String(cause));
    }).finally(() => { if (!controller.signal.aborted) setRunning(false); }); }, 250);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [source, jobId, page, attempt, engineAvailable]);
  const drawing = result?.pages[0];
  const paths = useMemo(() => drawing?.paths.map(path => ({ id: path.id, d: pathData(path) })) ?? [], [drawing]);
  const omissions = drawing ? Object.entries(drawing.omissions).filter(([, count]) => count > 0).map(([name, count]) => `${name}: ${count}`).join(" · ") : "";
  return <section className="live-wireframe" aria-label="Current project live wireframe" data-live-status={running ? "running" : error ? "error" : drawing?.status ?? "idle"}
    data-job-id={jobId} data-source-sha256={source.sha256} data-document-id={source.documentId} data-page={page}>
    <AdjustableTopRow id="live-wireframe" label="Live wireframe controls" minHeight={88}>
      <div className="live-wireframe-heading"><div><strong>{jobName}</strong><div>{source.name} · Page {page} of {pageCount}</div></div>
        <div className="live-wireframe-controls">
          <label>Source page <select aria-label="Wireframe source page" value={page} onChange={event => useStudio.getState().setSheet(Number(event.target.value) - 1)}>
            {Array.from({ length: Math.min(pageCount, 100) }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
          </select></label>
          <button type="button" className="pill" disabled={running || !engineAvailable} onClick={() => setAttempt(value => value + 1)}>Regenerate from current PDF</button>
          <button type="button" className="pill" disabled={!drawing} onClick={() => setZoom(value => Math.min(8, value * 1.4))}>Zoom +</button>
          <button type="button" className="pill" disabled={!drawing} onClick={() => setZoom(value => Math.max(1, value / 1.4))}>Zoom −</button>
          <button type="button" className="pill" onClick={() => setZoom(1)}>Fit</button>
          <button type="button" className="pill" aria-pressed={compare} onClick={() => setCompare(value => !value)}>Compare original</button>
        </div></div>
    </AdjustableTopRow>
    <p className="live-wireframe-notice"><strong>Live 2D source outlines—not a reconstructed 3D building or a quantity takeoff.</strong> Uses local Python extraction when connected. Heights, walls and roof faces are not inferred.</p>
    <div role="status" className="live-wireframe-status">{running ? "Running Python source extraction on the current drawing…" : drawing ? `${drawing.pathCount.toLocaleString()} paths · ${drawing.counts.segments.toLocaleString()} source segments · ${drawing.widthPt.toFixed(2)} × ${drawing.heightPt.toFixed(2)} page points` : "No live geometry available."}</div>
    {error && <p role="alert" className="live-wireframe-notice">{error} Your drawing and saved jobs are unchanged.</p>}
    {drawing?.status === "unsupported" && <p className="live-wireframe-notice">No supported vector paths were found on this page. Scanned images need tracing; no substitute building has been generated.</p>}
    {drawing && <p className="live-wireframe-notice">Omitted objects: {omissions || "none reported"}. Outlines preserve curves but not fills, text, clipping or image content. These omissions can make the drawing incomplete.</p>}
    <div className="live-wireframe-panes" data-compare={compare}>
      <div className="live-wireframe-canvas">
        {drawing && paths.length > 0 && <svg role="img" aria-label={`Live extracted wireframe, ${source.name}, page ${page}`} viewBox={`0 0 ${drawing.widthPt} ${drawing.heightPt}`}
          style={{ width: `${zoom * 100}%`, height: `${zoom * 100}%` }} data-path-count={paths.length}>
          <g fill="none" stroke="currentColor" strokeWidth={0.55} strokeLinecap="round" strokeLinejoin="round">{paths.map(path => <path key={path.id} d={path.d} />)}</g>
        </svg>}
      </div>
      {compare && <div className="live-wireframe-original"><DocumentPreview binary={source} pageIndex={page - 1} /></div>}
    </div>
    <details className="live-wireframe-notice"><summary>Source identity and limits</summary><code>{source.sha256}</code><p>Job {jobId} · document {source.documentId}. Changing job, document or sheet discards the previous result. This connection is currently available in the local development app; desktop packaging and hosted deployment are not qualified.</p></details>
  </section>;
}