import type { FencingJob } from "./domain.ts";
import type { PlanBinary } from "./documentContract.ts";

/** Synthetic loaded-byte state for store tests; production loading verifies the stored bytes and hash. */
export function verifiedPlanRuntime(job: FencingJob) {
  const document = job.documents.find((entry) => entry.id === job.activeDocumentId);
  if (!document || document.source === "sample" || !document.sha256) {
    return {
      activePlanBinary: null,
      activePlanProjectId: null,
      assetReadiness: { document: { state: "missing" as const, message: null }, photos: {} },
    };
  }
  const kind = document.kind as PlanBinary["kind"];
  return {
    activePlanBinary: {
      documentId: document.id,
      name: document.name,
      kind,
      mimeType: kind === "pdf" ? "application/pdf" : "application/octet-stream",
      sizeBytes: 1,
      sha256: document.sha256,
      bytes: Uint8Array.of(0),
    },
    activePlanProjectId: job.id,
    assetReadiness: { document: { state: "ready" as const, message: null }, photos: {} },
  };
}
