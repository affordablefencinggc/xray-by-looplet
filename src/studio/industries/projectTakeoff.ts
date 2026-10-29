import type { FencingJob } from "../domain.ts";
import { computeTakeoffTotals, listTakeoffMeasurements } from "../takeoffItems.ts";
import type { ProjectTakeoff } from "./projectRecords.ts";

/** The store fields that decide whether the active drawing's measurements may be counted. */
export type TakeoffSourceState = {
  persistenceHydrated: boolean;
  job: Pick<FencingJob, "id" | "documents" | "activeDocumentId">;
  activePlanProjectId: string | null;
  activePlanBinary: { documentId: string; sha256: string } | null;
  assetReadiness: { document: { state: string } };
};

/** The same check the Takeoff screen makes before it counts a measurement: the active drawing is an imported
 * file (not a sample) whose original bytes are open and match its recorded fingerprint. */
export function takeoffSourceReady(state: TakeoffSourceState): boolean {
  const document = state.job.documents.find((entry) => entry.id === state.job.activeDocumentId);
  return Boolean(
    state.persistenceHydrated && document && document.source !== "sample" && document.sha256 &&
    state.activePlanProjectId === state.job.id &&
    state.activePlanBinary?.documentId === document.id &&
    state.activePlanBinary.sha256 === document.sha256 &&
    state.assetReadiness.document.state === "ready",
  );
}

/** The project's takeoff items with what each measures now, counted exactly as the Takeoff screen counts them. */
export function industryProjectTakeoffFrom(job: FencingJob, sourceReady: boolean): ProjectTakeoff {
  const document = job.documents.find((entry) => entry.id === job.activeDocumentId) ?? null;
  const unavailableReason = !document
    ? "No source drawing is active, so nothing is measured."
    : document.source === "sample"
      ? "The active drawing is a sample; its illustrative measurements are not counted."
      : !sourceReady
        ? "Open and verify the active source drawing before its measurements count."
        : null;
  const totals = computeTakeoffTotals(job, listTakeoffMeasurements(job, { sourceReady }));
  return {
    documentId: document?.id ?? null,
    documentName: document?.name ?? null,
    unavailableReason,
    items: totals.items.map((total) => ({
      itemId: total.item.id,
      name: total.item.name,
      unit: total.unit,
      measuredQty: total.quantity,
      countedMeasurements: total.countedMeasurements,
      notCounted: total.uncounted + total.overlapHeld,
    })),
  };
}
