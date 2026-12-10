import { useRef, useState, useMemo, useEffect, type Dispatch, type SetStateAction } from "react";
import { useStudio } from "../store";
import { type View } from "./drawing";
import { authoredSheets, changeAuthoredSheets, editActiveSheet, resizeSheetPaper, reviewAuthoredSheetArchive, type AuthoredSheetAction, type AuthoredSheetArchiveReview } from "./authoredSheetSet";
import { DrawingPrimitives } from "./DrawingPrimitives";
import { RevisionOverlay } from "./RevisionOverlay.tsx";
import {
  DIMENSION_BASIS_NOTE,
  paperSize,
  sheetViewports,
  viewportBox,
  exportDrawingPdf,
  exportIssueSetPdf,
  saveDownload,
} from "./sheets";
import { reviewIssueSet, issueFileName, type IssueSetReview } from "./issueSet";
import { recordDrawingIssue, issueHistory, type IssueRecord } from "./issueHistory";
import { uuid, validateProject, type ArchitectProject } from "./model";
import { titleBlockFields, titleBlockField } from "./titleBlock";
import { NumberField, TextField } from "./ArchitectInspector";
import { compareDrawingRevisions, type RevisionDeltaReport } from "./revisionDelta";
import { issuedDrawing } from "./issuedDrawing";
import { exportIssuedDrawingPdf, ISSUE_SUPERSEDED_WATERMARK_OPACITY } from "./issuedDrawingPdf";
import { logExport } from "../exportLogBrowser";
import { SheetReferences } from "./SheetReferences";
import { PlotStylesPanel } from "./PlotStylesPanel";
import { SheetCalloutPlacer } from "./SheetCalloutPlacer";
import { activeSheetCallouts, savedCalloutData, useSheetCallouts } from "./useSheetCallouts";
import { migrateLegacyReferences } from "./sheetReferenceRules";
import { issuedCallouts } from "./issuedCallouts";
import { targetViewports, viewportLabel } from "./sheetDetailTargets";
import { SheetViewPicker, type ViewPick } from "./SheetViewPicker";
import { referenceToView } from "./sheetViewReference";
import { clampCalloutPlacements, placeCallout, placementRefusal } from "./sheetCalloutPlacements";
import { calloutGlyph } from "./sheetCallouts";
import { activatesCallout, calloutAriaLabel } from "./sheetCalloutAccess";
import "./sheetCallouts.css";
import { referenceStatus } from "./sheetReferenceRules";
import { lossSummary, pdfReport } from "./conversionReport";
import { issueSetPdfReport, issuedDrawingPdfReport } from "./issuedConversionReport";
import { ConversionReportDetails } from "./ConversionReportDetails";
import { assertArchitectExternalReferencesReady } from "./externalReferences.ts";
import { renderSheetPng, sheetImagePixelSize } from "./sheetImageExport.ts";

type ArchitectSheetsScope = { projectId: string; revision: number; generation: number };
type ProjectScoped<T> = { projectId: string; value: T };

/** Capture the exact design revision that began a sheets export. */
export function createArchitectSheetsScope(
  project: Pick<ArchitectProject, "id" | "revision">,
  generation: number,
): ArchitectSheetsScope {
  return { projectId: project.id, revision: project.revision, generation };
}

/** A Project A local value must not be visible during Project B's first render. */
export function architectSheetsScopedStateForProject<T extends { projectId: string }>(
  value: T | null,
  projectId: string,
): T | null {
  return value?.projectId === projectId ? value : null;
}

/** Delayed sheet work remains valid only for the active project, revision, and operation. */
export function architectSheetsScopeIsCurrent(
  scope: ArchitectSheetsScope,
  currentProject: Pick<ArchitectProject, "id" | "revision">,
  activeProjectId: string,
  generation: number,
  mounted: boolean,
): boolean {
  return (
    mounted &&
    scope.projectId === activeProjectId &&
    scope.projectId === currentProject.id &&
    scope.revision === currentProject.revision &&
    scope.generation === generation
  );
}

/**
 * Deliver a completed sheet export at guarded boundaries. A PDF, issue record,
 * success notice, or error can only cross the boundary while its source project
 * and revision are still current.
 */
export async function exportArchitectSheetsInScope<T>(
  scope: ArchitectSheetsScope,
  isCurrent: (scope: ArchitectSheetsScope) => boolean,
  createExport: () => Promise<T>,
  downloadExport: (value: T) => void,
  recordIssue: (() => void) | undefined,
  writeSuccess: (() => void) | undefined,
  writeError: (error: unknown) => void,
): Promise<boolean> {
  try {
    const value = await createExport();
    if (!isCurrent(scope)) return false;
    downloadExport(value);
    if (!isCurrent(scope)) return false;
    recordIssue?.();
    if (!isCurrent(scope)) return false;
    writeSuccess?.();
    return true;
  } catch (error) {
    if (isCurrent(scope)) writeError(error);
    return false;
  }
}

/**
 * Keep small UI values in the component while making their owner explicit.
 * Returning the initial value synchronously prevents a Project A render from
 * appearing during the Project B prop hand-off before effects can reset state.
 */
function useProjectScopedState<T>(
  projectId: string,
  initial: () => T,
): readonly [T, Dispatch<SetStateAction<T>>] {
  const initialRef = useRef(initial);
  const currentProjectId = useRef(projectId);
  initialRef.current = initial;
  currentProjectId.current = projectId;
  const [stored, setStored] = useState<ProjectScoped<T>>(() => ({ projectId, value: initial() }));
  const active = architectSheetsScopedStateForProject(stored, projectId);
  const value = active?.value ?? initialRef.current();

  useEffect(() => {
    setStored(current => current.projectId === projectId ? current : { projectId, value: initialRef.current() });
  }, [projectId]);

  const setValue: Dispatch<SetStateAction<T>> = (next) => {
    setStored(current => {
      // An async callback captured for Project A may settle after B has rendered.
      // It must not overwrite B's stored local state, even though React accepts
      // state setters from the old render closure.
      if (currentProjectId.current !== projectId) return current;
      const previous = current.projectId === projectId ? current.value : initialRef.current();
      const nextValue = typeof next === "function"
        ? (next as (previous: T) => T)(previous)
        : next;
      return { projectId, value: nextValue };
    });
  };

  return [value, setValue] as const;
}

