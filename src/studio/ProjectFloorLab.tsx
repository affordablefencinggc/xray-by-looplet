import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { LoopletMark } from "./LoopletMark";
import { useReportBusy } from "./busyIndicator";
import type { FramingDefaults } from "./framingDefaults.ts";
import type { LivePlanTrace } from "./planTrace.ts";
import { plainFailureText, PLAN_TRACE_UNAVAILABLE_TEXT } from "./plainFailureText.ts";
import type { PresentationModel } from "./sourceModel.ts";
import type { FramingOutcome } from "./traceFraming.ts";
import { useStudio } from "./store";
import { floorLabBindingForRender, resolveFloorLabSource, sameFloorLabBinding, type FloorLabBinding, type FloorLabState } from "./floorLabSource.ts";
import { buildFloorConstructionSequence, visibleFloorConstructionPartIds } from "./floorConstructionSequence.ts";
import { openingScheduleMatchNote, openingScheduleReconciliationNote, untracedScopeNote } from "./planTraceNotes.ts";
import "./projectFloorLab.css";

const SourceModelViewer = lazy(() =>
  import("./SourceModelViewer").then((mod) => ({ default: mod.SourceModelViewer })),
);

const FramingDefaultsSync = lazy(() =>
  import("./framingDefaultsStore.ts").then((mod) => ({
    default: function FramingDefaultsSyncInner({ onChange }: { onChange: (value: FramingDefaults) => void }) {
      const value = mod.useFramingDefaults();
      useEffect(() => {
        onChange(value);
      }, [value, onChange]);
      return null;
    },
  })),
);

