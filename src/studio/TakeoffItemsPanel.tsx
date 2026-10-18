import { useEffect, useMemo, useState } from "react";
import { TakeoffItemsView } from "./TakeoffItemsView";
import { computeTakeoffTotals, listTakeoffMeasurements, takeoffEvidenceCsv, takeoffItemsCsv, TAKEOFF_EVIDENCE_CSV_FILENAME } from "./takeoffItems.ts";
import { useStudio } from "./store";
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
  const clearError = useStudio(state => state.clearTakeoffItemError);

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
  const drawingName = document?.name ?? job.name;
  const activeSource: ActiveSourceIdentity = {
    projectId: activePlanProjectId,
    documentId: binary?.documentId ?? null,
    sourceSha256: binary?.sha256 ?? null,
    ready: sourceReady && !projectWriteStale && !persistenceRecoveryBlocked,
  };
  const sourceLinks = useMemo(() => {
    const links = new Map<string, TakeoffSourceTarget>();
    for (const measurement of measurements) {
      const target = resolveTakeoffSourceTarget(job, measurement, activeSource);
      if (target) links.set(takeoffSourceKey(measurement.entityType, measurement.entityId), target);
    }
    return links;
  }, [job, measurements, activeSource.projectId, activeSource.documentId, activeSource.sourceSha256, activeSource.ready]);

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
    const blob = new Blob([takeoffItemsCsv(totals, drawingName)], { type: "text/csv;charset=utf-8" });
    const link = window.document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `takeoff-items-${safeFileName(drawingName)}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }

  function exportEvidenceCsv() {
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
    const currentLinks = new Map<string, TakeoffSourceTarget>();
    for (const measurement of currentMeasurements) {
      const target = resolveTakeoffSourceTarget(currentJob, measurement, currentSource);
      if (target) currentLinks.set(takeoffSourceKey(measurement.entityType, measurement.entityId), target);
    }

    const csv = takeoffEvidenceCsv(currentTotals, {
      measurements: currentMeasurements,
      sourceLinks: currentLinks,
    });
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const link = window.document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = TAKEOFF_EVIDENCE_CSV_FILENAME;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }

  return (
    <TakeoffItemsView
      items={job.takeoffItems ?? []}
      totals={totals}
      measurements={measurements}
      sourceLinks={sourceLinks}
      drawingName={drawingName}
      sourceNavigationStatus={sourceNavigationStatus}
      error={error}
      onAdd={(draft) => { addTakeoffItem(draft); }}
      onUpdate={(id, patch) => { updateTakeoffItem(id, patch); }}
      onRemove={(id) => { removeTakeoffItem(id); }}
      onAssign={(entityType, entityId, itemId) => { assignTakeoffItem(entityType, entityId, itemId); }}
      onOpenSource={openSource}
      onExport={exportCsv}
      onExportEvidence={exportEvidenceCsv}
      onDismissError={clearError}
    />
  );
}
