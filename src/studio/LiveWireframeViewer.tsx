import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import type { PlanBinary } from "./documentContract.ts";
import { detectHost } from "./engine";
import { useStudio } from "./store";
import { activePlanForCurrentProject, type ActivePlanScopeState } from "./activePlanScope";
import { AdjustableTopRow } from "./AdjustableTopRow";
import { DocumentPreview } from "./DocumentPreview";
import { WaitingStatus } from "./WaitingStatus";
import { useReportBusy } from "./busyIndicator";
import { lockedTraceScales, noModelStatusLine } from "./planTraceGate";
import { plainFailureText, PLAN_TRACE_UNAVAILABLE_TEXT, SOURCE_LINES_UNAVAILABLE_TEXT } from "./plainFailureText";
import type { LivePlanTrace, PlanTraceNeedsWallThickness as PlanTraceNeedsWallThicknessError } from "./planTrace";
import { WallThicknessForm } from "./WallThicknessForm";
import { strokedWallsNote } from "./wallThickness";
import { nextFloorName, offerText, sheetsToStack, stackedText, type PlanSheet } from "./planTraceFloors";
import { planTraceProgressText, planTraceRequestPage } from "./planTraceDiscovery";
import { openingTagHighlight, openingTagRows } from "./openingTagReadoutModel";
import { OpeningTagPlanLabels, OpeningTagReadout } from "./OpeningTagReadout";
import { dimensionCheckNote, openingScheduleMatchNote, openingScheduleReconciliationNote, openingsNote, openingsText, planTraceReadNotes, sheetsNotReadAdvice, sheetsNotReadText, thinnedOutlineNote, untracedScopeNote } from "./planTraceNotes";
import { pathData, type LiveWireframe } from "./liveWireframe";
import type { FramingDefaults } from "./framingDefaults";
import type { FramingOutcome } from "./traceFraming";
import type { PresentationModel } from "./sourceModel";
import { FramingOpeningsSummary } from "./FramingOpeningsSummary";
import { planHighlightRect, type PlanHighlight } from "./planTraceHighlight";
import "./liveWireframe.css";
import { GLOSSARY } from "./glossary";
import { projectNameLabel } from "./projectIdentity";

const SourceModelViewer = lazy(() =>
  import("./SourceModelViewer").then((mod) => ({ default: mod.SourceModelViewer })),
);

const FramingDefaultsSync = lazy(() =>
  import("./framingDefaultsStore").then((mod) => ({
    default: function FramingDefaultsSyncInner({ onChange }: { onChange: (value: FramingDefaults) => void }) {
      const value = mod.useFramingDefaults();
      useEffect(() => {
        onChange(value);
      }, [value, onChange]);
      return null;
    },
  })),
);

type ViewMode = "model" | "outlines";

/**
 * Live tracing may only consume the byte object owned by the project that
 * mounted the viewer. A matching document ID and SHA-256 are insufficient:
 * copied projects deliberately reuse both identities.
 */
export function liveWireframeSourceIsCurrent(
  state: ActivePlanScopeState,
  source: PlanBinary,
  jobId: string,
): boolean {
  return state.job.id === jobId && activePlanForCurrentProject(state) === source;
}

