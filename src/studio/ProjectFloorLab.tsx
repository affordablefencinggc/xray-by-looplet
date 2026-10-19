import { useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { LoopletMark } from "./LoopletMark";
import { SourceModelViewer } from "./SourceModelViewer";
import { sourceBuildingToPresentationModel, generatePlanTrace, type LivePlanTrace } from "./planTrace.ts";
import { frameTrace, type FramingOutcome } from "./traceFraming.ts";
import { getFramingDefaults, useFramingDefaults } from "./framingDefaultsStore.ts";
import { useStudio } from "./store";
import { resolveFloorLabSource, sameFloorLabBinding, type FloorLabBinding, type FloorLabState } from "./floorLabSource.ts";
import "./projectFloorLab.css";

type TraceResult = { binding: FloorLabBinding; trace: LivePlanTrace };
type FramingResult = { binding: FloorLabBinding; outcome: FramingOutcome };

function resolveCurrentSource(): ReturnType<typeof resolveFloorLabSource> {
  const state = useStudio.getState();
  return resolveFloorLabSource(state as FloorLabState);
}

export function ProjectFloorLab() {
  const job = useStudio((state) => state.job);
  const activePlanProjectId = useStudio((state) => state.activePlanProjectId);
  const activePlanBinary = useStudio((state) => state.activePlanBinary);
  const sheet = useStudio((state) => state.sheet);
  const persistenceHydrated = useStudio((state) => state.persistenceHydrated);
  const hydrationStatus = useStudio((state) => state.hydrationStatus);
  const persistenceRecoveryBlocked = useStudio((state) => state.persistenceRecoveryBlocked);
  const projectWriteStale = useStudio((state) => state.projectWriteStale);
  const assetReadiness = useStudio((state) => state.assetReadiness);
  const hydratePersistence = useStudio((state) => state.hydratePersistence);
  const defaults = useFramingDefaults();
  const defaultsKey = JSON.stringify(defaults);
  const sourceState = useMemo(
    () => resolveFloorLabSource({
      job,
      activePlanProjectId,
      activePlanBinary,
      sheet,
      persistenceHydrated,
      hydrationStatus,
      persistenceRecoveryBlocked,
      projectWriteStale,
      assetReadiness,
    } as FloorLabState),
    [job, activePlanProjectId, activePlanBinary, sheet, persistenceHydrated, hydrationStatus, persistenceRecoveryBlocked, projectWriteStale, assetReadiness],
  );
  const binding = sourceState.status === "ready" ? sourceState.binding : null;
  const [traceResult, setTraceResult] = useState<TraceResult | null>(null);
  const [framingResult, setFramingResult] = useState<FramingResult | null>(null);
  const [traceBusy, setTraceBusy] = useState(false);
  const [framingBusy, setFramingBusy] = useState(false);
  const [traceError, setTraceError] = useState<string | null>(null);
  const [framingError, setFramingError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [view, setView] = useState<"trace" | "framing">("framing");

  useEffect(() => {
    if (hydrationStatus === "idle" || hydrationStatus === "loading") void hydratePersistence();
  }, [hydratePersistence, hydrationStatus]);

  useEffect(() => {
    if (!binding) {
      setTraceResult(null);
      setFramingResult(null);
      setTraceBusy(false);
      setFramingBusy(false);
      setTraceError(null);
      setFramingError(null);
      return;
    }
    const sourceBinding = binding;
    const controller = new AbortController();
    setTraceResult(null);
    setFramingResult(null);
    setTraceError(null);
    setFramingError(null);
    setTraceBusy(true);
    setFramingBusy(false);
    setView("trace");
    void generatePlanTrace(sourceBinding.binary, sourceBinding.page, controller.signal)
      .then((trace) => {
        const current = resolveCurrentSource();
        if (controller.signal.aborted || current.status !== "ready" || !sameFloorLabBinding(sourceBinding, current.binding)) return;
        if (trace.scene.source.sha256.toLowerCase() !== sourceBinding.sourceSha256)
          throw new Error("The generated model does not belong to the active project drawing.");
        if (trace.scene.source.name !== sourceBinding.sourceName)
          throw new Error("The generated model names a different drawing than the active project source.");
        setTraceResult({ binding: sourceBinding, trace });
      })
      .catch((cause) => {
        if (!controller.signal.aborted)
          setTraceError(cause instanceof Error ? cause.message : "The current drawing could not be traced.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setTraceBusy(false);
      });
    return () => controller.abort();
  }, [binding?.key, binding?.binary, attempt]);

  const currentTrace = binding && traceResult && sameFloorLabBinding(traceResult.binding, binding) ? traceResult.trace : null;

  useEffect(() => {
    if (!binding || !currentTrace) {
      setFramingResult(null);
      setFramingBusy(false);
      setFramingError(null);
      return;
    }
    const sourceBinding = binding;
    let active = true;
    setFramingResult(null);
    setFramingError(null);
    setFramingBusy(true);
    void frameTrace(currentTrace.scene, getFramingDefaults())
      .then((outcome) => {
        const current = resolveCurrentSource();
        if (!active || current.status !== "ready" || !sameFloorLabBinding(sourceBinding, current.binding)) return;
        if (outcome.framed.scene.source.sha256.toLowerCase() !== sourceBinding.sourceSha256)
          throw new Error("Generated framing was discarded because its source drawing changed.");
        setFramingResult({ binding: sourceBinding, outcome });
        setView("framing");
      })
      .catch((cause) => {
        if (active) setFramingError(cause instanceof Error ? cause.message : "Wall framing could not be generated from this drawing.");
      })
      .finally(() => {
        if (active) setFramingBusy(false);
      });
    return () => { active = false; };
  }, [binding?.key, currentTrace, defaultsKey]);

  const currentFraming = binding && framingResult && sameFloorLabBinding(framingResult.binding, binding) ? framingResult.outcome : null;
  const model = useMemo(() => {
    if (view === "framing" && currentFraming) return sourceBuildingToPresentationModel(currentFraming.framed.scene);
    return currentTrace?.model ?? null;
  }, [view, currentFraming, currentTrace]);
  const modelIsCurrent = Boolean(binding && model && model.source.sha256.toLowerCase() === binding.sourceSha256);
  const sourceTitle = binding?.sourceName ?? "No active drawing";
  const isRestoring = sourceState.status === "restoring";

  function changePage(value: string) {
    const page = Number(value);
    if (!binding || !Number.isInteger(page) || page < 1 || page > binding.pageCount || page > 100) return;
    useStudio.getState().setSheet(page - 1);
  }

  return (
    <main className="project-floor-lab">
      <header className="project-floor-header">
        <Link to="/" aria-label="Back to X-Ray">← <span>X-RAY</span><small>/ FLOOR LAB</small></Link>
        <div className="project-floor-heading">
          <p className="project-floor-kicker">CURRENT PROJECT · SOURCE-LINKED MODEL</p>
          <h1>{sourceState.status === "ready" ? job.name : "Floor Lab"}</h1>
          <p>{sourceState.status === "ready" ? `${sourceTitle} · Sheet ${sourceState.binding.page} of ${sourceState.binding.pageCount}` : sourceState.message}</p>
        </div>
        <span className="project-floor-status">{sourceState.status === "ready" ? "SOURCE BOUND" : sourceState.status.toUpperCase()}</span>
      </header>

      {sourceState.status === "ready" ? (
        <div className="project-floor-workspace">
          <aside className="project-floor-rail" aria-label="Active project and model layers">
            <section>
              <p className="project-floor-kicker">PROJECT</p>
              <h2>{job.name}</h2>
              <dl>
                <div><dt>Drawing</dt><dd title={sourceState.binding.sourceName}>{sourceState.binding.sourceName}</dd></div>
                <div><dt>Sheet</dt><dd><select aria-label="Source sheet" value={sourceState.binding.page} onChange={(event) => changePage(event.target.value)}>{Array.from({ length: Math.min(sourceState.binding.pageCount, 100) }, (_, index) => <option key={index + 1} value={index + 1}>Sheet {index + 1}</option>)}</select></dd></div>
                <div><dt>Source hash</dt><dd>{sourceState.binding.sourceSha256.slice(0, 12)}…</dd></div>
              </dl>
            </section>
            <section>
              <p className="project-floor-kicker">MODEL LAYERS</p>
              <button type="button" className={view === "trace" ? "is-selected" : ""} disabled={!currentTrace} aria-pressed={view === "trace"} onClick={() => setView("trace")}>
                <span>01</span><strong>Plan trace</strong><small>{currentTrace ? `${currentTrace.scene.objects.length} source-linked parts` : traceBusy ? "Tracing current sheet…" : "Unavailable"}</small>
              </button>
              <button type="button" className={view === "framing" ? "is-selected" : ""} disabled={!currentFraming} aria-pressed={view === "framing"} onClick={() => setView("framing")}>
                <span>02</span><strong>Wall framing</strong><small>{currentFraming ? `${currentFraming.counts.parts} inferred timber parts` : framingBusy ? "Building from this trace…" : "Unavailable for this sheet"}</small>
              </button>
            </section>
            {currentFraming && <section className="project-floor-assumptions">
              <p className="project-floor-kicker">FRAMING BASIS</p>
              <p>Member layout is generated from the traced walls and this device’s framing defaults. Studs, ribbon plates, noggins and lintels are inferred display geometry, not a structural design or takeoff.</p>
              <p>{currentFraming.counts.runs} wall runs · {currentFraming.counts.openings} openings · {currentFraming.counts.parts} individually tagged parts</p>
            </section>}
          </aside>

          <section className="project-floor-main" aria-label="Project construction model">
            <div className="project-floor-toolbar">
              <div>
                <p className="project-floor-kicker">{view === "framing" ? "SOURCE-DERIVED WALL FRAMING" : "AUTOMATIC PLAN TRACE"}</p>
                <h2>{view === "framing" ? "Framing from this drawing" : "Geometry traced from this sheet"}</h2>
              </div>
              <button type="button" onClick={() => setAttempt((value) => value + 1)} disabled={traceBusy} aria-label="Trace this drawing again">Regenerate</button>
            </div>

            {(traceBusy || framingBusy) && <p className="project-floor-loading" role="status"><LoopletMark size={22} spinning />{traceBusy ? "Tracing your drawing" : "Generating framing from this drawing"}</p>}
            {traceError && <div className="project-floor-error" role="alert"><strong>This drawing did not produce a model.</strong><span>{traceError}</span></div>}
            {framingError && currentTrace && <p className="project-floor-note" role="status">Framing was not substituted from another source: {framingError}</p>}

            <SourceModelViewer
              model={modelIsCurrent ? model : null}
              planName={sourceTitle}
              mode={view === "framing" && currentFraming ? "framing" : "plan-trace"}
              modelRevision={`${sourceState.binding.key}:${view}:${defaultsKey}`}
              message={traceBusy ? "The current drawing is being traced. No existing model is shown while this runs." : traceError ?? (currentTrace ? "This model is bound to the active project, drawing hash, and selected page. Display assumptions are not used for takeoff quantities." : "No current-project geometry is available to show. Floor Lab will not invent or reuse a sample building.")}
            />

            {currentTrace && <footer className="project-floor-evidence">
              <span>Selected source sheet {currentTrace.selection.page}</span>
              <span>{currentTrace.scene.summary.wallRuns} traced wall runs</span>
              <span>{currentTrace.scene.summary.openings} traced openings</span>
              <span>SHA-256 {sourceState.binding.sourceSha256.slice(0, 16)}…</span>
            </footer>}
          </section>
        </div>
      ) : (
        <section className="project-floor-empty">
          {isRestoring ? <LoopletMark size={30} spinning /> : <span className="project-floor-empty-icon" aria-hidden="true">⌂</span>}
          <p className="project-floor-kicker">{isRestoring ? "RESTORING PROJECT" : "NO PROJECT MODEL"}</p>
          <h2>{isRestoring ? "Checking the active drawing" : sourceState.status === "unsupported" ? "This source cannot be traced here yet" : "Open a drawing to generate its model"}</h2>
          <p>{sourceState.message}</p>
          <Link to="/">Back to the project workspace</Link>
        </section>
      )}
    </main>
  );
}