export function ArchitectSheets({
  project: p,
  onChange,
  onError,
  disabled = false,
}: {
  project: ArchitectProject;
  onChange: (p: ArchitectProject) => boolean;
  onError: (e: string) => void;
  disabled?: boolean;
}) {
  const [selected, setSelected] = useProjectScopedState<string | null>(p.id, () => null),
    [busy, setBusy] = useProjectScopedState(p.id, () => false),
    [newView, setNewView] = useProjectScopedState<View>(p.id, () => "plan"),
    [newLevel, setNewLevel] = useProjectScopedState(p.id, () => p.levels[0]?.id ?? ""),
    [review, setReview] = useProjectScopedState<AuthoredSheetArchiveReview | null>(p.id, () => null),
    // D-13: which sheets are in the issue, its purpose, and the reviewed set.
    [issueSelection, setIssueSelection] = useProjectScopedState<string[]>(p.id, () => []),
    [issuePurpose, setIssuePurpose] = useProjectScopedState(p.id, () => "For construction"),
    [issueReview, setIssueReview] = useProjectScopedState<IssueSetReview | null>(p.id, () => null),
    // Q-10: declared checker and limitations for the issue being prepared.
    [signChecker, setSignChecker] = useProjectScopedState(p.id, () => ""),
    [signLimits, setSignLimits] = useProjectScopedState(p.id, () => ""),
    // D-09: issue history and supersession inspection
    [selectedHistoricalIssueId, setSelectedHistoricalIssueId] = useProjectScopedState<string | null>(p.id, () => null),
    [inspectingIssueId, setInspectingIssueId] = useProjectScopedState<string | null>(p.id, () => null),
    [historicalSheetId, setHistoricalSheetId] = useProjectScopedState<string | null>(p.id, () => null),
    [notice, setNotice] = useProjectScopedState(p.id, () => ""),
    [failure, setFailure] = useProjectScopedState(p.id, () => ""),
    // D-12: the reference whose callout is waiting for a click on the paper.
    [placing, setPlacing] = useProjectScopedState<string | null>(p.id, () => null),
    // D-12 (3): a reference being made by clicking a view on the paper, and the reference just made (for the panel's message).
    [picking, setPicking] = useProjectScopedState<ViewPick | null>(p.id, () => null),
    [viewMadeId, setViewMadeId] = useProjectScopedState<string | null>(p.id, () => null),
    drag = useRef<{ id: string; x: number; y: number; oldX: number; oldY: number } | null>(null),
    svg = useRef<SVGSVGElement>(null),
    latest = useRef(p),
    mounted = useRef(true),
    operationGeneration = useRef(0),
    set = authoredSheets(p),
    active = set.sheets.find(sheet => sheet.id === set.activeId)!,
    live = set.sheets.filter(sheet => !sheet.archived),
    archived = set.sheets.filter(sheet => sheet.archived),
    issues = issueHistory(p),
    // D-15: visual and vector revision delta
    [deltaBaselineId, setDeltaBaselineId] = useProjectScopedState<string>(p.id, () => ""),
    [deltaTargetId, setDeltaTargetId] = useProjectScopedState<string>(p.id, () => "active"),
    [deltaCategoryFilter, setDeltaCategoryFilter] = useProjectScopedState<"all" | "summary" | "walls" | "slabs" | "roofs">(p.id, () => "all"),
    inspectingIssue = inspectingIssueId ? issues.find((i) => i.id === inspectingIssueId) ?? null : null,
    inspectingSheet = inspectingIssue
      ? inspectingIssue.sheets.find((s) => s.sheetId === historicalSheetId) ?? inspectingIssue.sheets.find((s) => s.sheetId === active.id) ?? inspectingIssue.sheets[0]
      : null,
    historical = useMemo(() => {
      if (!inspectingIssue || !inspectingSheet) return { model: p, error: "" };
      try { return { model: issuedDrawing(inspectingIssue, inspectingSheet.sheetId), error: "" }; }
      catch (error) { return { model: null, error: error instanceof Error ? error.message : String(error) }; }
    }, [p, inspectingIssue, inspectingSheet]),
    drawingModel = historical.model,
    effectiveLayout = inspectingSheet ? inspectingSheet.layout : p.sheet,
    [w, h] = inspectingSheet
      ? (inspectingSheet.size === "A1" ? [841, 594] : [420, 297])
      : paperSize(p),
    // D-07: linked title block fields, fitted to their columns so a long
    // project name or address cannot overrun the sheet number beside it.
    titleBlock = titleBlockFields(drawingModel ?? { name: "", address: "", revision: 1, designRevision: "" }, effectiveLayout, w),
    vs = drawingModel ? sheetViewports(drawingModel) : [],
    v = vs.find((v) => v.id === selected);

  latest.current = p;
  // D-12: the placed references of the project, kept current, and the callouts of the sheet on the paper (none on a frozen issued sheet).
  const calloutData = useSheetCallouts(p);
  const issuePdfReport = useMemo(() => {
    if (!issueReview) return null;
    try {
      const snapshot = validateProject(JSON.parse(issueReview.projectSnapshot) as ArchitectProject);
      return { report: issueSetPdfReport(issueReview, new Date(0), savedCalloutData(snapshot)), error: null };
    } catch (error) {
      return { report: null, error: error instanceof Error ? error.message : String(error) };
    }
  }, [issueReview]);
  // D-12: references saved in this browser before they became part of the design are moved into it, once for each project in this page, and said so; an unreadable or refused record is left alone and said.
  const [referenceNotice, setReferenceNotice] = useState("");
  const [referenceTarget, setReferenceTarget] = useState<{ sheetId: string; issueId: string | null; viewportId: string } | null>(null);
  const movedFor = useRef(new Set<string>());
  useEffect(() => {
    if (disabled || p.sheetReferences !== undefined || movedFor.current.has(p.id)) return;
    movedFor.current.add(p.id);
    let storage: Storage | null = null;
    try { storage = typeof localStorage === "undefined" ? null : localStorage; } catch { storage = null; }
    const result = migrateLegacyReferences(p, storage);
    if (result.problem) { setReferenceNotice(result.problem); return; }
    if (result.moved > 0 && onChange(result.project)) setReferenceNotice(`${result.moved} cross-sheet reference${result.moved === 1 ? " that was" : "s that were"} saved in this browser ${result.moved === 1 ? "was" : "were"} moved into the design.`);
  }, [p, disabled, onChange]);
  // D-12: the detail an opened reference points at, outlined while its sheet (and revision) is the one on the paper.
  const outlinedViewport = referenceTarget && referenceTarget.sheetId === (inspectingSheet?.sheetId ?? set.activeId) && referenceTarget.issueId === (inspectingIssue?.id ?? null) ? referenceTarget.viewportId : null;
  const previewCallouts = inspectingSheet ? issuedCallouts(inspectingIssue!, inspectingSheet.sheetId, p) : activeSheetCallouts(p, calloutData);

  function operationIsCurrent(scope: ArchitectSheetsScope) {
    return architectSheetsScopeIsCurrent(
      scope,
      latest.current,
      useStudio.getState().job.id,
      operationGeneration.current,
      mounted.current,
    );
  }

  const baselineSource = issues.find((i) => i.id === deltaBaselineId) ?? (issues.length > 0 ? issues[0] : null);
  const targetSource = deltaTargetId === "active" ? p : issues.find((i) => i.id === deltaTargetId) ?? p;

  const deltaComparison = useMemo((): { report: RevisionDeltaReport | null; error: string | null } => {
    if (!baselineSource) return { report: null, error: null };
    try {
      return { report: compareDrawingRevisions(baselineSource, targetSource), error: null };
    } catch (error) {
      return { report: null, error: error instanceof Error ? error.message : "Revision comparison unavailable." };
    }
  }, [baselineSource, targetSource, p]);

  const deltaReport = deltaComparison.report;

  const filteredQuantityRows = useMemo(() => {
    if (!deltaReport) return [];
    if (deltaCategoryFilter === "summary") return deltaReport.quantityVariance.summaryRows;
    if (deltaCategoryFilter === "walls") {
      return deltaReport.quantityVariance.tradeRows.filter((r) => r.category === "Wall layer");
    }
    if (deltaCategoryFilter === "slabs") {
      return deltaReport.quantityVariance.tradeRows.filter((r) => r.category === "Slab");
    }
    if (deltaCategoryFilter === "roofs") {
      return deltaReport.quantityVariance.tradeRows.filter((r) => r.category.startsWith("Roof"));
    }
    return deltaReport.quantityVariance.allRows;
  }, [deltaReport, deltaCategoryFilter]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      operationGeneration.current += 1;
    };
  }, []);
  useEffect(() => {
    // Project-scoped values are hidden during this render; clearing them and
    // advancing the generation also stops any outgoing export from settling.
    operationGeneration.current += 1;
    drag.current = null;
  }, [p.id, p.revision]);
  // D-12: a callout armed for one sheet must not wait for a click on another sheet, or on an issued revision.
  useEffect(() => { setSelected(null); drag.current = null; setPlacing(null); setPicking(null); setViewMadeId(null); }, [set.activeId, inspectingIssueId]);
  function change(action: AuthoredSheetAction, message: string) {
    if (disabled) return;
    setNotice("");
    setFailure("");
    try {
      if (onChange(changeAuthoredSheets(p, action))) {
        setReview(null); setNotice(message);
      } else setFailure("Drawing sheet was not saved. Your previous saved sheets are unchanged. Resolve the design storage error, then retry this action.");
    } catch (error) { const message = error instanceof Error ? error.message : String(error); setFailure(message); onError(message); }
  }
  /** `alsoDesign` may change the edited project beyond the active sheet's layout (the sheet layout is all that `fn` edits) and returns what to tell the person, or "". */
  function update(fn: (q: ArchitectProject) => void, alsoDesign?: (next: ArchitectProject) => string) {
    if (disabled) return;
    setNotice("");
    setFailure("");
    try {
      const q = structuredClone(p);
      q.sheet.viewports = structuredClone(vs);
      fn(q);
      const next = editActiveSheet(p, layout => Object.assign(layout, q.sheet)), said = alsoDesign?.(next) ?? "";
      if (!onChange(next)) setFailure("Drawing sheet changes were not saved. Your previous saved layout is unchanged. Resolve the design storage error, then retry the edit.");
      else if (said) setNotice(said);
    } catch (error) { const message = error instanceof Error ? error.message : String(error); setFailure(message); onError(message); }
  }
  /** D-12: after the active sheet's paper changed, its placed callouts are brought inside the new frame (the same places a click on that paper would accept). */
  function keepCalloutsOnPaper(next: ArchitectProject): string {
    const saved = savedCalloutData(next);
    if (saved.problem) return ""; // no reference can be read, so no callout prints on any sheet until that is resolved
    const mine = new Set(saved.references.filter((r) => r.fromSheetId === active.id).map((r) => r.id));
    const kept = clampCalloutPlacements(next.calloutPlacements ?? [], mine, paperSize(next));
    if (!kept.moved) return "";
    next.calloutPlacements = kept.list;
    return `${kept.moved} callout${kept.moved === 1 ? " was" : "s were"} moved inside the frame of the new paper size.`;
  }
  function at(e: { clientX: number; clientY: number }) {
    return new DOMPoint(e.clientX, e.clientY).matrixTransform(
      svg.current!.getScreenCTM()!.inverse(),
    );
  }
  /** D-12 (3): a click (or Enter or Space) on a view of the paper while a reference is being picked makes the reference to that view, or says why it cannot be made. */
  function pickView(viewportId: string) {
    if (!picking || disabled || inspectingSheet) return;
    try {
      const { project, reference } = referenceToView(p, picking, set.activeId, viewportId);
      if (onChange(project)) { setPicking(null); setViewMadeId(reference.id); setNotice(""); setFailure(""); }
      else { setNotice(""); setFailure("The reference was not made. Resolve the design storage error, then retry."); }
    } catch (error) { setNotice(""); setFailure(error instanceof Error ? error.message : String(error)); }
  }
  /** D-12: open the target of a callout on the paper (by click or by Enter or Space), or say why it cannot be opened. */
  function openCallout(c: { referenceId: string; label: string; state: string; toSheetId: string; toIssueId: string | null; toViewportId?: string | null }) {
    if (c.state === "unavailable") {
      // The same targets the Open button of the reference list is disabled for: say why, do not pretend to open them.
      const ref = (inspectingIssue?.snapshot?.sheetReferences ?? calloutData.references).find((r) => r.id === c.referenceId);
      setNotice(""); setFailure(`${c.label} cannot be opened. ${ref ? referenceStatus(p, ref).text : ""}`.trim());
      return;
    }
    openReference(c.toSheetId, c.toIssueId, c.toViewportId ?? null);
  }
  /** Open what a reference points at: an issued revision, or the live sheet. The reference list and a callout on the paper both use this. */
  function openReference(toSheetId: string, toIssueId: string | null, toViewportId: string | null = null) {
    // D-12: a reference to a detail outlines that viewport on the paper once the sheet is open; the outline belongs to that sheet and goes when another is opened.
    const detailLabel = toViewportId ? targetViewports(p, toSheetId, toIssueId).find((d) => d.id === toViewportId)?.label ?? null : null;
    setReferenceTarget(detailLabel && toViewportId ? { sheetId: toSheetId, issueId: toIssueId, viewportId: toViewportId } : null);
    const outlined = detailLabel ? ` The detail ${detailLabel} is outlined.` : "";
    if (!toIssueId) { setInspectingIssueId(null); setHistoricalSheetId(null); change({ type: "select", sheetId: toSheetId }, `Opened the referenced sheet.${outlined}`); return; }
    // An issue that is not in the history (undone, or restored from an earlier design) cannot be shown, and its id must not be kept: a later Redo that
    // brought the issue back would then switch the paper into it unasked.
    if (!issues.find((i) => i.id === toIssueId)?.sheets.some((s) => s.sheetId === toSheetId)) { setNotice(""); setFailure("That issued revision is no longer in this design's issue history, so it cannot be opened."); return; }
    setInspectingIssueId(toIssueId); setHistoricalSheetId(toSheetId); setNotice(`Opened the referenced issued revision.${outlined}`);
  }
  async function exportPdf() {
      const scope = createArchitectSheetsScope(p, ++operationGeneration.current);
      if (!operationIsCurrent(scope)) return;
      const projectSnapshot = structuredClone(p);
      const issueSnapshot = inspectingIssue ? structuredClone(inspectingIssue) : null;
      const sheetId = inspectingSheet?.sheetId ?? null;
      const filename = effectiveLayout.number + ".pdf";
      let exportedSummary: string | null = null;
      setBusy(true);
      try {
        await exportArchitectSheetsInScope(
          scope,
          operationIsCurrent,
          async () => {
            await assertArchitectExternalReferencesReady(projectSnapshot);
            if (issueSnapshot && sheetId) {
              const callouts = issuedCallouts(issueSnapshot, sheetId, projectSnapshot);
              const report = issuedDrawingPdfReport(issueSnapshot, sheetId, callouts);
              const result = await exportIssuedDrawingPdf(issueSnapshot, sheetId, { callouts });
              return { ...result, summary: `Exported ${result.filename}. ${lossSummary(report)}` };
            }
            // D-12: the callouts placed on this sheet print in the PDF. If the saved record cannot be read, the sheet is exported without them and the person is told.
            const saved = savedCalloutData(projectSnapshot);
            const callouts = activeSheetCallouts(projectSnapshot, saved);
            // I-14: the notice after the export names what this PDF does not carry, computed from the same design and callouts it was drawn from.
            const summary = `Exported ${filename}. ${lossSummary(pdfReport(projectSnapshot, { callouts }))}${saved.problem ? ` ${saved.problem} The sheet was exported without callouts.` : ""}`;
            return { bytes: await exportDrawingPdf(projectSnapshot, { callouts }), filename, summary };
          },
          result => { saveDownload(result.bytes, result.filename, "application/pdf"); logExport("sheet-pdf", projectSnapshot.id, result.filename, projectSnapshot.revision, result.bytes as BlobPart); exportedSummary = "summary" in result ? result.summary : null; },
          undefined,
          () => { if (exportedSummary) setNotice(exportedSummary); },
          error => onError(String(error)),
        );
      } finally {
        setBusy(false);
      }
  }
  async function exportSheetPng() {
    const source = svg.current;
    if (!source || !drawingModel) return;
    const scope = createArchitectSheetsScope(p, ++operationGeneration.current);
    if (!operationIsCurrent(scope)) return;
    const sourceMarkup = source.outerHTML;
    const size = sheetImagePixelSize(w, h);
    const filenamePart = (value: string) => value.replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 64) || "sheet";
    const issueSuffix = inspectingSheet
      ? "-rev-" + filenamePart(inspectingIssue?.designRevision ?? "issue") + "-" + inspectingSheet.status
      : "";
    const filename = "xray-" + filenamePart(effectiveLayout.number) + issueSuffix + ".png";
    setNotice("");
    setFailure("");
    setBusy(true);
    try {
      await exportArchitectSheetsInScope(
        scope,
        operationIsCurrent,
        async () => ({ bytes: await renderSheetPng(sourceMarkup, w, h), filename }),
        result => saveDownload(result.bytes, result.filename, "image/png"),
        undefined,
        () => setNotice("Exported " + filename + " as a " + w + " x " + h + " mm sheet PNG (" + size.width + " x " + size.height + " px at " + size.dpi.toFixed(1) + " dpi" + (size.capped ? ", 16 megapixel limit applied" : "") + ")."),
        error => {
          const message = "Sheet PNG export failed: " + (error instanceof Error ? error.message : String(error));
          setFailure(message);
          onError(message);
        },
      );
    } finally {
      setBusy(false);
    }
  }  return (
    <fieldset className="arch-sheet-layout" disabled={disabled}>
      <section className="arch-sheet-register" aria-label="Authored drawing sheets">
        <div><h2>Drawing sheets</h2><p>Save independent layouts in this design. Archived sheets remain recoverable after reopening.</p></div>
        <div className="arch-sheet-actions">
          <label>Active drawing sheet<select aria-label="Active drawing sheet" value={set.activeId} onChange={event => change({ type: "select", sheetId: event.target.value }, "Active drawing sheet saved.")}>{live.map(sheet => <option key={sheet.id} value={sheet.id}>{sheet.layout.number} · {sheet.name}</option>)}</select></label>
          <button disabled={set.sheets.length >= 200} onClick={() => change({ type: "add" }, "Drawing sheet added and saved.")}>Add drawing sheet</button>
          <button disabled={set.sheets.length >= 200} onClick={() => change({ type: "duplicate", sheetId: active.id }, "Independent copy saved with new sheet and viewport identities.")}>Duplicate sheet</button>
          <button disabled={live.length < 2} title={live.length < 2 ? "Keep one active sheet; add another before archiving." : "Review the layout before archiving"} onClick={() => { try { setReview(reviewAuthoredSheetArchive(p, active.id)); setNotice(""); } catch (error) { onError(String(error)); } }}>Archive sheet</button>
        </div>
        <div className="arch-sheet-actions">
          <button disabled={live[0].id === active.id} onClick={() => change({ type: "move", sheetId: active.id, direction: -1 }, "Sheet order saved.")}>Move sheet earlier</button>
          <button disabled={live.at(-1)!.id === active.id} onClick={() => change({ type: "move", sheetId: active.id, direction: 1 }, "Sheet order saved.")}>Move sheet later</button>
          <button disabled={busy || Boolean(historical.error)} title="The same vector PDF as the Export vector PDF button above the paper preview" onClick={exportPdf}>{busy ? "Preparing vectors…" : "Export sheet as PDF"}</button>
          <span>{live.length} active · {archived.length} archived · {set.sheets.length}/200 sheets</span>
        </div>
        <SheetReferences project={p} onOpen={openReference} onChange={onChange} notice={referenceNotice} />
        {!inspectingSheet && <SheetCalloutPlacer project={p} sheetId={set.activeId} data={calloutData} placing={placing} onPlacing={(id) => { setPlacing(id); if (id) setPicking(null); }} onChange={onChange} disabled={disabled} />}
        {!inspectingSheet && <SheetViewPicker project={p} shownSheetId={set.activeId} picking={picking} onPicking={(pick) => { setPicking(pick); if (pick) setPlacing(null); }} madeId={viewMadeId} onOpenSheet={(id) => change({ type: "select", sheetId: id }, "Opened the sheet the reference is made from. Place it with Callouts on this sheet.")} disabled={disabled} />}
        {notice && <p role="status">{notice}</p>}
        {failure && <p className="arch-sheet-review" role="alert">{failure}</p>}
        {review && <div className="arch-sheet-review" role="region" aria-label="Review drawing sheet archive">
          <h3>Archive {review.name}?</h3><p>{review.viewports} live viewport{review.viewports === 1 ? "" : "s"}, sheet scale, north rotation and layout will be retained in the original sheet position. Shared model geometry, dimensions, quantities and previously exported files stay unchanged.</p>
          <p>Recover the same sheet from Archived drawing sheets after reopening. Keep at least one active drawing sheet.</p>
          {review.projectSnapshot !== JSON.stringify(p) && <p role="alert">The design changed after this review. Cancel and review again before archiving.</p>}
          <div className="arch-sheet-actions"><button disabled={review.projectSnapshot !== JSON.stringify(p)} onClick={() => change({ type: "archive", review }, "Sheet archived and saved. Recover it from Archived drawing sheets.")}>Confirm sheet archive</button><button onClick={() => setReview(null)}>Cancel sheet archive</button></div>
        </div>}
        <details className="arch-sheet-archive"><summary>Archived drawing sheets ({archived.length})</summary>
          {archived.length ? <ol>{archived.map(sheet => <li key={sheet.id}><span><strong>{sheet.layout.number} · {sheet.name}</strong><small>Position {set.sheets.indexOf(sheet) + 1} · {sheet.layout.size} · 1:{sheet.layout.scale} · {Math.max(1, sheet.layout.viewports.length)} viewports retained</small></span><button aria-label={`Recover drawing sheet ${sheet.name}`} onClick={() => change({ type: "recover", sheetId: sheet.id }, "Drawing sheet recovered in its saved position.")}>Recover sheet</button></li>)}</ol> : <p>No archived drawing sheets.</p>}
        </details>
        <details className="arch-sheet-archive arch-issue-set">
          <summary>Issue a drawing set ({issueSelection.length} of {live.length} selected)</summary>
          <p>
            Select the sheets to issue, state the purpose, then review. The issued PDF leads with
            an issue register listing every sheet in printed order. Issuing never changes the design.
          </p>
          <div className="arch-sheet-actions">
            <button
              type="button"
              onClick={() => { setIssueSelection(live.map(sheet => sheet.id)); setIssueReview(null); }}
            >
              Select all sheets
            </button>
            <button
              type="button"
              disabled={!issueSelection.length}
              onClick={() => { setIssueSelection([]); setIssueReview(null); }}
            >
              Clear selection
            </button>
          </div>
          <ol className="arch-issue-list">
            {live.map(sheet => (
              <li key={sheet.id}>
                <label>
                  <input
                    type="checkbox"
                    checked={issueSelection.includes(sheet.id)}
                    onChange={event => {
                      setIssueReview(null);
                      setIssueSelection(current =>
                        event.target.checked
                          ? [...current, sheet.id]
                          : current.filter(id => id !== sheet.id));
                    }}
                  />
                  <span>
                    <strong>{sheet.layout.number} · {sheet.name}</strong>
                    <small>{sheet.layout.size} · 1:{sheet.layout.scale} · {Math.max(1, sheet.layout.viewports.length)} viewports</small>
                  </span>
                </label>
              </li>
            ))}
          </ol>
          <label>
            Issue purpose
            <input
              className="arch-issue-purpose-input"
              value={issuePurpose}
              maxLength={80}
              onFocus={event => event.currentTarget.select()}
              onChange={event => { setIssuePurpose(event.target.value); setIssueReview(null); }}
            />
          </label>
          <label>
            Checked by (optional)
            <input aria-label="Checked by" value={signChecker} maxLength={120} placeholder="Name of the person who checked this issue" onChange={event => { setSignChecker(event.target.value); setIssueReview(null); }} />
          </label>
          <label>
            Declared limitations (needed with a name)
            <textarea aria-label="Declared limitations" value={signLimits} maxLength={500} rows={2} placeholder="What this check does not cover, for example: geometry only; not structural, not code compliance" onChange={event => { setSignLimits(event.target.value); setIssueReview(null); }} />
          </label>
          <p className="arch-note">The checker name is typed here, not verified: X-Ray has no accounts yet. It is recorded with the issue and printed on the issue register and on each recreated issued sheet.</p>
          <div className="arch-sheet-actions">
            <button
              type="button"
              disabled={!issueSelection.length}
              onClick={() => {
                setNotice(""); setFailure("");
                try {
                  setIssueReview(reviewIssueSet(p, issueSelection, issuePurpose, { signOff: { checker: signChecker, limitations: signLimits } }));
                } catch (error) {
                  const message = error instanceof Error ? error.message : String(error);
                  setIssueReview(null); setFailure(message); onError(message);
                }
              }}
            >
              Review issue
            </button>
          </div>
          {issueReview && (
            <div className="arch-sheet-review" role="region" aria-label="Review drawing issue">
              <h3>Issue {issueReview.sheets.length} sheet{issueReview.sheets.length === 1 ? "" : "s"}?</h3>
              <p>
                Purpose: {issueReview.purpose}. Design revision {issueReview.designRevision}, model
                revision {issueReview.modelRevision}. Sheets print in this order:
              </p>
              <p data-sign-off={issueReview.signOff ? "declared" : "none"}>{issueReview.signOff ? `Checked by ${issueReview.signOff.checker} (typed, not verified). Declared limitations: ${issueReview.signOff.limitations}` : "No professional sign-off will be recorded: no checker or limitations were declared."}</p>
              <ol>
                {issueReview.sheets.map(sheet => (
                  <li key={sheet.sheetId}>
                    <span>
                      <strong>{sheet.number} · {sheet.name}</strong>
                      <small>{sheet.size} · 1:{sheet.scale} · {sheet.viewports} viewports</small>
                    </span>
                  </li>
                ))}
              </ol>
              {issuePdfReport?.report ? (
                <ConversionReportDetails title="What the issue PDF keeps and does not carry" reports={[issuePdfReport.report]} />
              ) : (
                <p role="alert">Issue PDF conversion report is unavailable. {issuePdfReport?.error}</p>
              )}
              {issueReview.projectSnapshot !== JSON.stringify(p) && (
                <p role="alert">The design changed after this review. Review the issue again before exporting.</p>
              )}
              <div className="arch-sheet-actions">
                <button
                  type="button"
                  disabled={busy || !issuePdfReport?.report || issueReview.projectSnapshot !== JSON.stringify(p)}
                  onClick={async () => {
                    const scope = createArchitectSheetsScope(p, ++operationGeneration.current);
                    if (!operationIsCurrent(scope)) return;
                    const projectSnapshot = structuredClone(p);
                    const reviewSnapshot = structuredClone(issueReview);
                    const issuedAt = new Date();
                    // D-12: callouts placed on the issued sheets print in this PDF, and the ones to another sheet of the issue are links. An unreadable saved record means none.
                    let calloutProblem: string | null = null;
                    let issueExportSummary: string | null = null;
                    setBusy(true); setNotice(""); setFailure("");
                    try {
                      await exportArchitectSheetsInScope(
                        scope,
                        operationIsCurrent,
                        async () => {
                          await assertArchitectExternalReferencesReady(projectSnapshot);
                          const saved = savedCalloutData(projectSnapshot);
                          calloutProblem = saved.problem;
                          const report = issueSetPdfReport(reviewSnapshot, issuedAt, saved);
                          issueExportSummary = `Issued ${reviewSnapshot.sheets.length} sheets with an issue register. ${lossSummary(report)}${calloutProblem ? ` ${calloutProblem} The issue was made without callouts.` : ""}`;
                          return exportIssueSetPdf(projectSnapshot, reviewSnapshot, issuedAt, { references: saved.references, placements: saved.placements });
                        },
                        (pdf) => saveDownload(pdf, issueFileName(reviewSnapshot, issuedAt), "application/pdf"),
                        () => {
                          if (!operationIsCurrent(scope)) return;
                          const updated = recordDrawingIssue(projectSnapshot, reviewSnapshot, issuedAt);
                          if (!operationIsCurrent(scope)) return;
                          onChange(updated);
                        },
                        () => {
                          setNotice(issueExportSummary ?? `Issued ${reviewSnapshot.sheets.length} sheets with an issue register.`);
                          setIssueReview(null);
                        },
                        (error) => {
                          const message = error instanceof Error ? error.message : String(error);
                          setFailure(message); onError(message);
                        },
                      );
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  {busy ? "Preparing issue…" : "Export issue PDF"}
                </button>
                <button type="button" onClick={() => setIssueReview(null)}>Cancel issue</button>
              </div>
            </div>
          )}
        </details>
      </section>
      <section className="arch-issue-history-control" aria-label="Drawing revisions and issue history">
        <details className="arch-issue-history-details" open={Boolean(selectedHistoricalIssueId || issues.length > 0)}>
          <summary>
            <strong>Drawing revisions & history</strong>
            <small>{issues.length ? `${issues.length} issue${issues.length === 1 ? "" : "s"}` : "No issues yet"}</small>
          </summary>
          {issues.length === 0 ? (
            <p className="arch-sheet-empty" style={{ margin: "8px 0", fontSize: "12px", color: "#6c7a70" }}>
              No drawing sets have been issued yet for this project.
            </p>
          ) : (
            <div className="arch-issue-history-list">
              {issues.map((issue) => {
                const isSelected = issue.id === selectedHistoricalIssueId;
                const isSuperseded = issue.status === "superseded";
                const isPartial = !isSuperseded && issue.sheets.some(sheet => sheet.status === "superseded");
                const isInspectingThis = inspectingIssueId === issue.id;
                return (
                  <div
                    key={issue.id}
                    className={`arch-issue-history-card ${isSelected ? "is-selected" : ""} ${isSuperseded ? "is-superseded" : "is-current"}`}
                  >
                    <div className="arch-issue-card-header">
                      <div>
                        <strong>Rev {issue.designRevision} · {issue.purpose}</strong>
                        <small>{issue.issuedAt.slice(0, 10)} · {issue.sheets.length} sheet{issue.sheets.length === 1 ? "" : "s"}</small>
                      </div>
                      <span className={`arch-issue-badge ${isSuperseded ? "arch-issue-badge-superseded" : "arch-issue-badge-current"}`}>
                        {isSuperseded ? "SUPERSEDED" : isPartial ? "PARTIALLY SUPERSEDED" : "CURRENT"}
                      </span>
                    </div>
                    <p className="arch-issue-signoff" data-sign-off={issue.signOff ? "declared" : "none"}>{issue.signOff ? `Checked by ${issue.signOff.checker} (typed, not verified) on ${issue.signOff.signedAt.slice(0, 10)}. Declared limitations: ${issue.signOff.limitations}` : "No professional sign-off recorded for this issue."}</p>
                    {isSuperseded && (
                      <p className="arch-superseded-notice" role="alert">
                        Superseded by Rev {issue.supersededByRevision ?? "later"} on {issue.supersededAt ? issue.supersededAt.slice(0, 10) : "later"}.
                      </p>
                    )}
                    <div className="arch-sheet-actions" style={{ marginTop: "6px" }}>
                      <button
                        type="button"
                        onClick={() => setSelectedHistoricalIssueId(isSelected ? null : issue.id)}
                      >
                        {isSelected ? "Hide register" : "View register"}
                      </button>
                      <button
                        type="button"
                        className={isInspectingThis ? "is-active-inspect" : ""}
                        onClick={() => setInspectingIssueId(isInspectingThis ? null : issue.id)}
                      >
                        {isInspectingThis ? "Close inspection" : "Inspect layout"}
                      </button>
                    </div>
                    {isSelected && (
                      <div className="arch-historical-sheet-list">
                        <h4>Issue register (Rev {issue.designRevision})</h4>
                        <table>
                          <thead>
                            <tr>
                              <th>No.</th>
                              <th>Name</th>
                              <th>Size</th>
                              <th>Status</th>
                            </tr>
                          </thead>
                          <tbody>
                            {issue.sheets.map((s) => (
                              <tr key={s.sheetId} className={s.status === "superseded" ? "is-superseded-row" : ""}>
                                <td>{s.number}</td>
                                <td>{s.name}</td>
                                <td>{s.size}</td>
                                <td>
                                  <span className={`arch-issue-sheet-status ${s.status === "superseded" ? "is-superseded" : "is-current"}`}>
                                    {s.status === "superseded" ? "SUPERSEDED" : "CURRENT"}
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </details>
      </section>
      <section className="arch-revision-delta-control" aria-label="Drawing revision comparison and delta">
        <details className="arch-revision-delta-details" open={Boolean(issues.length > 1 || deltaReport || deltaComparison.error)}>
          <summary>
            <strong>Compare revisions (Revision Delta)</strong>
            <small>
              {deltaReport
                ? (deltaReport.summary.hasChanges
                    ? `${deltaReport.summary.sheetsChangedCount} sheet, ${deltaReport.summary.geometryChangedCount} geometry & ${deltaReport.annotations.items.length} annotation changes`
                    : deltaReport.annotations.unavailable.length ? "No changes in available data; comparison incomplete" : "No changes detected")
                : "Select revisions to compare"}
            </small>
          </summary>
          {issues.length === 0 ? (
            <p className="arch-sheet-empty" style={{ margin: "8px 0", fontSize: "12px", color: "#6c7a70" }}>
              Issue at least one drawing revision above to compare vector geometry and takeoff variance against revisions.
            </p>
          ) : (
            <div className="arch-revision-delta-panel">
              <div className="arch-delta-selectors">
                <label>
                  <span>Baseline revision</span>
                  <select
                    className="arch-delta-baseline-select"
                    value={baselineSource?.id ?? ""}
                    onChange={(e) => setDeltaBaselineId(e.target.value)}
                  >
                    {issues.map((iss) => (
                      <option key={iss.id} value={iss.id}>
                        Rev {iss.designRevision} · {iss.purpose} ({iss.issuedAt.slice(0, 10)})
                      </option>
                    ))}
                  </select>
                </label>
                <div className="arch-delta-vs">vs</div>
                <label>
                  <span>Target revision</span>
                  <select
                    className="arch-delta-target-select"
                    value={deltaTargetId}
                    onChange={(e) => setDeltaTargetId(e.target.value)}
                  >
                    <option value="active">Current active design (WIP)</option>
                    {issues.map((iss) => (
                      <option key={iss.id} value={iss.id} disabled={iss.id === baselineSource?.id}>
                        Rev {iss.designRevision} · {iss.purpose} ({iss.issuedAt.slice(0, 10)})
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {deltaComparison.error && <p role="alert">{deltaComparison.error}</p>}
              <p className="arch-delta-none">Model-derived comparison of sheets, geometry and saved drafting annotations. Quantities and known costs are design values; missing rates are excluded, not priced as zero.</p>
              {deltaReport && (
                <div className="arch-delta-content">
                  {baselineSource && <RevisionOverlay key={`${baselineSource.id}:${targetSource.id}`} baseline={baselineSource} target={targetSource} report={deltaReport} />}
                  {/* Summary KPI Badges */}
                  <div className="arch-delta-kpis">
                    <div className="arch-delta-kpi-card">
                      <span className="arch-delta-kpi-label">Sheet changes</span>
                      <strong className="arch-delta-kpi-value">
                        +{deltaReport.sheets.counts.added} / -{deltaReport.sheets.counts.removed} / {deltaReport.sheets.counts.changed}
                      </strong>
                    </div>
                    <div className="arch-delta-kpi-card">
                      <span className="arch-delta-kpi-label">Geometry elements</span>
                      <strong className="arch-delta-kpi-value">
                        +{deltaReport.geometry.counts.totalAdded} / -{deltaReport.geometry.counts.totalRemoved} / {deltaReport.geometry.counts.totalChanged}
                      </strong>
                    </div>
                    <div className="arch-delta-kpi-card">
                      <span className="arch-delta-kpi-label">Net area variance</span>
                      <strong className={`arch-delta-kpi-value ${deltaReport.summary.netAreaVarianceM2 > 0 ? "is-pos" : deltaReport.summary.netAreaVarianceM2 < 0 ? "is-neg" : ""}`}>
                        {deltaReport.summary.netAreaVarianceM2 >= 0 ? "+" : ""}{deltaReport.summary.netAreaVarianceM2.toFixed(2)} m²
                      </strong>
                    </div>
                    <div className="arch-delta-kpi-card">
                      <span className="arch-delta-kpi-label">Material cost delta</span>
                      <strong className={`arch-delta-kpi-value ${deltaReport.summary.netCostVariance > 0 ? "is-pos" : deltaReport.summary.netCostVariance < 0 ? "is-neg" : ""}`}>
                        {deltaReport.summary.netCostVariance >= 0 ? "+" : ""}${deltaReport.summary.netCostVariance.toFixed(2)}
                      </strong>
                    </div>
                  </div>

                  {/* 1. Sheets Delta */}
                  <div className="arch-delta-section">
                    <h4>Drawing sheets delta ({deltaReport.sheets.counts.added} added, {deltaReport.sheets.counts.removed} removed, {deltaReport.sheets.counts.changed} modified)</h4>
                    {deltaReport.sheets.counts.added === 0 && deltaReport.sheets.counts.removed === 0 && deltaReport.sheets.counts.changed === 0 ? (
                      <p className="arch-delta-none">All drawing sheets and layouts are identical between selected revisions.</p>
                    ) : (
                      <div className="arch-delta-items-grid">
                        {deltaReport.sheets.added.map((s) => (
                          <div key={s.sheetId} className="arch-delta-card arch-delta-card-added">
                            <span className="arch-delta-badge arch-delta-badge-added">ADDED</span>
                            <strong>{s.number} · {s.name}</strong>
                            <small>{s.size} · 1:{s.scale} · {s.viewports} viewport{s.viewports === 1 ? "" : "s"}</small>
                          </div>
                        ))}
                        {deltaReport.sheets.removed.map((s) => (
                          <div key={s.sheetId} className="arch-delta-card arch-delta-card-removed">
                            <span className="arch-delta-badge arch-delta-badge-removed">REMOVED</span>
                            <strong>{s.number} · {s.name}</strong>
                            <small>{s.size} · 1:{s.scale}</small>
                          </div>
                        ))}
                        {deltaReport.sheets.changed.map((s) => (
                          <div key={s.sheetId} className="arch-delta-card arch-delta-card-changed">
                            <div className="arch-delta-card-header">
                              <span className="arch-delta-badge arch-delta-badge-changed">MODIFIED</span>
                              <strong>{s.number} · {s.name}</strong>
                            </div>
                            <ul className="arch-delta-change-list">
                              {s.changes.map((c, i) => <li key={i}>{c}</li>)}
                            </ul>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* 2. Vector Geometry Delta */}
                  <div className="arch-delta-section">
                    <h4>Vector geometry delta (+{deltaReport.geometry.counts.totalAdded} / -{deltaReport.geometry.counts.totalRemoved} / {deltaReport.geometry.counts.totalChanged} changes)</h4>
                    {deltaReport.geometry.counts.totalAdded === 0 && deltaReport.geometry.counts.totalRemoved === 0 && deltaReport.geometry.counts.totalChanged === 0 ? (
                      <p className="arch-delta-none">All walls, openings, slabs, and roofs are identical between selected revisions.</p>
                    ) : (
                      <div className="arch-delta-geometry-groups">
                        {/* Walls */}
                        {(deltaReport.geometry.walls.added.length > 0 || deltaReport.geometry.walls.removed.length > 0 || deltaReport.geometry.walls.changed.length > 0) && (
                          <div className="arch-delta-geom-category">
                            <h5>Walls ({deltaReport.geometry.walls.added.length} added, {deltaReport.geometry.walls.removed.length} removed, {deltaReport.geometry.walls.changed.length} modified)</h5>
                            <div className="arch-delta-items-grid">
                              {deltaReport.geometry.walls.added.map((w) => (
                                <div key={w.id} className="arch-delta-card arch-delta-card-added">
                                  <span className="arch-delta-badge arch-delta-badge-added">ADDED</span>
                                  <strong>{w.name}</strong>
                                  <small>{(Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]) / 1000).toFixed(2)}m run · {w.height}mm high · {w.layers.length} layers</small>
                                </div>
                              ))}
                              {deltaReport.geometry.walls.removed.map((w) => (
                                <div key={w.id} className="arch-delta-card arch-delta-card-removed">
                                  <span className="arch-delta-badge arch-delta-badge-removed">REMOVED</span>
                                  <strong>{w.name}</strong>
                                  <small>{(Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]) / 1000).toFixed(2)}m run</small>
                                </div>
                              ))}
                              {deltaReport.geometry.walls.changed.map((w) => (
                                <div key={w.id} className="arch-delta-card arch-delta-card-changed">
                                  <div className="arch-delta-card-header">
                                    <span className="arch-delta-badge arch-delta-badge-changed">MODIFIED</span>
                                    <strong>{w.name}</strong>
                                  </div>
                                  <ul className="arch-delta-change-list">
                                    {w.changes.map((c, i) => <li key={i}>{c}</li>)}
                                  </ul>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Openings */}
                        {(deltaReport.geometry.openings.added.length > 0 || deltaReport.geometry.openings.removed.length > 0 || deltaReport.geometry.openings.changed.length > 0) && (
                          <div className="arch-delta-geom-category">
                            <h5>Doors & Windows ({deltaReport.geometry.openings.added.length} added, {deltaReport.geometry.openings.removed.length} removed, {deltaReport.geometry.openings.changed.length} modified)</h5>
                            <div className="arch-delta-items-grid">
                              {deltaReport.geometry.openings.added.map((o) => (
                                <div key={o.id} className="arch-delta-card arch-delta-card-added">
                                  <span className="arch-delta-badge arch-delta-badge-added">ADDED</span>
                                  <strong>{o.kind.toUpperCase()} {o.tag}</strong>
                                  <small>{o.width}×{o.height}mm · sill {o.sill}mm</small>
                                </div>
                              ))}
                              {deltaReport.geometry.openings.removed.map((o) => (
                                <div key={o.id} className="arch-delta-card arch-delta-card-removed">
                                  <span className="arch-delta-badge arch-delta-badge-removed">REMOVED</span>
                                  <strong>{o.kind.toUpperCase()} {o.tag}</strong>
                                </div>
                              ))}
                              {deltaReport.geometry.openings.changed.map((o) => (
                                <div key={o.id} className="arch-delta-card arch-delta-card-changed">
                                  <div className="arch-delta-card-header">
                                    <span className="arch-delta-badge arch-delta-badge-changed">MODIFIED</span>
                                    <strong>{o.name}</strong>
                                  </div>
                                  <ul className="arch-delta-change-list">
                                    {o.changes.map((c, i) => <li key={i}>{c}</li>)}
                                  </ul>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Slabs & Roofs */}
                        {(deltaReport.geometry.slabs.changed.length + deltaReport.geometry.slabs.added.length + deltaReport.geometry.slabs.removed.length + deltaReport.geometry.roofs.changed.length + deltaReport.geometry.roofs.added.length + deltaReport.geometry.roofs.removed.length > 0) && (
                          <div className="arch-delta-geom-category">
                            <h5>Slabs & Roofs</h5>
                            <div className="arch-delta-items-grid">
                              {(["slabs", "roofs"] as const).flatMap(category =>
                                (["added", "removed"] as const).flatMap(status =>
                                  deltaReport.geometry[category][status].map(element => (
                                    <div key={`${category}-${status}-${element.id}`} className={`arch-delta-card arch-delta-card-${status}`}>
                                      <span className={`arch-delta-badge arch-delta-badge-${status}`}>{status.toUpperCase()}</span>
                                      <strong>{element.name}</strong>
                                      <small>{category === "slabs" ? "Slab" : "Roof"}</small>
                                    </div>
                                  ))
                                )
                              )}
                              {deltaReport.geometry.slabs.changed.map((s) => (
                                <div key={s.id} className="arch-delta-card arch-delta-card-changed">
                                  <div className="arch-delta-card-header">
                                    <span className="arch-delta-badge arch-delta-badge-changed">MODIFIED</span>
                                    <strong>{s.name}</strong>
                                  </div>
                                  <ul className="arch-delta-change-list">
                                    {s.changes.map((c, i) => <li key={i}>{c}</li>)}
                                  </ul>
                                </div>
                              ))}
                              {deltaReport.geometry.roofs.changed.map((r) => (
                                <div key={r.id} className="arch-delta-card arch-delta-card-changed">
                                  <div className="arch-delta-card-header">
                                    <span className="arch-delta-badge arch-delta-badge-changed">MODIFIED</span>
                                    <strong>{r.name}</strong>
                                  </div>
                                  <ul className="arch-delta-change-list">
                                    {r.changes.map((c, i) => <li key={i}>{c}</li>)}
                                  </ul>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* 3. Quantity Variance Table */}
                  <div className="arch-delta-section arch-delta-annotations">
                    <h4>Drafting annotations (+{deltaReport.annotations.counts.added} / -{deltaReport.annotations.counts.removed} / {deltaReport.annotations.counts.changed} changes)</h4>
                    {deltaReport.annotations.unavailable.map(message => <p role="status" key={message}>{message}</p>)}
                    {!deltaReport.annotations.items.length && <p>No changes in the available drafting data.</p>}
                    {deltaReport.annotations.items.map(item => <div className={`arch-delta-card arch-delta-card-${item.status}`} key={item.id}>
                      <strong>{item.category} · {item.status}</strong>
                      <ul className="arch-delta-change-list">{item.changes.map((change, index) => <li style={{ overflowWrap: 'anywhere', whiteSpace: 'pre-wrap' }} key={index}>{change}</li>)}</ul>
                    </div>)}
                  </div>
                  <div className="arch-delta-section">
                    <div className="arch-delta-table-header">
                      <h4>Quantity variance table</h4>
                      <div className="arch-delta-filter-pills">
                        {(["all", "summary", "walls", "slabs", "roofs"] as const).map((filter) => (
                          <button
                            key={filter}
                            type="button"
                            className={`arch-delta-filter-btn ${deltaCategoryFilter === filter ? "is-active" : ""}`}
                            onClick={() => setDeltaCategoryFilter(filter)}
                          >
                            {filter === "all" ? "All items" : filter === "summary" ? "Takeoff summary" : filter.toUpperCase()}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="arch-delta-table-wrapper">
                      <table className="arch-quantity-variance-table">
                        <thead>
                          <tr>
                            <th>Item / Trade description</th>
                            <th>Category</th>
                            <th>Unit</th>
                            <th>Baseline ({deltaReport.baseline.revision ? `Rev ${deltaReport.baseline.revision}` : "Base"})</th>
                            <th>Target ({deltaReport.target.revision ? `Rev ${deltaReport.target.revision}` : "Target"})</th>
                            <th>Variance (Δ)</th>
                            <th>% Change</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredQuantityRows.map((row) => {
                            const isAdded = row.status === "added";
                            const isRemoved = row.status === "removed";
                            const isIncreased = row.status === "increased";
                            const isDecreased = row.status === "decreased";
                            const rowClass = isAdded ? "is-row-added" : isRemoved ? "is-row-removed" : isIncreased ? "is-row-increased" : isDecreased ? "is-row-decreased" : "is-row-unchanged";
                            return (
                              <tr key={row.id} className={rowClass}>
                                <td className="arch-delta-cell-name">
                                  <strong>{row.name}</strong>
                                  {row.category === "Summary" && <span className="arch-delta-summary-tag">KEY TAKEAWAY</span>}
                                </td>
                                <td>{row.category}</td>
                                <td>{row.unit}</td>
                                <td className="arch-delta-cell-num">{row.baselineQuantity.toFixed(2)}</td>
                                <td className="arch-delta-cell-num">{row.targetQuantity.toFixed(2)}</td>
                                <td className={`arch-delta-cell-num arch-delta-variance ${row.variance > 0 ? "is-pos" : row.variance < 0 ? "is-neg" : ""}`}>
                                  {row.variance > 0 ? "+" : ""}{row.variance.toFixed(2)}
                                </td>
                                <td>
                                  <span className={`arch-delta-pct-badge ${row.variance > 0 ? "is-pos" : row.variance < 0 ? "is-neg" : "is-zero"}`}>
                                    {row.percentVariance !== null ? `${row.percentVariance > 0 ? "+" : ""}${row.percentVariance.toFixed(1)}%` : "—"}
                                  </span>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </details>
      </section>
      <div>
        <div className="arch-button-row">
          <select
            aria-label="Paper size"
            disabled={disabled || Boolean(inspectingSheet)}
            value={effectiveLayout.size}
            onChange={(e) => {
              const size = e.target.value as "A1" | "A3";
              update((q) => { Object.assign(q.sheet, resizeSheetPaper(q.sheet, size)); }, keepCalloutsOnPaper);
            }}
          >
            <option>A3</option>
            <option>A1</option>
          </select>
          <select
            aria-label="Sheet default scale"
            disabled={disabled || Boolean(inspectingSheet)}
            value={effectiveLayout.scale}
            onChange={(e) =>
              update((q) => {
                q.sheet.scale = e.target.value as "50";
                for (const v of q.sheet.viewports) v.scale = q.sheet.scale;
              })
            }
          >
            {["50", "100", "200"].map((s) => (
              <option key={s} value={s}>
                1:{s}
              </option>
            ))}
          </select>
          <button
            disabled={busy || Boolean(historical.error)}
            title={inspectingSheet ? "Recreate a PDF from the saved issue, including its current superseded status." : undefined}
            onClick={exportPdf}
          >
            {busy ? "Preparing vectors…" : inspectingSheet ? "Export issued PDF" : "Export vector PDF"}
          </button>
          <button
            type="button"
            disabled={busy || Boolean(historical.error) || !drawingModel}
            title="A sheet-sized PNG at up to 144 dpi, capped at 16 megapixels."
            onClick={() => void exportSheetPng()}
          >
            {busy ? "Rendering sheet…" : inspectingSheet ? "Export issued sheet PNG" : "Export sheet PNG"}
          </button>
        </div>
        {!inspectingSheet && <PlotStylesPanel key={p.id} project={p} onChange={onChange} disabled={disabled} />}
        {!inspectingSheet && <ConversionReportDetails title="What the PDF keeps and does not carry" reports={[pdfReport(p, { callouts: previewCallouts })]} />}
        {inspectingSheet && inspectingIssue && !historical.error && <ConversionReportDetails title="What the recreated issued PDF keeps and does not carry" reports={[issuedDrawingPdfReport(inspectingIssue, inspectingSheet.sheetId, previewCallouts)]} />}
        {inspectingSheet && (
          <div
            className={`arch-superseded-banner ${inspectingSheet.status === "superseded" ? "is-superseded" : "is-current"}`}
            role="alert"
          >
            <span className="arch-superseded-tag">
              {inspectingSheet.status === "superseded" ? "SUPERSEDED REVISION" : "HISTORICAL ISSUE"}
            </span>
            <span>
              {inspectingSheet.status === "superseded"
                ? `Rev ${inspectingIssue?.designRevision} ("${inspectingIssue?.purpose}") was superseded by Rev ${inspectingSheet.supersededByRevision ?? inspectingIssue?.supersededByRevision ?? "later"} on ${inspectingSheet.supersededAt ? inspectingSheet.supersededAt.slice(0, 10) : "a later date"}.`
                : `Viewing issued drawing for Rev ${inspectingIssue?.designRevision} ("${inspectingIssue?.purpose}") issued on ${inspectingIssue ? inspectingIssue.issuedAt.slice(0, 10) : ""}.`}
            </span>
            <button type="button" onClick={() => setInspectingIssueId(null)}>
              Return to live design
            </button>
          </div>
        )}
        {historical.error && <p className="arch-history-unavailable" role="alert">{historical.error}</p>}
        {drawingModel && <svg
          ref={svg}
          className="arch-paper"
          role="img"
          aria-label="Scaled architectural drawing sheet"
          viewBox={`0 0 ${w} ${h}`}
          style={placing ? { cursor: "crosshair" } : undefined}
          data-placing={placing ?? undefined}
          onClick={(e) => {
            // D-12: while a callout is armed, a click on the paper puts it there (inside the frame, above the title block).
            if (!placing || disabled || inspectingSheet) return;
            try {
              // The reference was armed some time ago: it has to still exist and still belong to this sheet.
              const refused = calloutData.problem ?? placementRefusal(calloutData.references, placing, active.id);
              if (refused) { setPlacing(null); setNotice(""); setFailure(refused); return; }
              const next = structuredClone(p);
              next.calloutPlacements = placeCallout(p.calloutPlacements ?? [], placing, at(e), [w, h], new Set(calloutData.references.map((r) => r.id)));
              if (onChange(next)) { setPlacing(null); setFailure(""); setNotice("Callout placed. It prints on this sheet's PDF."); }
              else { setNotice(""); setFailure("The callout was not placed. Resolve the design storage error, then retry."); }
            } catch (error) { setNotice(""); setFailure(error instanceof Error ? error.message : String(error)); }
          }}
          onPointerMove={(e) => {
            if (disabled || inspectingSheet || !drag.current) return;
            const pt = at(e),
              d = drag.current;
            const g = svg.current?.querySelector(`[data-viewport="${d.id}"]`);
            g?.setAttribute(
              "transform",
              `translate(${Math.max(8, Math.min(w - 25, d.oldX + pt.x - d.x))} ${Math.max(8, Math.min(h - 60, d.oldY + pt.y - d.y))})`,
            );
          }}
          onPointerUp={(e) => {
            if (disabled || inspectingSheet || !drag.current) return;
            const pt = at(e),
              d = drag.current;
            drag.current = null;
            update((q) => {
              const v = q.sheet.viewports.find((v) => v.id === d.id)!;
              v.x = Math.max(8, Math.min(w - v.width - 8, d.oldX + pt.x - d.x));
              v.y = Math.max(8, Math.min(h - v.height - 44, d.oldY + pt.y - d.y));
            });
          }}
        >
          <rect width={w} height={h} fill="#fffefa" />
          <rect
            x="8"
            y="8"
            width={w - 16}
            height={h - 16}
            fill="none"
            stroke="#64686b"
            strokeWidth=".3"
          />
          {vs.map((v) => {
            const { items, box } = viewportBox(drawingModel, v);
            return (
              <g
                key={v.id}
                data-viewport={v.id}
                transform={`translate(${v.x} ${v.y})`}
                {...(picking && !disabled && !inspectingSheet ? { "data-view-pickable": "yes", role: "button", tabIndex: 0, "aria-label": `Make ${picking.label} a reference to ${viewportLabel(v, p.levels)}`, onClick: () => pickView(v.id), onKeyDown: (e: React.KeyboardEvent) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pickView(v.id); } } } : {})}
                onPointerDown={(e) => {
                  if (disabled || inspectingSheet || placing || picking) return;
                  e.stopPropagation();
                  setSelected(v.id);
                  const pt = at(e);
                  drag.current = { id: v.id, x: pt.x, y: pt.y, oldX: v.x, oldY: v.y };
                  svg.current?.setPointerCapture(e.pointerId);
                }}
              >
                {outlinedViewport === v.id && <rect data-reference-target={v.id} x={-1} y={-1} width={v.width + 2} height={v.height + 2} fill="none" stroke="#1f5fbf" strokeWidth=".8" strokeDasharray="3 1.5" style={{ pointerEvents: "none" }} />}
                <rect
                  width={v.width}
                  height={v.height}
                  fill="transparent"
                  stroke={selected === v.id ? "#7a908e" : "none"}
                  strokeWidth=".3"
                />
                <svg
                  width={v.width}
                  height={v.height - 8}
                  viewBox={box.join(" ")}
                  style={{ pointerEvents: "none" }}
                >
                  <DrawingPrimitives items={items} />
                </svg>
                <text x="0" y={v.height - 2} fontSize="2.8">
                  {v.view.toUpperCase()} / {drawingModel.levels.find((l) => l.id === v.levelId)?.name} / 1:
                  {v.scale}
                </text>
              </g>
            );
          })}
          {previewCallouts.map((c) => {
            const g = calloutGlyph(c);
            return (
              <g
                key={c.referenceId}
                data-callout={c.referenceId}
                data-callout-state={c.state}
                style={{ cursor: placing ? "crosshair" : "pointer" }}
                tabIndex={0}
                role="link"
                aria-label={calloutAriaLabel(c)}
                onClick={(e) => {
                  if (placing) return; // armed: the click places a callout, it does not open one
                  e.stopPropagation();
                  openCallout(c);
                }}
                onKeyDown={(e) => {
                  if (!activatesCallout(e.key)) return;
                  if (placing) return; // armed: nothing opens until the callout is placed
                  e.preventDefault(); e.stopPropagation();
                  openCallout(c);
                }}
              >
                <title>{`${c.label}: opens ${c.sheetNumber}${c.revision ? ` at Rev ${c.revision}` : ""}${c.state === "ok" ? "" : ` (${c.caption.at(-1)?.toLowerCase()})`}`}</title>
                <circle cx={g.circle.cx} cy={g.circle.cy} r={g.circle.r} fill={g.circle.fill} stroke={g.circle.dashed ? "#a61f1f" : "#26343d"} strokeWidth=".35" strokeDasharray={g.circle.dashed ? "1.2 1" : undefined} />
                <line x1={g.divider.x1} y1={g.divider.y1} x2={g.divider.x2} y2={g.divider.y2} stroke={g.circle.dashed ? "#a61f1f" : "#26343d"} strokeWidth=".25" />
                {g.texts.map((t, i) => (
                  <text key={i} x={t.x} y={t.y} fontSize={t.size} textAnchor="middle" fill={t.red ? "#a61f1f" : "#26343d"} style={{ pointerEvents: "none" }}>{t.text}</text>
                ))}
              </g>
            );
          })}
          <path d={`M8 ${h - 42} H${w - 8}`} stroke="#555" strokeWidth=".3" />
          <text x="14" y={h - 31} fontSize="4.5">
            {titleBlockField(titleBlock, "name").text}
            {titleBlockField(titleBlock, "name").truncated && <title>{drawingModel.name}</title>}
          </text>
          <text x="14" y={h - 24} fontSize="2.7">
            {titleBlockField(titleBlock, "address").text}
            {titleBlockField(titleBlock, "address").truncated && <title>{drawingModel.address}</title>}
          </text>
          <text x="14" y={h - 16} fontSize="2.7">
            {titleBlockField(titleBlock, "status").text}
          </text>
          <text x={w - 100} y={h - 31} fontSize="3.5">
            {titleBlockField(titleBlock, "number").text}
            {titleBlockField(titleBlock, "number").truncated && (
              <title>{titleBlockField(titleBlock, "number").full}</title>
            )}
          </text>
          <text x={w - 100} y={h - 24} fontSize="2.7">
            {titleBlockField(titleBlock, "modelRevision").text}
          </text>
          <g transform={`translate(${w - 18} ${h - 29}) rotate(${effectiveLayout.northAngle})`}>
            <path d="M0 8V-8M-2 -4L0 -8L2 -4" fill="none" stroke="#333" strokeWidth=".4" />
            <text x="-1" y="-10" fontSize="3">
              N
            </text>
          </g>
          <path
            d={`M${Math.min(w - 100, w - 14 - 5000 / Number(effectiveLayout.scale))} ${h - 14}h${5000 / Number(effectiveLayout.scale)}`}
            stroke="#333"
            strokeWidth=".7"
          />
          <text x={Math.min(w - 100, w - 14 - 5000 / Number(effectiveLayout.scale))} y={h - 10} fontSize="2.2">
            0 — 5 m / 1:{effectiveLayout.scale}
          </text>
          {inspectingSheet?.status === "superseded" && (
            <text
              className="arch-superseded-watermark"
              x={w / 2}
              y={h / 2}
              fill={`rgba(196, 48, 48, ${ISSUE_SUPERSEDED_WATERMARK_OPACITY})`}
              fontSize={Math.min(w, h) / 7}
              fontWeight="bold"
              letterSpacing="6"
              textAnchor="middle"
              dominantBaseline="middle"
              transform={`rotate(-25 ${w / 2} ${h / 2})`}
              style={{ pointerEvents: "none", userSelect: "none" }}
            >
              SUPERSEDED
            </text>
          )}
        </svg>}
        <p className="arch-note">
          {inspectingSheet ? "Read-only historical issue. Return to the live design to edit." : <>Drag a viewport to position it. Each viewport prints at its labelled scale; content
          outside its frame is clipped. Changing paper size fits frames to the paper and preserves their scales. Print the PDF at 100%, without fit-to-page. {DIMENSION_BASIS_NOTE}</>}
        </p>
      </div>
      {inspectingIssue && inspectingSheet ? <aside className="arch-inspector">
        <h2>Issued drawing</h2>
        <label>Historical sheet<select aria-label="Historical sheet" value={inspectingSheet.sheetId} onChange={e => setHistoricalSheetId(e.target.value)}>{inspectingIssue.sheets.map(sheet => <option key={sheet.sheetId} value={sheet.sheetId}>{sheet.number} - {sheet.name}</option>)}</select></label>
        <p>Revision {inspectingIssue.designRevision}</p><p>{inspectingSheet.status === "superseded" ? "Superseded" : "Current issued sheet"}</p>
        <p>North {effectiveLayout.northAngle}° · Scale 1:{effectiveLayout.scale}</p>
      </aside> : <aside className="arch-inspector">
        <h2>Drawing sheet</h2>
        <TextField key={active.id} label="Drawing sheet name" value={active.name} onCommit={name => change({ type: "rename", sheetId: active.id, name }, "Drawing sheet name saved.")} />
        <TextField
          label="Sheet number"
          value={p.sheet.number}
          onCommit={(n) =>
            update((q) => {
              q.sheet.number = n;
            })
          }
        />
        <TextField
          className="arch-revision-input"
          label="Drawing revision"
          value={p.designRevision}
          onCommit={(rev) => {
            onChange({ ...p, designRevision: rev.trim() || "A" });
          }}
        />
        <NumberField
          label="North rotation °"
          value={p.sheet.northAngle}
          onCommit={(n) =>
            update((q) => {
              q.sheet.northAngle = n;
            })
          }
        />
        <h3>Add a live viewport</h3>
        <select
          aria-label="New viewport projection"
          value={newView}
          onChange={(e) => setNewView(e.target.value as View)}
        >
          {["plan", "north", "south", "east", "west", "section", "schedule"].map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
        <select
          aria-label="New viewport level"
          value={newLevel}
          onChange={(e) => setNewLevel(e.target.value)}
        >
          {p.levels.map((l) => (
            <option value={l.id} key={l.id}>
              {l.name}
            </option>
          ))}
        </select>
        <button
          disabled={vs.length >= 4}
          title="Up to four live viewports per drawing sheet"
          onClick={() =>
            update((q) => {
              if (q.sheet.viewports.length === 1 && q.sheet.viewports[0].width === w - 24 && q.sheet.viewports[0].height === h - 62)
                q.sheet.viewports[0] = {
                  ...q.sheet.viewports[0],
                  width: (w - 36) / 2,
                  height: (h - 70) / 2,
                };
              q.sheet.viewports.push({
                id: uuid(),
                view: newView,
                levelId: newLevel,
                x: q.sheet.viewports.length % 2 === 0 ? 12 : w / 2,
                y: 12 + Math.floor(q.sheet.viewports.length / 2) * ((h - 70) / 2 + 8),
                width: w / 2 - 16,
                height: (h - 70) / 2,
                scale: p.sheet.scale,
              });
            })
          }
        >
          Add viewport
        </button>
        {v && (
          <>
            <h3>Selected viewport</h3>
            <select
              aria-label="Viewport scale"
              value={v.scale}
              onChange={(e) =>
                update((q) => {
                  q.sheet.viewports.find((a) => a.id === v.id)!.scale = e.target.value as "50";
                })
              }
            >
              {["50", "100", "200"].map((s) => (
                <option value={s} key={s}>
                  1:{s}
                </option>
              ))}
            </select>
            {(["x", "y", "width", "height"] as const).map((key) => (
              <NumberField
                key={key}
                label={key + " / paper mm"}
                value={v[key]}
                onCommit={(n) =>
                  update((q) => {
                    q.sheet.viewports.find((a) => a.id === v.id)![key] = n;
                  })
                }
              />
            ))}
            <button
              onClick={() =>
                update((q) => {
                  q.sheet.viewports = q.sheet.viewports.filter((a) => a.id !== v.id);
                })
              }
            >
              Remove viewport
            </button>
          </>
        )}
      </aside>}
    </fieldset>
  );
}