export function LiveWireframeViewer({
  source,
  jobId,
  jobName,
  page,
  pageCount,
}: {
  source: PlanBinary;
  jobId: string;
  jobName: string;
  page: number;
  pageCount: number;
}) {
  const sourceIsCurrent = useStudio((state) => liveWireframeSourceIsCurrent(state, source, jobId));
  // A string, so the trace runs again exactly when a scale is locked, changed or unlocked in Takeoff.
  const lockedScaleKey = useStudio((state) => JSON.stringify(lockedTraceScales(state.job.calibrations)));
  const [trace, setTrace] = useState<LivePlanTrace | null>(null);
  // The pages the person said are floors, ground first (undefined: one sheet). The sheets the engine found to read as plans are kept from the discovery run, because a stacked
  // result does not repeat them.
  const [floors, setFloors] = useState<number[] | undefined>(undefined);
  const [planSheets, setPlanSheets] = useState<PlanSheet[]>([]);
  const floorsKey = floors ? floors.join(",") : "";
  // Why the last stacking was refused (a sheet with no scale, too few walls, floors drawn tilted): said beside the one-sheet model it fell back to.
  const [stackError, setStackError] = useState<string | null>(null);
  const [traceError, setTraceError] = useState<string | null>(null);
  // A sheet that draws its walls as single lines carries no thickness. The tracer asks, the person answers once per drawing, and the answer is
  // sent with every later trace of that drawing; it is never defaulted and the drawn line weight is only offered as something to check.
  const [thicknessAsk, setThicknessAsk] = useState<PlanTraceNeedsWallThicknessError | null>(null);
  const [typedThickness, setTypedThickness] = useState<{ sha256: string; mm: number } | null>(null);
  const wallThicknessMm = typedThickness && typedThickness.sha256 === source.sha256 ? typedThickness.mm : undefined;
  // The thickness the model on screen was built with: the note must describe that model, not a figure typed a moment ago for the next trace.
  const [tracedWithThickness, setTracedWithThickness] = useState<number | undefined>(undefined);
  const [drawing, setDrawing] = useState<LiveWireframe | null>(null);
  const [outlineError, setOutlineError] = useState<string | null>(null);
  const [running, setRunning] = useState(true);
  // The sheet the running trace asked for (null: checking every calibrated sheet for the plan), so the view says which it is doing.
  const [requestedPage, setRequestedPage] = useState<number | null>(null);
  const [phase, setPhase] = useState<"tracing" | "outlines">("tracing");
  const [attempt, setAttempt] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [compare, setCompare] = useState(false);
  const [planHighlight, setPlanHighlight] = useState<PlanHighlight | null>(null);
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>("model");
  const [framingDefaults, setFramingDefaults] = useState<FramingDefaults | null>(null);
  const [framingOutcome, setFramingOutcome] = useState<FramingOutcome | null>(null);
  const [framedPresentationModel, setFramedPresentationModel] = useState<PresentationModel | null>(null);
  const [framingRunning, setFramingRunning] = useState(false);
  useReportBusy("plan-trace", running);
  useReportBusy("plan-framing", framingRunning);
  const [framingError, setFramingError] = useState<string | null>(null);
  // Why retrying cannot help, when it cannot: the same sheet is refused every time.
  const [framingFinal, setFramingFinal] = useState<"too-large" | "nothing" | null>(null);
  const [showFraming, setShowFraming] = useState(true);
  const [framingAttempt, setFramingAttempt] = useState(0);
  const pendingFraming = useRef(new Map<string, Promise<FramingOutcome>>());
  const autoDiscoveryForSource = useRef<string | null>(null);
  const cachedTrace = useRef<LivePlanTrace | null>(null);
  // The thickness the cached trace was built with: a trace built with one wall thickness must not stand in for a trace with another.
  const cachedThickness = useRef<number | undefined>(undefined);
  const cachedFloors = useRef<string>("");
  const engineAvailable =
    import.meta.env.DEV ||
    detectHost() === "tauri" ||
    (typeof window !== "undefined" &&
      ["localhost", "127.0.0.1", "[::1]"].includes(window.location.hostname));

  useEffect(() => {
    if (!sourceIsCurrent) {
      setTrace(null);
      setDrawing(null);
      setTraceError("The active project does not own these source bytes. No trace was generated.");
      setOutlineError(null);
      setRunning(false);
      return;
    }
    if (!engineAvailable) {
      setTrace(null);
      setDrawing(null);
      setRunning(false);
      setTraceError(
        "Automatic plan tracing needs the local tracing engine. No example model was substituted.",
      );
      setViewMode("outlines");
      return;
    }
    const controller = new AbortController();
    // On the first sheet of a newly imported PDF, scan calibrated pages and identify the architectural plan. A sheet the person chose (any other page, or any
    // page once this drawing has been traced here) is traced as it is, and the view stays on it (planTraceDiscovery.ts).
    // A trace counts only once its request has been answered and not aborted. An effect that is cleaned up before it asks
    // (a dependency changing within the start-up delay) must not use the discovery up, or a multi-page PDF would then ask for sheet 1,
    // usually a cover sheet with no scale, instead of finding the plan.
    const requestPage = planTraceRequestPage(page, autoDiscoveryForSource.current === source.sha256, Boolean(floors));
    const markDiscovered = () => {
      if (!controller.signal.aborted) autoDiscoveryForSource.current = source.sha256;
    };
    const cached =
      attempt === 0 &&
      cachedTrace.current?.scene.source.sha256 === source.sha256 &&
      cachedTrace.current.selection.page === (floors ? floors[0] : page) &&
      cachedThickness.current === wallThicknessMm &&
      cachedFloors.current === floorsKey
        ? cachedTrace.current
        : null;
    setTrace(cached);
    setDrawing(null);
    setTraceError(null);
    setThicknessAsk(null);
    setOutlineError(null);
    setRequestedPage(requestPage);
    setRunning(true);
    setPhase("tracing");
    setZoom(1);
    const timer = setTimeout(() => {
      void (async () => {
        let currentTrace: LivePlanTrace;
        let PlanTraceNeedsWallThickness: typeof PlanTraceNeedsWallThicknessError | undefined;
        try {
          const { generatePlanTrace, PlanTraceNeedsWallThickness: NeedsThickness } = await import("./planTrace");
          PlanTraceNeedsWallThickness = NeedsThickness;
          currentTrace =
            cached ??
            (await generatePlanTrace(
              source,
              requestPage,
              controller.signal,
              fetch,
              lockedTraceScales(useStudio.getState().job.calibrations),
              wallThicknessMm,
              floors,
            ));
          markDiscovered();
          const current = useStudio.getState();
          if (controller.signal.aborted || !liveWireframeSourceIsCurrent(current, source, jobId))
            return;
          cachedTrace.current = currentTrace;
          cachedThickness.current = wallThicknessMm;
          cachedFloors.current = floorsKey;
          setStackError(null);
          if (currentTrace.selection.planSheets) setPlanSheets(currentTrace.selection.planSheets);
          setTrace(currentTrace);
          setTracedWithThickness(currentTrace.scene.summary.readMode === "stroke" ? wallThicknessMm : undefined);
          setTraceError(null);
          // Sync verified engine scale into Takeoff so Visualise and Takeoff agree on the sheet's calibration state.
          const engineCal = currentTrace.scene.summary.calibration;
          if (engineCal?.verified && engineCal.source === "xray-engine" && engineCal.mmPerPt > 0) {
            current.syncVerifiedEngineScale(
              currentTrace.selection.page - 1,
              engineCal.mmPerPt,
              engineCal.value ?? "verified scale",
              { documentId: source.documentId, sha256: source.sha256 },
            );
          }
          if (
            currentTrace.selection.mode === "automatic" &&
            currentTrace.selection.page !== current.sheet + 1
          )
            current.setSheet(currentTrace.selection.page - 1);
          setPhase("outlines");
          try {
            const { generateLiveWireframe } = await import("./liveWireframe");
            const outlines = await generateLiveWireframe(
              source,
              currentTrace.selection.page,
              controller.signal,
            );
            const after = useStudio.getState();
            if (!controller.signal.aborted && liveWireframeSourceIsCurrent(after, source, jobId))
              setDrawing(outlines);
          } catch (cause) {
            if (!controller.signal.aborted && liveWireframeSourceIsCurrent(useStudio.getState(), source, jobId))
              // #255: the screen shows plain words; a library or exception name never reaches it.
              setOutlineError(plainFailureText(cause instanceof Error ? cause.message : String(cause), SOURCE_LINES_UNAVAILABLE_TEXT));
          }
        } catch (cause) {
          if (!PlanTraceNeedsWallThickness) {
            PlanTraceNeedsWallThickness = (await import("./planTrace")).PlanTraceNeedsWallThickness;
          }
          if (floors && !controller.signal.aborted && liveWireframeSourceIsCurrent(useStudio.getState(), source, jobId)) {
            // A refused stacking leaves the one-sheet model as it was, with the reason beside it.
            setStackError(plainFailureText(cause instanceof Error ? cause.message : String(cause), PLAN_TRACE_UNAVAILABLE_TEXT));
            setFloors(undefined);
            return;
          }
          // Asking for a wall thickness is not an answer about the sheet: the next trace must still look for the plan sheet itself.
          if (!(cause instanceof PlanTraceNeedsWallThickness)) markDiscovered();
          if (!controller.signal.aborted && liveWireframeSourceIsCurrent(useStudio.getState(), source, jobId)) {
            if (cause instanceof PlanTraceNeedsWallThickness) setThicknessAsk(cause);
            setTraceError(plainFailureText(cause instanceof Error ? cause.message : String(cause), PLAN_TRACE_UNAVAILABLE_TEXT));
            setViewMode("outlines");
            setPhase("outlines");
            try {
              const { generateLiveWireframe } = await import("./liveWireframe");
              const outlines = await generateLiveWireframe(source, page, controller.signal);
              const after = useStudio.getState();
              if (!controller.signal.aborted && liveWireframeSourceIsCurrent(after, source, jobId))
                setDrawing(outlines);
            } catch (outlineCause) {
              if (!controller.signal.aborted && liveWireframeSourceIsCurrent(useStudio.getState(), source, jobId))
                setOutlineError(
                  plainFailureText(outlineCause instanceof Error ? outlineCause.message : String(outlineCause), SOURCE_LINES_UNAVAILABLE_TEXT),
                );
            }
          }
        } finally {
          if (!controller.signal.aborted && liveWireframeSourceIsCurrent(useStudio.getState(), source, jobId))
            setRunning(false);
        }
      })();
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [source, jobId, page, attempt, engineAvailable, sourceIsCurrent, lockedScaleKey, wallThicknessMm, floorsKey]);

  // Framing is a deterministic, presentation-only second pass over the active
  // trace. Rebuild it whenever that trace or its saved rules change so a stale
  // single-plate model can never survive regeneration or settings changes.
  useEffect(() => {
    if (!sourceIsCurrent || !trace || !framingDefaults) {
      setFramingOutcome(null);
      setFramedPresentationModel(null);
      setFramingError(null);
      setFramingFinal(null);
      setFramingRunning(false);
      setShowFraming(true);
      return;
    }
    let active = true;
    const defaultsKey = JSON.stringify(framingDefaults);
    setFramingOutcome(null);
    setFramedPresentationModel(null);
    setFramingError(null);
    setFramingFinal(null);
    setFramingRunning(true);
    setShowFraming(true);
    void (async () => {
      const [{ hasProjectFramingDefaults }, { frameTrace, FramingTooLarge, NothingFramed }, { sourceBuildingToPresentationModel }] =
        await Promise.all([
          import("./framingDefaults"),
          import("./traceFraming"),
          import("./planTrace"),
        ]);
      if (!active) return;
      const hasProjectOverride = hasProjectFramingDefaults(jobId);
      const key = `${trace.scene.source.sha256}:${trace.selection.page}:${defaultsKey}:${hasProjectOverride ? "override" : "schedule"}:${framingAttempt}`;
      let pending = pendingFraming.current.get(key);
      if (!pending) {
        pending = frameTrace(trace.scene, framingDefaults, undefined, { respectWallSchedule: !hasProjectOverride });
        pendingFraming.current.set(key, pending);
      }
      try {
        const outcome = await pending;
        if (!active) return;
        if (outcome.framed.scene.source.sha256 !== trace.scene.source.sha256) {
          throw new Error("The generated framing belongs to a different source drawing and was discarded.");
        }
        let presentation: PresentationModel | null = null;
        try {
          presentation = sourceBuildingToPresentationModel(outcome.framed.scene);
        } catch {
          presentation = null;
        }
        setFramingOutcome(outcome);
        setFramedPresentationModel(presentation);
      } catch (cause) {
        if (active) {
          setFramingFinal(cause instanceof FramingTooLarge ? "too-large" : cause instanceof NothingFramed ? "nothing" : null);
          setFramingError(cause instanceof Error ? cause.message : String(cause));
        }
      } finally {
        if (active) setFramingRunning(false);
        if (pendingFraming.current.get(key) === pending) pendingFraming.current.delete(key);
      }
    })();
    return () => { active = false; };
  }, [trace, framingDefaults, framingAttempt, sourceIsCurrent, jobId]);

  const displayedModel = useMemo(() => {
    if (trace && showFraming && framedPresentationModel) {
      return framedPresentationModel;
    }
    return trace?.model ?? null;
  }, [trace, showFraming, framedPresentationModel]);

  const drawingPage = drawing?.pages[0];
  const paths = useMemo(
    () => drawingPage?.paths.map((path) => ({ id: path.id, d: pathData(path) })) ?? [],
    [drawingPage],
  );
  const highlightRect = useMemo(
    () => (planHighlight && drawingPage && drawingPage.page === planHighlight.page ? planHighlightRect(planHighlight.region, drawingPage.widthPt, drawingPage.heightPt) : null),
    [planHighlight, drawingPage],
  );
  // The tags the sheet prints, each beside the opening it sized: listed under the model and written back onto the 2D outline (OpeningTagReadout.tsx).
  const tagRows = useMemo(() => (trace ? openingTagRows(trace.scene) : []), [trace]);
  useEffect(() => {
    if (viewMode !== "outlines" || !highlightRect) return;
    // Start from the top of the viewer so its button row is whole, then scroll only as far as the highlight needs (centring it left the row half cut).
    const viewer = document.querySelector("section.live-wireframe");
    if (viewer) viewer.scrollTop = 0;
    document.querySelector("[data-testid=\"plan-highlight\"]")?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [viewMode, highlightRect]);
  const omissions = drawingPage
    ? Object.entries(drawingPage.omissions)
        .filter(([, count]) => count > 0)
        .map(([name, count]) => `${name}: ${count}`)
        .join(" · ")
    : "";
  const tracedPage = trace?.selection.page;
  const roofDescription = trace?.scene.summary.roofFaces
    ? `${trace.scene.summary.roofForm ?? "estimated"} roof · ${trace.scene.summary.roofPitchRatio ? `${trace.scene.summary.roofPitchRatio} (${trace.scene.summary.roofPitchDeg?.toFixed(1)}°)` : `${trace.scene.summary.roofPitchDeg?.toFixed(1) ?? "?"}°`} ${trace.scene.summary.roofPitchEvidence === "dimensioned" ? "from drawing" : "estimated"}`
    : "roof not generated";
  const modelMessage = trace
    ? `Sheet ${trace.selection.page} · ${trace.scene.summary.wallRuns} wall runs · ${openingsText(trace.scene.summary)} · ${roofDescription} · ${trace.scene.summary.calibration?.value ?? "verified scale"} verified`
    : undefined;

  if (!sourceIsCurrent) return (
    <section
      className="live-wireframe"
      aria-label="Current project automatic plan model"
      data-live-status="blocked"
      data-testid="live-wireframe-source-not-owned"
    >
      <div role="status" className="live-wireframe-status">
        Project source is changing. The outgoing drawing is not shown or traced.
      </div>
    </section>
  );

  // Once the 3D model is on screen the plan summary and the framing notes go under it, so the model is what the first screen shows.
  const modelShown = viewMode === "model" && Boolean(trace);
  const statusLine = (
    <div role="status" className="live-wireframe-status">
      {running
        ? phase === "tracing"
          ? planTraceProgressText(requestedPage, Boolean(floors)).status
          : "Building the 2D source outline for the selected plan sheet…"
        : trace
          ? `Plan sheet ${trace.selection.page} · ${trace.scene.summary.wallRuns} wall runs · ${openingsText(trace.scene.summary)} · ${trace.scene.summary.objects} source-linked objects · ${trace.scene.summary.calibration?.value ?? "verified scale"} verified calibration${trace.selection.mode === "automatic" ? ` · automatically selected from ${trace.selection.checkedPages} calibrated sheets` : ""}${sheetsNotReadText(trace.selection) ? ` · ${sheetsNotReadText(trace.selection)}` : ""}`
          : noModelStatusLine(traceError, !(drawingPage && drawingPage.pathCount === 0) && outlineError === null)}
    </div>
  );
  const wallSchedule = trace?.scene.summary.wallSchedule ?? null;
  const tracedWallMm = trace?.scene.summary.thicknessMm?.median ?? null;
  const plateMm = framingOutcome ? Math.round(Math.max(...framingOutcome.merged.walls.map((wall) => wall.frameDepthM)) * 1000) : null;
  const framingIsSinglePlate = Boolean(
    framingOutcome && framingOutcome.merged.recipes.length > 0 && framingOutcome.merged.recipes.every((entry) => entry.plateStyle === "single"),
  );
  const framingStudSize = framingOutcome?.merged.recipes[0]?.studSize ?? "90x45";
  const framingCentreMm = framingOutcome?.merged.recipes[0] ? Math.round(framingOutcome.merged.recipes[0].studCentreM * 1000) : 600;
  const scheduleVsPlateNote =
    !framingIsSinglePlate && wallSchedule && plateMm && wallSchedule.thicknessMm < plateMm
      ? ` Drawing wall schedule specifies ${wallSchedule.text} (${wallSchedule.thicknessMm} mm walls${wallSchedule.page ? `, sheet ${wallSchedule.page}` : ""}); the ${plateMm} mm staggered-stud plate shown here comes from your project override in Settings > Framing.`
      : !framingIsSinglePlate && tracedWallMm && plateMm && tracedWallMm < plateMm - 15
        ? ` Traced plan walls measure ${Math.round(tracedWallMm)} mm thick; the ${plateMm} mm plate shown here comes from your staggered-stud framing rule in Settings > Framing, not the drawing.`
        : "";
  const textUsedParts: string[] = [];
  if (trace?.scene.summary.openingTags?.found) {
    textUsedParts.push(`${trace.scene.summary.openingTags.found} opening tag${trace.scene.summary.openingTags.found === 1 ? "" : "s"} (${trace.scene.summary.openingTags.matched} matched)`);
  }
  if (trace?.scene.summary.dimensionCheck?.checked) {
    textUsedParts.push(`${trace.scene.summary.dimensionCheck.checked} dimension strings`);
  }
  if (wallSchedule) {
    textUsedParts.push(`wall schedule (${wallSchedule.text})`);
  }
  const framingInfo = (
    <>
      {framingOutcome && showFraming && (
        <p role="note" className="live-wireframe-notice" data-testid="live-trace-framing-summary">
          {framingIsSinglePlate
            ? `${framingOutcome.counts.parts.toLocaleString()} individually tagged timber parts · single-row ${framingStudSize} studs at ${framingCentreMm} mm centres on a ${plateMm} mm single plate matching the drawing wall schedule (${wallSchedule?.text ?? framingStudSize}${wallSchedule?.page ? `, sheet ${wallSchedule.page}` : ""}) · double top plate · staggered noggings. Edit Settings > Framing to override for this project. Inferred presentation geometry; not an engineered design or takeoff.`
            : `${framingOutcome.counts.parts.toLocaleString()} individually tagged timber parts · two stud faces staggered by half a centre across an inferred ${plateMm} mm plate · a separate ribbon plate above the top plate · noggings alternating above and below the row centreline, applied from saved framing defaults.${scheduleVsPlateNote} Inferred presentation geometry; not an engineered design or takeoff.`}
        </p>
      )}
      {framingOutcome && showFraming && <FramingOpeningsSummary notes={framingOutcome.notes} />}
      {framingOutcome && showFraming && framingOutcome.notes.length > 0 && (
        <details className="live-wireframe-notice" data-testid="live-trace-framing-notes">
          <summary>
            Framing notes ({framingOutcome.notes.length}): some walls were framed differently from the drawing or not at all
          </summary>
          <ul>
            {framingOutcome.notes.map((note, index) => (
              <li key={index}>{note.text}</li>
            ))}
          </ul>
        </details>
      )}
    </>
  );

  const framingProgress = framingRunning && trace ? (
        <p role="status" className="live-wireframe-notice" data-testid="live-trace-framing-progress">
          Applying saved framing rules to this drawing’s traced walls…
        </p>
  ) : null;
  // #162 & #163: Scope disclosure and opening-schedule reconciliation sit beside the 3D view on desktop (and in traceNotes when no 3D model is shown).
  const scopeDisclosureNote = trace ? untracedScopeNote(trace.scene) : null;
  const openingMismatchNote = trace ? openingScheduleReconciliationNote(trace.scene.summary) : null;
  const openingMatchNote = trace ? openingScheduleMatchNote(trace.scene.summary) : null;
  const sideDisclosure = trace ? (
    <>
      {scopeDisclosureNote && (
        <div
          role="note"
          data-testid="live-trace-untraced-scope"
          style={{
            borderLeft: "3px solid #b45309",
            background: "#fffbeb",
            color: "#78350f",
            padding: "8px 10px",
            borderRadius: "6px",
            lineHeight: 1.45,
            fontWeight: 500,
          }}
        >
          <strong style={{ display: "block", fontSize: "12px", letterSpacing: "0.06em", textTransform: "uppercase", marginBottom: "3px" }}>
            2D Floor Plan Scope
          </strong>
          {scopeDisclosureNote}
        </div>
      )}
      {openingMismatchNote && (
        <div
          role="alert"
          data-testid="live-trace-opening-reconciliation"
          style={{
            borderLeft: "3px solid #c54834",
            background: "#fff2ef",
            color: "#7f1d1d",
            padding: "8px 10px",
            borderRadius: "6px",
            lineHeight: 1.45,
            fontWeight: 600,
          }}
        >
          <strong style={{ display: "block", fontSize: "12px", letterSpacing: "0.06em", textTransform: "uppercase", marginBottom: "3px" }}>
            Opening Schedule Check
          </strong>
          {openingMismatchNote}
        </div>
      )}
      {!openingMismatchNote && openingMatchNote && (
        <div
          role="status"
          data-testid="live-trace-opening-reconciliation"
          style={{
            borderLeft: "3px solid #2e6b52",
            background: "#eff8f3",
            color: "#1b4332",
            padding: "8px 10px",
            borderRadius: "6px",
            lineHeight: 1.45,
            fontWeight: 500,
          }}
        >
          <strong style={{ display: "block", fontSize: "12px", letterSpacing: "0.06em", textTransform: "uppercase", marginBottom: "3px" }}>
            Opening Schedule Check
          </strong>
          {openingMatchNote}
        </div>
      )}
    </>
  ) : null;
  // What the reading has to say about the model (openings, the sheet's own dimensions, sheets not read, the floors offer, the read notes, the wall thickness) sits under the model once it is
  // on screen, like the plan summary above: the model is what the first screen shows, and every note is still one scroll away. While no model is shown they stay above, as before.
  const traceNotes = (
    <>
      {!modelShown && sideDisclosure}
      {trace && openingsNote(trace.scene.summary) && (
        <p role="note" className="live-wireframe-notice" data-testid="live-trace-openings">{openingsNote(trace.scene.summary)}</p>
      )}
      {trace && (
        <OpeningTagReadout
          rows={tagRows}
          onShowOnPlan={(row) => {
            const target = openingTagHighlight(row);
            if (target) { setPlanHighlight(target); setViewMode("outlines"); }
          }}
        />
      )}
      {trace && dimensionCheckNote(trace.scene.summary) && (
        <p role="note" className="live-wireframe-notice" data-testid="live-trace-dimension-check">{dimensionCheckNote(trace.scene.summary)}</p>
      )}
      {trace && sheetsNotReadText(trace.selection) && (
        <p role="note" className="live-wireframe-notice" data-testid="live-trace-sheets-not-read">
          This model is of one sheet: {sheetsNotReadText(trace.selection)}. {sheetsNotReadAdvice(trace.selection)}
        </p>
      )}
      {trace && stackError && (
        <p role="note" className="live-wireframe-notice" data-testid="live-trace-stack-refused">The floors were not stacked: {stackError}</p>
      )}
      {trace && (floors || sheetsToStack(planSheets, trace.selection.page, floors).length > 0) && (
        <div className="live-wireframe-notice" data-testid="live-trace-floors">
          {floors ? (
            <p>
              {stackedText(floors)} The floors are placed 3 m apart and assumed to share one origin and scale; one roof is on the top floor. Framing puts each floor's walls on that floor.{" "}
              <button type="button" className="pill" data-testid="live-trace-unstack" onClick={() => setFloors(undefined)}>Back to one sheet</button>
            </p>
          ) : (
            <p>If another sheet of this drawing is another floor, stack it above this one:</p>
          )}
          {sheetsToStack(planSheets, trace.selection.page, floors).map((sheet) => (
            <p key={sheet.page}>
              {offerText(sheet)}{" "}
              <button
                type="button"
                className="pill"
                data-testid={`live-trace-stack-${sheet.page}`}
                onClick={() => {
                  setStackError(null);
                  setFloors([...(floors ?? [trace.selection.page]), sheet.page]);
                }}
              >
                Stack page {sheet.page} as the {nextFloorName(floors)}
              </button>
            </p>
          ))}
        </div>
      )}
      {trace && planTraceReadNotes(trace.scene.summary).length > 0 && (
        <div data-testid="live-trace-read-notes">
          {planTraceReadNotes(trace.scene.summary).map((note) => <p key={note} role="note" className="live-wireframe-notice">{note}</p>)}
        </div>
      )}
      {trace?.scene.summary.readMode === "stroke" && tracedWithThickness !== undefined && (
        <>
          <p role="note" className="live-wireframe-notice" data-testid="live-trace-stroked-note">{strokedWallsNote(tracedWithThickness)}</p>
          <WallThicknessForm mode="change" suggestedMm={null} initialMm={tracedWithThickness}
            onSubmit={(mm) => { setViewMode("model"); setTypedThickness({ sha256: source.sha256, mm }); }} />
        </>
      )}
      {outlineError && (
        <p role="status" className="live-wireframe-notice">
          {trace ? "The interactive model is ready; the optional 2D outline could not be generated:" : "The 2D source lines could not be generated either:"}{" "}
          {outlineError}
        </p>
      )}
    </>
  );

  return (
    <section
      className="live-wireframe"
      aria-label="Current project automatic plan model"
      data-live-status={
        running ? "running" : traceError ? "error" : (trace?.scene.summary.status ?? "idle")
      }
      data-job-id={jobId}
      data-source-sha256={source.sha256}
      data-document-id={source.documentId}
      data-page={tracedPage ?? page}
    >
      <Suspense fallback={null}>
        <FramingDefaultsSync onChange={setFramingDefaults} />
      </Suspense>
      <AdjustableTopRow id="live-wireframe" label="Automatic plan model controls" minHeight={88}>
        <div className="live-wireframe-heading">
          <div>
            <strong>{projectNameLabel(jobName).text}</strong>
            <div>
              {source.name} ·{" "}
              {tracedPage
                ? `Plan sheet ${tracedPage} of ${pageCount}`
                : `Sheet ${page} of ${pageCount}`}
            </div>
          </div>
          <div className="live-wireframe-controls">
            <label>
              Source page{" "}
              <select
                aria-label="Plan source page"
                value={page}
                onChange={(event) => {
                  setFloors(undefined);
                  useStudio.getState().setSheet(Number(event.target.value) - 1);
                }}
              >
                {Array.from({ length: Math.min(pageCount, 2000) }, (_, i) => (
                  <option key={i} value={i + 1}>
                    {i + 1}
                  </option>
                ))}
              </select>
            </label>
            {trace && (
              <button
                type="button"
                className="pill"
                data-testid="live-trace-framing"
                aria-pressed={Boolean(framingOutcome && showFraming)}
                disabled={framingRunning || framingFinal !== null}
                onClick={() => {
                  if (framingError || !framingOutcome) {
                    setFramingAttempt((value) => value + 1);
                    return;
                  }
                  setShowFraming((value) => !value);
                }}
              >
                {framingRunning
                  ? "Framing walls…"
                  : framingFinal
                    ? framingFinal === "too-large"
                      ? "Sheet too large to frame"
                      : "No wall could be framed"
                    : framingError
                    ? "Retry wall framing"
                    : framingOutcome
                      ? `${showFraming ? "Framing" : "Show framing"} · ${framingOutcome.counts.parts} parts`
                      : "Build wall framing"}
              </button>
            )}
            <button
              type="button"
              className="pill"
              aria-pressed={viewMode === "model"}
              onClick={() => setViewMode("model")}
            >
              Interactive 3D
            </button>
            <button
              type="button"
              className="pill"
              aria-pressed={viewMode === "outlines"}
              onClick={() => setViewMode("outlines")}
            >
              2D source lines
            </button>
            <button
              type="button"
              className="pill"
              disabled={running || !engineAvailable}
              title={GLOSSARY.regenerate}
              onClick={() => setAttempt((value) => value + 1)}
            >
              Regenerate from current PDF
            </button>
            {viewMode === "outlines" && (
              <>
                <button
                  type="button"
                  className="pill"
                  disabled={!drawingPage}
                  onClick={() => setZoom((value) => Math.min(8, value * 1.4))}
                >
                  Zoom +
                </button>
                <button
                  type="button"
                  className="pill"
                  disabled={!drawingPage}
                  onClick={() => setZoom((value) => Math.max(1, value / 1.4))}
                >
                  Zoom −
                </button>
                <button type="button" className="pill" onClick={() => setZoom(1)}>
                  Fit
                </button>
                <button
                  type="button"
                  className="pill"
                  aria-pressed={compare}
                  onClick={() => setCompare((value) => !value)}
                >
                  Compare original
                </button>
              </>
            )}
          </div>
        </div>
      </AdjustableTopRow>
      {!trace && !traceError && <p className="live-wireframe-notice">
        <strong>Automatic, source-linked 3D from the drawing’s own vector plan marks.</strong>{" "}
        The tracing engine scans calibrated sheets, traces wall bands and openings, then builds the roof as an
        additional 3D part. When the PDF has no readable roof pitch, the model uses an explicitly
        labelled 5:12 (22.6°) hip-roof estimate. Estimated geometry is presentation-only and never changes
        takeoff quantities.
      </p>}
      {!modelShown && statusLine}
      {!modelShown && framingProgress}
      {!modelShown && framingInfo}
      {traceError && !thicknessAsk && (
        <p role="alert" className="live-wireframe-notice">
          {traceError} The original drawing and quantity takeoff are unchanged.
        </p>
      )}
      {thicknessAsk && (
        <WallThicknessForm mode="ask" suggestedMm={thicknessAsk.suggestedThicknessMm} initialMm={null}
          onSubmit={(mm) => { setViewMode("model"); setTypedThickness({ sha256: source.sha256, mm }); }} />
      )}
      {!modelShown && traceNotes}

      {viewMode === "model" && trace && (
        <div className="live-wireframe-model">
          <Suspense fallback={<div className="live-wireframe-status" role="status">Loading 3D viewer…</div>}>
            <SourceModelViewer
              mode={framingOutcome && showFraming ? "framing" : "plan-trace"}
              model={displayedModel}
              planName={source.name}
              modelRevision={`${trace.selection.page}:${framingOutcome?.framed.parts ?? 0}:${showFraming ? "framed" : "trace"}`}
              message={modelMessage}
              onShowOnPlan={(target) => { setPlanHighlight(target); setViewMode("outlines"); }}
              initialSelectedId={pickedId}
              onSelectedChange={setPickedId}
              measurementCalibration={trace.scene.summary.calibration
                ? { ...trace.scene.summary.calibration, dimensionCheck: trace.scene.summary.dimensionCheck }
                : null}
              recordBinding={{ projectId: jobId, documentId: source.documentId, sourceSha256: source.sha256 }}
              sideDisclosure={sideDisclosure}
            />
          </Suspense>
          {statusLine}
          {framingInfo}
          {framingProgress}
          {traceNotes}
          {framingError && trace && (
            <p role="status" className="live-wireframe-notice" data-testid="live-trace-framing-error">
              Wall framing was not drawn: {framingError.replace(/[.\s]+$/, "")}. The 3D plan model above is not affected.
              {framingFinal === null && (
                <button type="button" className="pill" onClick={() => setFramingAttempt((value) => value + 1)}>
                  Retry
                </button>
              )}
            </p>
          )}
          <details className="live-wireframe-notice">
            <summary>How this model was generated</summary>
            <p>
              <strong>Automatic, source-linked 3D from the drawing’s own vector plan marks.</strong> The tracing engine scans calibrated sheets, traces wall bands and openings, then builds the roof as an additional 3D part. When the PDF has no readable roof pitch, the model uses an explicitly labelled 5:12 (22.6°) hip-roof estimate. Estimated geometry is presentation-only and never changes takeoff quantities.
            </p>
            <p>
              {trace.scene.summary.method}. Source PDF: <code>{source.sha256}</code>. Sheet{" "}
              {trace.selection.page} uses{" "}
              {trace.scene.summary.calibration?.value ?? "verified scale"};{" "}
              {trace.scene.summary.calibration?.source === "takeoff-locked"
                ? "that scale was locked by you in Takeoff, not detected or verified by the X-Ray engine."
                : "calibration is verified by the deterministic X-Ray engine."}
            </p>
            <p>{trace.scene.assumptions.join(" ")}</p>
          </details>
        </div>
      )}
      {viewMode === "model" && !trace && (
        <div className="live-wireframe-empty" role="status">
          <p className="kicker">Interactive model</p>
          <h2>{running ? "Tracing your drawing" : "No source-linked model to show"}</h2>
          <p>
            {running
              ? planTraceProgressText(requestedPage, Boolean(floors)).detail
              : traceError
                ? `The reason is in the message above.${drawingPage && drawingPage.pathCount === 0 ? "" : " Switch to 2D source lines to inspect what the engine could read."}`
                : "The drawing produced no traceable plan geometry. Switch to 2D source lines to inspect what the engine could read."}
          </p>
          {/* A clock, a moving bar and, when it runs long, a note: a still page cannot be told from a stuck one. 120 s is the time the server allows one trace (planTrace.server.ts). */}
          {running && <WaitingStatus limitSeconds={120} />}
        </div>
      )}
      {viewMode === "outlines" && (
        <>
          <div role="status" className="live-wireframe-status">
            {drawing
                ? `${drawing.pages[0].pathCount.toLocaleString()} paths · ${drawing.pages[0].counts.segments.toLocaleString()} source segments · ${drawing.pages[0].widthPt.toFixed(2)} × ${drawing.pages[0].heightPt.toFixed(2)} page points`
              : running
                ? "Waiting for the 2D source outline…"
                : "No 2D source outline available."}
          </div>
          {planHighlight && (
            <p role="status" className="live-wireframe-notice" data-testid="plan-highlight-note">
              Showing {planHighlight.label} on the plan (sheet {planHighlight.page}).{" "}
              {drawingPage && drawingPage.page !== planHighlight.page ? "This outline is a different sheet, so nothing is marked. " : ""}
              <button type="button" className="pill" onClick={() => setViewMode("model")}>Back to the 3D model</button>{" "}
              <button type="button" className="pill" onClick={() => setPlanHighlight(null)}>Clear</button>
            </p>
          )}
          {traceError && !drawing && (
            <p role="alert" className="live-wireframe-notice">
              {traceError}
            </p>
          )}
          {drawingPage?.status === "unsupported" && (
            <p className="live-wireframe-notice">
              No supported vector paths were found on this page. Scanned images need tracing; no
              substitute building has been generated.
            </p>
          )}
          {drawingPage?.thinned && (
            <p role="note" className="live-wireframe-notice" data-testid="live-outline-thinned">{thinnedOutlineNote(drawingPage.thinned)}</p>
          )}
          {drawingPage && (
            <p className="live-wireframe-notice">
              Omitted from 2D linework: {omissions || "none reported"}.
              {textUsedParts.length > 0
                ? ` Text extracted for the 3D tracer: ${textUsedParts.join(" · ")}. `
                : " "}
              Outlines preserve vector paths and curves; raster images and non-rectangular clips remain omitted.
            </p>
          )}
          <div className="live-wireframe-panes" data-compare={compare}>
            <div className="live-wireframe-canvas">
              {drawingPage && paths.length > 0 && (
                <svg
                  role="img"
                  aria-label={`Live extracted wireframe, ${source.name}, page ${drawingPage.page}`}
                  viewBox={`0 0 ${drawingPage.widthPt} ${drawingPage.heightPt}`}
                  style={{ width: `${zoom * 100}%`, height: `${zoom * 100}%` }}
                  data-path-count={paths.length}
                >
                  <title>{`Live extracted wireframe, ${source.name}, page ${drawingPage.page}`}</title>
                  <g
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={0.55}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    {paths.map((path) => (
                      <path key={path.id} d={path.d} />
                    ))}
                  </g>
                  {highlightRect && (
                    <rect
                      data-testid="plan-highlight"
                      x={highlightRect.x}
                      y={highlightRect.y}
                      width={highlightRect.width}
                      height={highlightRect.height}
                      fill="rgba(11, 95, 134, 0.18)"
                      stroke="#0b5f86"
                      strokeWidth={2}
                      vectorEffect="non-scaling-stroke"
                    />
                  )}
                  {trace && <OpeningTagPlanLabels rows={tagRows} page={drawingPage.page} pageWidthPt={drawingPage.widthPt} />}
                </svg>
              )}
            </div>
            {compare && (
              <div className="live-wireframe-original">
                <DocumentPreview binary={source} pageIndex={(drawingPage?.page ?? page) - 1} />
              </div>
            )}
          </div>
        </>
      )}
      <details className="live-wireframe-notice">
        <summary>Source identity and limits</summary>
        <code>{source.sha256}</code>
        <p>
          Job {jobId} · document {source.documentId}. The deterministic plan tracer requires a
          verified scale and vector wall marks. Curved walls, room names, complex roof intersections,
          framing and some symbols are not reconstructed. The generated roof uses the traced wall
          envelope with a pitch/form read from source notes or explicitly marked as an estimate.
          Inferred geometry remains presentation-only and does not modify takeoff quantities.
        </p>
      </details>
    </section>
  );
}
