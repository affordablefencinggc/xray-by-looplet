import { useEffect, useMemo, useState } from "react";
import { TakeoffItemsView } from "./TakeoffItemsView";
import { computeTakeoffTotals, listTakeoffMeasurements, takeoffEvidenceTable, takeoffItemsCsv, takeoffItemsTable, TAKEOFF_EVIDENCE_CSV_FILENAME, TAKEOFF_EVIDENCE_XLSX_FILENAME } from "./takeoffItems.ts";
import { useStudio } from "./store";
import { useSourceModelParts } from "./SourceModelPartsContext.tsx";
import type { ModelPartAssociationDisplay } from "./TakeoffItemsView";
import type { TakeoffMeasurement } from "./takeoffItems.ts";
import type { SourceModelPartOption } from "./SourceModelPartsContext.tsx";
import { tableCsv } from "./tabular.ts";
import { tableXlsx, takeoffWorkbookXlsx, XLSX_MIME } from "./tabularXlsx.ts";
import { getModelPartAssociationState, modelPartExportReferences } from "./takeoffModelPartAssociation.ts";
import { itemAreaBases } from "./takeoffAreaBasis.ts";
import {
  auditPdfTitleBlocks,
  compareMeasuredAreaToPrinted,
  type PrintedAreaComparison,
  type TitleBlockAreaEntry,
} from "./drawingTitleBlockAudit.ts";
import { WORKSHEET_PLACE, classificationFor, classificationReport, classificationTree, itemClassificationState, classificationCells, orderedTree, readClassificationHierarchy, type ClassificationRead } from "./takeoffClassification.ts";
import "./takeoffClassification.css";
import "./takeoffAreaBasis.css";
import { industryDraftKey } from "./industries/draftStorage.ts";
import { previewBulkClassify } from "./takeoffBulk.ts";
import { previewBulkAssignCounted } from "./takeoffBulkCounted.ts";
import { groupBreakdown, groupNames, previewReclassify } from "./takeoffTrades.ts";
import type { TakeoffCsvClassification } from "./takeoffItems.ts";
import type { TakeoffItem } from "./domain.ts";
import type { ScaleZone } from "./scaleZones.ts";
import { calibrationLineageForSheet, sourceDrawingRevisionContext } from "./calibrationRevision.ts";
import { EXPORT_LOGGED_EVENT, EXPORT_NOT_LOGGED_EVENT, EXPORT_NOT_LOGGED_NOTE, logExport } from "./exportLogBrowser.ts";
import {
  resolveTakeoffSourceTarget,
  sameTakeoffSourceTarget,
  takeoffSourceKey,
  type ActiveSourceIdentity,
  type TakeoffSourceTarget,
} from "./takeoffSourceLink.ts";

function safeFileName(name: string): string {
  return name.replace(/\.[^.]+$/, "").replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "drawing";
}
/**
 * Named takeoff items for the active drawing. Binds the pure view to the store;
 * the quantities and the rules for what counts live in takeoffItems.ts.
 */
