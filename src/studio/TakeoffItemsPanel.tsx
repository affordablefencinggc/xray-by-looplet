import { useMemo } from "react";
import { TakeoffItemsView } from "./TakeoffItemsView";
import { computeTakeoffTotals, listTakeoffMeasurements, takeoffItemsCsv } from "./takeoffItems.ts";
import { useStudio } from "./store";

function safeFileName(name: string): string {
  return name.replace(/\.[^.]+$/, "").replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "drawing";
}

/**
 * Named takeoff items for the active drawing. Binds the pure view to the store;
 * the quantities and the rules for what counts live in takeoffItems.ts.
 */
export function TakeoffItemsPanel() {
  const job = useStudio(state => state.job);
  const binary = useStudio(state => state.activePlanBinary);
  const activePlanProjectId = useStudio(state => state.activePlanProjectId);
  const assetReadiness = useStudio(state => state.assetReadiness);
  const error = useStudio(state => state.takeoffItemError);
  const addTakeoffItem = useStudio(state => state.addTakeoffItem);
  const updateTakeoffItem = useStudio(state => state.updateTakeoffItem);
  const removeTakeoffItem = useStudio(state => state.removeTakeoffItem);
  const assignTakeoffItem = useStudio(state => state.assignTakeoffItem);
  const clearError = useStudio(state => state.clearTakeoffItemError);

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

  function exportCsv() {
    const blob = new Blob([takeoffItemsCsv(totals, drawingName)], { type: "text/csv;charset=utf-8" });
    const link = window.document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `takeoff-items-${safeFileName(drawingName)}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }

  return (
    <TakeoffItemsView
      items={job.takeoffItems ?? []}
      totals={totals}
      measurements={measurements}
      drawingName={drawingName}
      error={error}
      onAdd={(draft) => { addTakeoffItem(draft); }}
      onUpdate={(id, patch) => { updateTakeoffItem(id, patch); }}
      onRemove={(id) => { removeTakeoffItem(id); }}
      onAssign={(entityType, entityId, itemId) => { assignTakeoffItem(entityType, entityId, itemId); }}
      onExport={exportCsv}
      onDismissError={clearError}
    />
  );
}