type TraceResult = { binding: FloorLabBinding; trace: LivePlanTrace };
type FramingResult = { binding: FloorLabBinding; outcome: FramingOutcome; model: PresentationModel | null };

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
  const [defaults, setDefaults] = useState<FramingDefaults | null>(null);
  const defaultsKey = defaults ? JSON.stringify(defaults) : "";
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
  // A binding is admitted after React has observed the exact active project
  // source. Until then, render an honest checking state instead of retaining a
  // model, step, or selection from the previous project/drawing/sheet.
  const [admittedBinding, setAdmittedBinding] = useState<FloorLabBinding | null>(null);
  const renderBinding = floorLabBindingForRender(binding, admittedBinding);
  const [traceResult, setTraceResult] = useState<TraceResult | null>(null);
  const [framingResult, setFramingResult] = useState<FramingResult | null>(null);
  const [traceBusy, setTraceBusy] = useState(false);
  const [framingBusy, setFramingBusy] = useState(false);
  const [traceError, setTraceError] = useState<string | null>(null);
  const [framingError, setFramingError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [stageIndex, setStageIndex] = useState(0);
  const [revealedCount, setRevealedCount] = useState(0);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (hydrationStatus === "idle" || hydrationStatus === "loading") void hydratePersistence();
  }, [hydratePersistence, hydrationStatus]);

  useEffect(() => {
    setAdmittedBinding(binding);
  }, [binding]);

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
    void import("./planTrace.ts")
      .then(async (planTraceMod) => {
        const trace = await planTraceMod.generatePlanTrace(sourceBinding.binary, sourceBinding.page, controller.signal);
        const current = resolveCurrentSource();
        if (controller.signal.aborted || current.status !== "ready" || !sameFloorLabBinding(sourceBinding, current.binding)) return;
        if (trace.scene.source.sha256.toLowerCase() !== sourceBinding.sourceSha256)
          throw new Error("The generated model does not belong to the active project drawing.");
        if (trace.scene.source.name !== sourceBinding.sourceName)
          throw new Error("The generated model names a different drawing than the active project source.");
        setTraceResult({ binding: sourceBinding, trace });
      })
      .catch(async (cause) => {
        if (controller.signal.aborted) return;
        const isNeedsThickness =
          cause instanceof Error &&
          (cause.name === "PlanTraceNeedsWallThickness" ||
            cause instanceof (await import("./planTrace.ts")).PlanTraceNeedsWallThickness);
        setTraceError(
          isNeedsThickness
            ? "This sheet draws its walls as single lines, which do not say how thick they are. Open Visualise > Existing building visualisation and type the wall thickness there."
            : cause instanceof Error
              ? plainFailureText(cause.message, PLAN_TRACE_UNAVAILABLE_TEXT)
              : "The current drawing could not be traced.",
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setTraceBusy(false);
      });
    return () => controller.abort();
  }, [binding, attempt]);

  const currentTrace = renderBinding && traceResult && sameFloorLabBinding(traceResult.binding, renderBinding) ? traceResult.trace : null;
  const traceScopeDisclosure = currentTrace ? untracedScopeNote(currentTrace.scene) : null;
  const traceOpeningReconciliation = currentTrace ? openingScheduleReconciliationNote(currentTrace.scene.summary) : null;
  const traceOpeningMatch = currentTrace ? openingScheduleMatchNote(currentTrace.scene.summary) : null;

  useEffect(() => {
    if (!binding || !currentTrace || !defaults) {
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
    void Promise.all([import("./traceFraming.ts"), import("./planTrace.ts")])
      .then(async ([{ frameTrace }, { sourceBuildingToPresentationModel }]) => {
        const outcome = await frameTrace(currentTrace.scene, defaults);
        const current = resolveCurrentSource();
        if (!active || current.status !== "ready" || !sameFloorLabBinding(sourceBinding, current.binding)) return;
        if (outcome.framed.scene.source.sha256.toLowerCase() !== sourceBinding.sourceSha256)
          throw new Error("Generated framing was discarded because its source drawing changed.");
        setFramingResult({
          binding: sourceBinding,
          outcome,
          model: sourceBuildingToPresentationModel(outcome.framed.scene),
        });
      })
      .catch((cause) => {
        if (active) setFramingError(cause instanceof Error ? cause.message : "Wall framing could not be generated from this drawing.");
      })
      .finally(() => {
        if (active) setFramingBusy(false);
      });
    return () => { active = false; };
  }, [binding, currentTrace, defaults, defaultsKey]);

  const currentFramingEntry = renderBinding && framingResult && sameFloorLabBinding(framingResult.binding, renderBinding) ? framingResult : null;
  const currentFraming = currentFramingEntry?.outcome ?? null;
  const framedModel = currentFramingEntry?.model ?? null;
  const stages = useMemo(
    () => buildFloorConstructionSequence(currentTrace?.model ?? null, framedModel),
    [currentTrace?.model, framedModel],
  );
  const stage = stages[stageIndex] ?? stages[0]!;
  const model = stage.modelKind === "framing" ? framedModel : currentTrace?.model ?? null;
  const viewerMode = stage.modelKind === "framing" ? "framing" : "plan-trace";
  const visibleNodeIds = useMemo(
    () => visibleFloorConstructionPartIds(stage, revealedCount),
    [stage, revealedCount],
  );
  const stageStepCount = stage.stepPartIds.length;
  const safeRevealedCount = Math.min(revealedCount, stageStepCount);
  const cumulativeVisibleCount = stage.contextPartIds.length + safeRevealedCount;
  const modelIsCurrent = Boolean(
    renderBinding &&
    model &&
    model.source.sha256.toLowerCase() === renderBinding.sourceSha256 &&
    model.source.name === renderBinding.sourceName,
  );
  const sourceTitle = renderBinding?.sourceName ?? "No active drawing";
  const isRestoring = sourceState.status === "restoring";
  const isCheckingSource = sourceState.status === "ready" && !renderBinding;
  useReportBusy("floor-trace", traceBusy || framingBusy || isRestoring || isCheckingSource);
  const inactiveSourceMessage = sourceState.status === "ready"
    ? "Checking this project’s exact source before displaying its model…"
    : sourceState.message;

  useEffect(() => {
    setStageIndex(0);
    setRevealedCount(0);
    setPlaying(false);
  }, [binding?.key, binding?.page, attempt]);

  useEffect(() => {
    if (!playing || stageStepCount === 0 || safeRevealedCount >= stageStepCount) {
      if (playing && safeRevealedCount >= stageStepCount) setPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => setRevealedCount((count) => Math.min(stageStepCount, count + 1)), 80);
    return () => window.clearTimeout(timer);
  }, [playing, stageStepCount, safeRevealedCount, binding?.key, binding?.page]);

  function goToStage(nextIndex: number) {
    if (nextIndex < 0 || nextIndex >= stages.length || stages[nextIndex]!.state === "waiting") return;
    setPlaying(false);
    setStageIndex(nextIndex);
    setRevealedCount(nextIndex < stageIndex ? stages[nextIndex]!.stepPartIds.length : 0);
  }

  function changePage(value: string) {
    const page = Number(value);
    if (!renderBinding || !Number.isInteger(page) || page < 1 || page > renderBinding.pageCount || page > 2000) return;
    useStudio.getState().setSheet(page - 1);
  }

  return (
    <main className="project-floor-lab" data-project-id={renderBinding?.projectId ?? ""} data-source-id={renderBinding?.documentId ?? ""}>
      <Suspense fallback={null}>
        <FramingDefaultsSync onChange={setDefaults} />
      </Suspense>
      <header className="project-floor-header">
        <Link to="/" aria-label="Back to X-Ray">← <span>X-RAY</span><small>/ FLOOR LAB</small></Link>
        <div className="project-floor-heading">
          <p className="project-floor-kicker">CURRENT PROJECT · SOURCE-LINKED MODEL</p>
          <h1>{renderBinding ? job.name : "Floor Lab"}</h1>
          <p>{renderBinding ? `${sourceTitle} · Sheet ${renderBinding.page} of ${renderBinding.pageCount}` : inactiveSourceMessage}</p>
        </div>
        <span className="project-floor-status">{renderBinding ? "SOURCE BOUND" : isCheckingSource ? "SOURCE CHECK" : sourceState.status.toUpperCase()}</span>
      </header>

      {renderBinding ? (
        <div className="project-floor-workspace">
          <aside className="project-floor-rail" aria-label="Active project and model layers">
            <section>
              <p className="project-floor-kicker">PROJECT</p>
              <h2>{job.name}</h2>
              <dl>
                <div><dt>Drawing</dt><dd title={renderBinding.sourceName}>{renderBinding.sourceName}</dd></div>
                <div><dt>Sheet</dt><dd><select aria-label="Source sheet" value={renderBinding.page} onChange={(event) => changePage(event.target.value)}>{Array.from({ length: Math.min(renderBinding.pageCount, 2000) }, (_, index) => <option key={index + 1} value={index + 1}>Sheet {index + 1}</option>)}</select></dd></div>
                <div><dt>Source hash</dt><dd>{renderBinding.sourceSha256.slice(0, 12)}…</dd></div>
              </dl>
            </section>
            <section>
              <p className="project-floor-kicker">CONSTRUCTION STEPS</p>
              {stages.map((candidate, index) => <button key={candidate.id} type="button" className={stageIndex === index ? "is-selected" : ""} disabled={candidate.state === "waiting"} aria-pressed={stageIndex === index} onClick={() => goToStage(index)}>
                <span>{String(index + 1).padStart(2, "0")}</span><strong>{candidate.title}</strong><small>{candidate.state === "unresolved" ? "Not extracted · 0 generated parts" : candidate.id === "source-trace" ? `${candidate.stepPartIds.length} source-linked parts` : candidate.state === "waiting" ? "Waiting for source-bound framing" : `${candidate.stepPartIds.length} inferred timber parts`}</small>
              </button>)}
            </section>
            {currentTrace && (
              <section className="project-floor-scope" aria-label="2D plan trace scope and opening schedule reconciliation">
                <p className="project-floor-kicker">2D FLOOR PLAN SCOPE</p>
                {traceScopeDisclosure && (
                  <p className="project-floor-disclosure" role="note" data-testid="floor-lab-untraced-scope">
                    {traceScopeDisclosure}
                  </p>
                )}
                {traceOpeningReconciliation ? (
                  <p className="project-floor-reconciliation" role="alert" data-testid="floor-lab-opening-reconciliation">
                    {traceOpeningReconciliation}
                  </p>
                ) : traceOpeningMatch ? (
                  <p className="project-floor-reconciliation is-matched" role="status" data-testid="floor-lab-opening-reconciliation">
                    {traceOpeningMatch}
                  </p>
                ) : null}
              </section>
            )}
            {currentFraming && <section className="project-floor-assumptions">
              <p className="project-floor-kicker">FRAMING BASIS</p>
              <p>Member layout is generated from the traced walls and this device’s framing defaults. Studs, ribbon plates, noggins and lintels are inferred display geometry, not a structural design or takeoff.</p>
              <p>{currentFraming.counts.runs} wall runs · {currentFraming.counts.openings} openings · {currentFraming.counts.parts} individually tagged parts</p>
            </section>}
          </aside>

          <section className="project-floor-main" aria-label="Project construction model">
            <div className="project-floor-toolbar">
              <div>
                <p className="project-floor-kicker">STEP {String(stageIndex + 1).padStart(2, "0")} OF {stages.length} · {stage.id === "foundation" ? "FOUNDATION EVIDENCE" : stage.id === "wall-framing" ? "SOURCE-DERIVED WALL FRAMING" : "AUTOMATIC PLAN TRACE"}</p>
                <h2>{stage.title}</h2>
              </div>
              <button type="button" onClick={() => setAttempt((value) => value + 1)} disabled={traceBusy} aria-label="Trace this drawing again">Regenerate</button>
            </div>

            <section
              className="project-floor-sequence"
              aria-label="Step-by-step construction model"
              data-testid="project-floor-sequence"
              data-stage-id={stage.id}
              data-step-part-count={stageStepCount}
              data-visible-part-count={visibleNodeIds.length}
              data-unique-visible-part-count={new Set(visibleNodeIds).size}
            >
              <p>{stage.description}</p>
              <div className="project-floor-stage-controls">
                <button type="button" onClick={() => goToStage(stageIndex - 1)} disabled={stageIndex === 0}>← Previous</button>
                <button type="button" onClick={() => { setRevealedCount(0); setPlaying(true); }} disabled={playing || stageStepCount === 0 || safeRevealedCount >= stageStepCount}>Play stage</button>
                <button type="button" onClick={() => setPlaying(false)} disabled={!playing}>Pause</button>
                <button type="button" onClick={() => { setPlaying(false); setRevealedCount(0); }} disabled={stageStepCount === 0}>Replay</button>
                <button type="button" onClick={() => goToStage(stageIndex + 1)} disabled={stageIndex + 1 >= stages.length || stages[stageIndex + 1]?.state === "waiting"}>Next →</button>
              </div>
              <div className="project-floor-stage-progress">
                <label htmlFor="floor-construction-progress">{stage.id === "foundation" ? `Foundation parts: 0 · ${stage.contextPartIds.length} plan-context parts shown` : stage.id === "source-trace" ? `Source-traced parts shown: ${safeRevealedCount} / ${stageStepCount}` : `Cumulative visible: ${cumulativeVisibleCount} parts · wall-framing parts: ${safeRevealedCount} / ${stageStepCount}`}</label>
                {stageStepCount > 0 && <input id="floor-construction-progress" type="range" min={0} max={stageStepCount} step={1} value={safeRevealedCount} aria-label={`${stage.title} revealed part count`} onChange={(event) => { setPlaying(false); setRevealedCount(Number(event.target.value)); }} />}
              </div>
            </section>

            {(traceBusy || framingBusy) && <p className="project-floor-loading" role="status"><LoopletMark size={22} spinning />{traceBusy ? "Tracing your drawing" : "Generating framing from this drawing"}</p>}
            {traceError && <div className="project-floor-error" role="alert"><strong>This drawing did not produce a model.</strong><span>{traceError}</span></div>}
            {framingError && currentTrace && <p className="project-floor-note" role="status">Framing was not substituted from another source: {framingError}</p>}

            <Suspense fallback={<div className="project-floor-loading" role="status"><LoopletMark size={22} spinning />Loading 3D viewer…</div>}>
              <SourceModelViewer
                model={modelIsCurrent ? model : null}
                planName={sourceTitle}
                mode={viewerMode}
                visibleNodeIds={visibleNodeIds}
                modelRevision={`${renderBinding.key}:${viewerMode}:${defaultsKey}`}
                message={traceBusy ? "The current drawing is being traced. No existing model is shown while this runs." : traceError ?? stage.description}
              />
            </Suspense>

            {currentTrace && <footer className="project-floor-evidence">
              <span>Selected source sheet {currentTrace.selection.page}</span>
              <span>{currentTrace.scene.summary.wallRuns} traced wall runs</span>
              <span>{currentTrace.scene.summary.openings} traced openings{currentTrace.scene.summary.openingSchedule ? ` (${currentTrace.scene.summary.openings} traced vs ${currentTrace.scene.summary.openingSchedule.total} scheduled)` : ""}</span>
              <span>SHA-256 {renderBinding.sourceSha256.slice(0, 16)}…</span>
            </footer>}
          </section>
        </div>
      ) : (
        <section className="project-floor-empty">
          {isRestoring || isCheckingSource ? <LoopletMark size={30} spinning /> : <span className="project-floor-empty-icon" aria-hidden="true">⌂</span>}
          <p className="project-floor-kicker">{isRestoring ? "RESTORING PROJECT" : isCheckingSource ? "CHECKING PROJECT SOURCE" : "NO PROJECT MODEL"}</p>
          <h2>{isRestoring || isCheckingSource ? "Checking the active drawing" : sourceState.status === "unsupported" ? "This source cannot be traced here yet" : "Open a drawing to generate its model"}</h2>
          <p>{isCheckingSource ? "No previous project model or construction step is shown while the active source is being checked." : inactiveSourceMessage}</p>
          <Link to="/">Back to the project workspace</Link>
        </section>
      )}
    </main>
  );
}