export function TakeoffItemsPanel() {
  const [sourceNavigationStatus, setSourceNavigationStatus] = useState("");
  const [exportNote, setExportNote] = useState("");
  useEffect(() => {
    const notLogged = () => setExportNote(EXPORT_NOT_LOGGED_NOTE), logged = () => setExportNote("");
    window.addEventListener(EXPORT_NOT_LOGGED_EVENT, notLogged); window.addEventListener(EXPORT_LOGGED_EVENT, logged);
    return () => { window.removeEventListener(EXPORT_NOT_LOGGED_EVENT, notLogged); window.removeEventListener(EXPORT_LOGGED_EVENT, logged); };
  }, []);
  const [pendingSourceFocus, setPendingSourceFocus] = useState<{ requestId: string; page: number } | null>(null);
  const job = useStudio(state => state.job);
  const binary = useStudio(state => state.activePlanBinary);
  const activePlanProjectId = useStudio(state => state.activePlanProjectId);
  const assetReadiness = useStudio(state => state.assetReadiness);
  const projectWriteStale = useStudio(state => state.projectWriteStale);
  const persistenceRecoveryBlocked = useStudio(state => state.persistenceRecoveryBlocked);
  const sourceFocusOutcome = useStudio(state => state.sourceFocusOutcome);
  const error = useStudio(state => state.takeoffItemError);
  const addTakeoffItem = useStudio(state => state.addTakeoffItem);
  const updateTakeoffItem = useStudio(state => state.updateTakeoffItem);
  const removeTakeoffItem = useStudio(state => state.removeTakeoffItem);
  const assignTakeoffItem = useStudio(state => state.assignTakeoffItem);
  const bulkAssignTakeoff = useStudio(state => state.bulkAssignTakeoff);
  const bulkClassifyTakeoffItems = useStudio(state => state.bulkClassifyTakeoffItems);
  const reclassifyTakeoffItems = useStudio(state => state.reclassifyTakeoffItems);
  const undoTrace = useStudio(state => state.undoTrace);
  // T-14: the last step is offered for undo here when it was a takeoff change; Ctrl+Z and the Trace details Undo do the same.
  const lastStep = useStudio(state => state.traceUndoStack.at(-1));
  const takeoffUndo = lastStep?.command.type === "takeoff-change" ? { summary: lastStep.command.summary } : null;
  const reviewTakeoffOverlap = useStudio(state => state.reviewTakeoffOverlap);
  const clearError = useStudio(state => state.clearTakeoffItemError);
  const associateTakeoffModelPart = useStudio(state => state.associateTakeoffModelPart);
  const removeTakeoffModelPartAssociation = useStudio(state => state.removeTakeoffModelPartAssociation);
  const sourceModel = useSourceModelParts().current;
  // T-15: the hierarchy is read from the project's Quantity classification worksheet, never copied. It is read again when this
  // screen opens, when the window regains focus and when the estimator asks, so edits made in the worksheet show up here.
  const [classificationTick, setClassificationTick] = useState(0);
  useEffect(() => {
    const refresh = () => setClassificationTick((tick) => tick + 1);
    const visible = () => { if (window.document.visibilityState === "visible") refresh(); };
    window.addEventListener("focus", refresh); window.document.addEventListener("visibilitychange", visible);
    return () => { window.removeEventListener("focus", refresh); window.document.removeEventListener("visibilitychange", visible); };
  }, []);
  const classificationRead = useMemo<ClassificationRead>(() => {
    try { return readClassificationHierarchy(window.localStorage.getItem(industryDraftKey(job.id)), job.id); }
    catch { return { state: "error", message: "The classification worksheet could not be read in this browser." }; }
  }, [job.id, classificationTick]);
  const classificationNodes = useMemo(() => classificationRead.state === "ready" ? classificationTree(classificationRead.hierarchy.nodes) : null,
    [classificationRead]);

  useEffect(() => {
    if (!pendingSourceFocus || sourceFocusOutcome?.requestId !== pendingSourceFocus.requestId) return;
    setSourceNavigationStatus(sourceFocusOutcome.result === "focused"
      ? `Showing source region on page ${pendingSourceFocus.page} · current revision verified.`
      : "The source region could not be reopened because the drawing or page is no longer available.");
    setPendingSourceFocus(null);
  }, [pendingSourceFocus, sourceFocusOutcome]);

  const document = job.documents.find(item => item.id === job.activeDocumentId) ?? null;
  // The same readiness the area measurement demands: the stored bytes are the verified original.
  const sourceReady = Boolean(
    document && document.source !== "sample" && document.sha256 &&
    activePlanProjectId === job.id && binary?.documentId === document.id &&
    binary.sha256 === document.sha256 && assetReadiness.document.state === "ready",
  );
  const measurements = useMemo(() => listTakeoffMeasurements(job, { sourceReady }), [job, sourceReady]);
  const totals = useMemo(() => computeTakeoffTotals(job, measurements), [job, measurements]);
  const classification = useMemo(() => classificationReport(totals, classificationNodes), [totals, classificationNodes]);
  // T-06: totals by trade and by work package, from the same item totals (overlap holds and exclusions already applied).
  const groupBreakdowns = useMemo(() => ({ trade: groupBreakdown(totals, "trade"), workPackage: groupBreakdown(totals, "workPackage") }), [totals]);
  // T-05: what each area item's counted areas rest on, from the same totals (overlap holds and exclusions already applied).
  const areaBases = useMemo(() => itemAreaBases(totals, measurements), [totals, measurements]);
  // #209: Read printed floor / deck / roof areas from the active PDF drawing set to cross-check measured areas.
  const [printedTitleAreas, setPrintedTitleAreas] = useState<{ sha256: string; areas: TitleBlockAreaEntry[] } | null>(null);
  useEffect(() => {
    if (!binary || binary.kind !== "pdf" || !binary.sha256 || !binary.bytes?.length) return;
    if (printedTitleAreas?.sha256 === binary.sha256) return;
    let cancelled = false;
    auditPdfTitleBlocks(binary.bytes)
      .then((res) => {
        if (!cancelled) setPrintedTitleAreas({ sha256: binary.sha256, areas: res.areas });
      })
      .catch(() => {
        if (!cancelled) setPrintedTitleAreas({ sha256: binary.sha256, areas: [] });
      });
    return () => { cancelled = true; };
  }, [binary, printedTitleAreas?.sha256]);
  const printedAreaChecks = useMemo(() => {
    const map = new Map<string, PrintedAreaComparison>();
    if (!binary?.sha256 || printedTitleAreas?.sha256 !== binary.sha256 || printedTitleAreas.areas.length === 0) return map;
    for (const total of totals.items) {
      if (total.item.kind !== "area" || !(total.quantity > 0)) continue;
      const firstSheet = total.bySheet[0]?.sheet;
      const cmp = compareMeasuredAreaToPrinted(
        total.item.name,
        total.quantity,
        printedTitleAreas.areas,
        firstSheet !== undefined ? firstSheet + 1 : undefined,
      );
      if (cmp) map.set(total.item.id, cmp);
    }
    return map;
  }, [binary?.sha256, printedTitleAreas, totals.items]);
  const itemGroupNames = useMemo(() => ({ trade: groupNames(job.takeoffItems ?? [], "trade"), workPackage: groupNames(job.takeoffItems ?? [], "workPackage") }), [job.takeoffItems]);
  const classificationOptions = useMemo(() => classificationNodes ? orderedTree(classificationNodes) : [], [classificationNodes]);
  const classificationStates = useMemo(() => new Map(classification.items.map((state) => [state.itemId, state])), [classification]);
  /** CSV cells for an item; only when the project has a hierarchy, so earlier exports keep their exact columns. */
  const csvClassification = (items: readonly TakeoffItem[]): TakeoffCsvClassification | undefined => classificationNodes ? (itemId) => {
    const item = itemId ? items.find((candidate) => candidate.id === itemId) : undefined;
    return classificationCells(item ? itemClassificationState(item, classificationNodes) : null);
  } : undefined;
  function bulkClassify(itemIds: string[], nodeKey: string | null): boolean {
    if (classificationRead.state !== "ready" || !classificationNodes) return false;
    try {
      const value = nodeKey === null ? null : classificationFor(classificationNodes, classificationRead.hierarchy, nodeKey, new Date().toISOString());
      return bulkClassifyTakeoffItems(itemIds, value);
    } catch (cause) { useStudio.setState({ takeoffItemError: cause instanceof Error ? cause.message : "That classification could not be used." }); return false; }
  }
  function classify(itemId: string, nodeKey: string | null) {
    if (classificationRead.state !== "ready" || !classificationNodes) return;
    try {
      const value = nodeKey === null ? null : classificationFor(classificationNodes, classificationRead.hierarchy, nodeKey, new Date().toISOString());
      updateTakeoffItem(itemId, { classification: value });
    } catch (cause) { useStudio.setState({ takeoffItemError: cause instanceof Error ? cause.message : "That classification could not be used." }); }
  }
  const calibrationLineages = useMemo(() => new Map(
    [...new Set(measurements.map((measurement) => measurement.sheet))]
      .map((sheet) => [sheet, calibrationLineageForSheet(job, sheet)] as const),
  ), [job, measurements]);
  const scaleZones = useMemo(() => {
    const map = new Map<number, readonly ScaleZone[]>();
    for (const cal of job.calibrations) {
      if (cal.scaleZones?.length) map.set(cal.sheet, cal.scaleZones);
    }
    return map;
  }, [job.calibrations]);
  const drawingName = document?.name ?? job.name;
  const activeSource = useMemo<ActiveSourceIdentity>(() => ({
    projectId: activePlanProjectId,
    documentId: binary?.documentId ?? null,
    sourceSha256: binary?.sha256 ?? null,
    ready: sourceReady && !projectWriteStale && !persistenceRecoveryBlocked,
  }), [activePlanProjectId, binary?.documentId, binary?.sha256, sourceReady, projectWriteStale, persistenceRecoveryBlocked]);
  const sourceLinks = useMemo(() => {
    const links = new Map<string, TakeoffSourceTarget>();
    for (const measurement of measurements) {
      const target = resolveTakeoffSourceTarget(job, measurement, activeSource);
      if (target) links.set(takeoffSourceKey(measurement.entityType, measurement.entityId), target);
    }
    return links;
  }, [job, measurements, activeSource]);
  const modelPartAssociations = useMemo(() => {
    const links = new Map<string, ModelPartAssociationDisplay[]>();
    for (const association of job.takeoffModelPartAssociations ?? []) {
      const state = getModelPartAssociationState(
        association,
        sourceModel,
        {
          projectId: job.id,
          documentId: document?.id ?? null,
          sourceSha256: document?.sha256 ?? null,
          ready: activeSource.ready,
        },
      );
      const key = takeoffSourceKey(association.entityType, association.entityId);
      links.set(key, [...(links.get(key) ?? []), {
        id: association.id,
        modelPartId: association.modelPartId,
        modelPartLabel: association.modelPartLabel,
        modelPartType: association.modelPartType,
        modelKind: association.modelKind,
        state,
      }]);
    }
    return links;
  }, [job.id, job.takeoffModelPartAssociations, document?.id, document?.sha256, activeSource.ready, sourceModel]);

  function openSource(target: TakeoffSourceTarget) {
    const state = useStudio.getState();
    const currentDocument = state.job.documents.find(item => item.id === state.job.activeDocumentId) ?? null;
    const currentSource: ActiveSourceIdentity = {
      projectId: state.activePlanProjectId,
      documentId: state.activePlanBinary?.documentId ?? null,
      sourceSha256: state.activePlanBinary?.sha256 ?? null,
      ready: Boolean(
        currentDocument && currentDocument.source !== "sample" && currentDocument.sha256 &&
        state.activePlanProjectId === state.job.id && state.activePlanBinary?.documentId === currentDocument.id &&
        state.activePlanBinary.sha256 === currentDocument.sha256 && state.assetReadiness.document.state === "ready" &&
        !state.persistenceRecoveryBlocked && !state.projectWriteStale,
      ),
    };
    const fresh = resolveTakeoffSourceTarget(state.job, target, currentSource);
    if (!fresh || !sameTakeoffSourceTarget(target, fresh)) {
      setSourceNavigationStatus("This source link is stale or no longer matches the active project. Reopen the current drawing and review the measurement.");
      return;
    }

    state.setTool("none");
    state.setSheet(fresh.sheet);
    if (fresh.entityType === "run") state.selectRun(fresh.entityId);
    else if (fresh.entityType === "gate") state.selectGate(fresh.entityId);
    else if (fresh.entityType === "area" || fresh.entityType === "perimeter") state.selectSourceArea(fresh.entityId);
    else if (fresh.entityType === "marker") state.selectMarker(fresh.entityId);
    else {
      state.clearSelection();
      state.toggleMultiSelect(fresh.entityId);
    }
    const requestId = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`;
    setPendingSourceFocus({ requestId, page: fresh.sheet + 1 });
    setSourceNavigationStatus(`Opening source region on page ${fresh.sheet + 1}…`);
    state.requestSourceFocus({ ...fresh, requestId });
    window.requestAnimationFrame(() => {
      window.document.querySelector(".measure-document-preview")?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  function exportCsv() {
    // #148: Export one total row per item + unassigned rows (tagged with RowType) so summing Quantity never double-counts.
    const csv = takeoffItemsCsv(totals, drawingName, csvClassification(job.takeoffItems ?? []), { rowMode: "totals-only" });
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" });
    const link = window.document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `takeoff-items-${safeFileName(drawingName)}.csv`;
    link.click();
    logExport("takeoff-summary-csv", job.id, link.download, job.revision, csv);
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }

  function exportPerSheetCsv() {
    // #148: Separate per-sheet breakdown CSV (RowType = "item-sheet" | "unassigned") with no "all" total rows.
    const csv = takeoffItemsCsv(totals, drawingName, csvClassification(job.takeoffItems ?? []), { rowMode: "by-sheet" });
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" });
    const link = window.document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `takeoff-items-by-sheet-${safeFileName(drawingName)}.csv`;
    link.click();
    logExport("takeoff-summary-csv", job.id, link.download, job.revision, csv);
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }

  function exportXlsx() {
    const bytes = takeoffWorkbookXlsx(totals, drawingName, {
      classification: csvClassification(job.takeoffItems ?? []),
      measurements,
    });
    const blob = new Blob([new Uint8Array(bytes).buffer], { type: XLSX_MIME });
    const link = window.document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `takeoff-items-${safeFileName(drawingName)}.xlsx`;
    link.click();
    logExport("takeoff-summary-xlsx", job.id, link.download, job.revision, new Uint8Array(bytes).buffer as ArrayBuffer);
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }

  function currentEvidenceTable() {
    const state = useStudio.getState();
    const currentJob = state.job;
    const currentDocument = currentJob.documents.find(item => item.id === currentJob.activeDocumentId) ?? null;
    const currentBinary = state.activePlanBinary;
    const currentSourceReady = Boolean(
      currentDocument && currentDocument.source !== "sample" && currentDocument.sha256 &&
      state.activePlanProjectId === currentJob.id && currentBinary?.documentId === currentDocument.id &&
      currentBinary.sha256 === currentDocument.sha256 && state.assetReadiness.document.state === "ready",
    );
    const currentMeasurements = listTakeoffMeasurements(currentJob, { sourceReady: currentSourceReady });
    const currentTotals = computeTakeoffTotals(currentJob, currentMeasurements);
    const currentSource: ActiveSourceIdentity = {
      projectId: state.activePlanProjectId,
      documentId: currentBinary?.documentId ?? null,
      sourceSha256: currentBinary?.sha256 ?? null,
      ready: currentSourceReady && !state.projectWriteStale && !state.persistenceRecoveryBlocked,
    };
    const currentModel = sourceModel;
    const currentLinks = new Map<string, TakeoffSourceTarget>();
    for (const measurement of currentMeasurements) {
      const target = resolveTakeoffSourceTarget(currentJob, measurement, currentSource);
      if (target) currentLinks.set(takeoffSourceKey(measurement.entityType, measurement.entityId), target);
    }
    const currentModelSource = {
      projectId: currentJob.id,
      documentId: currentDocument?.id ?? null,
      sourceSha256: currentDocument?.sha256 ?? null,
      ready: currentSource.ready,
    };
    const relatedParts = modelPartExportReferences(
      currentJob.takeoffModelPartAssociations ?? [], currentMeasurements, currentModel, currentModelSource,
    );

    const revisionContext = sourceDrawingRevisionContext(currentJob, currentDocument?.id ?? null);
    const drawingIdentity = currentDocument
      ? {
          name: currentDocument.name,
          drawingNumber: revisionContext.drawingNumber,
          sha256: currentDocument.sha256 ?? null,
        }
      : null;

    return takeoffEvidenceTable(currentTotals, {
      measurements: currentMeasurements,
      sourceLinks: currentLinks,
      relatedParts,
      classification: csvClassification(currentJob.takeoffItems ?? []),
      drawingIdentity,
    });
  }

  function exportEvidenceCsv() {
    const currentJob = useStudio.getState().job;
    const csv = tableCsv(currentEvidenceTable());
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" });
    const link = window.document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = TAKEOFF_EVIDENCE_CSV_FILENAME;
    link.click();
    logExport("takeoff-evidence-csv", currentJob.id, TAKEOFF_EVIDENCE_CSV_FILENAME, currentJob.revision, csv);
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }

  function exportEvidenceXlsx() {
    const state = useStudio.getState();
    const currentJob = state.job;
    const bytes = tableXlsx([{ name: "Takeoff evidence", table: currentEvidenceTable() }]);
    const blob = new Blob([new Uint8Array(bytes).buffer], { type: XLSX_MIME });
    const link = window.document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = TAKEOFF_EVIDENCE_XLSX_FILENAME;
    link.click();
    logExport("takeoff-evidence-xlsx", currentJob.id, link.download, currentJob.revision, new Uint8Array(bytes).buffer as ArrayBuffer);
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }

  function associateModelPart(measurement: TakeoffMeasurement, part: SourceModelPartOption) {
    if (!sourceModel) return;
    const linked = associateTakeoffModelPart({
      projectId: sourceModel.projectId,
      documentId: sourceModel.documentId,
      sourceSha256: sourceModel.sourceSha256,
      modelFingerprint: sourceModel.fingerprint,
      modelKind: sourceModel.kind,
      entityType: measurement.entityType,
      entityId: measurement.entityId,
      modelPartId: part.id,
      modelPartLabel: part.label,
      modelPartType: part.type,
      modelPartPage: part.page,
    });
    if (linked) setSourceNavigationStatus("Model part linked to this measurement. The measured quantity and its origin were not changed.");
  }

  return (
    <TakeoffItemsView
      items={job.takeoffItems ?? []}
      totals={totals}
      measurements={measurements}
      calibrationLineages={calibrationLineages}
      scaleZones={scaleZones}
      sourceLinks={sourceLinks}
      modelParts={sourceModel?.parts ?? []}
      sourceModel={sourceModel}
      modelPartAssociations={modelPartAssociations}
      drawingName={drawingName}
      sourceNavigationStatus={sourceNavigationStatus}
      exportNote={exportNote}
      error={error}
      onAdd={(draft) => addTakeoffItem(draft) !== null}
      onUpdate={(id, patch) => { updateTakeoffItem(id, patch); }}
      classificationRead={classificationRead}
      classificationOptions={classificationOptions}
      classificationStates={classificationStates}
      classificationPlace={WORKSHEET_PLACE}
      classification={classification}
      onClassify={classify}
      onRefreshClassification={() => setClassificationTick((tick) => tick + 1)}
      previewBulkAssign={(targets, itemId) => previewBulkAssignCounted({ job, measurements, totals, sourceReady }, targets, itemId)}
      onBulkAssign={(targets, itemId) => bulkAssignTakeoff(targets, itemId)}
      previewBulkClassify={(itemIds, nodeKey) => previewBulkClassify(job.takeoffItems ?? [], itemIds,
        nodeKey && classificationNodes?.get(nodeKey) ? { nodeKey, path: classificationNodes.get(nodeKey)!.path } : null)}
      onBulkClassify={bulkClassify}
      groupBreakdowns={groupBreakdowns}
      groupNames={itemGroupNames}
      areaBases={areaBases}
      printedAreaChecks={printedAreaChecks}
      previewReclassify={(itemIds, change) => previewReclassify(totals, itemIds, change)}
      onReclassify={reclassifyTakeoffItems}
      takeoffUndo={takeoffUndo}
      onUndoTakeoff={undoTrace}
      onRemove={(id) => { removeTakeoffItem(id); }}
      onAssign={(entityType, entityId, itemId) => { assignTakeoffItem(entityType, entityId, itemId); }}
      onReviewOverlap={(pairId, decision) => { reviewTakeoffOverlap(pairId, decision); }}
      onOpenSource={openSource}
      onAssociateModelPart={associateModelPart}
      onRemoveModelPartAssociation={(id) => { removeTakeoffModelPartAssociation(id, job.id); }}
      onOpenModel={() => useStudio.getState().setPane("model")}
      onExport={exportCsv}
      onExportBySheet={exportPerSheetCsv}
      onExportXlsx={exportXlsx}
      onExportEvidence={exportEvidenceCsv}
      onExportEvidenceXlsx={exportEvidenceXlsx}
      onDismissError={clearError}
    />
  );
}
