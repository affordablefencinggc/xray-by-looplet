import type { PlanBinary } from "./documentContract.ts";
import { pdfTooBigForTracingText } from "./liveWireframe.ts";

type FloorLabDocument = {
  id: string;
  name: string;
  source: string;
  kind: string;
  pageCount: number | null;
  sha256: string | null;
};

export type FloorLabState = {
  job: { id: string; activeDocumentId: string | null; documents: FloorLabDocument[] };
  activePlanProjectId: string | null;
  activePlanBinary: PlanBinary | null;
  sheet: number;
  persistenceHydrated: boolean;
  hydrationStatus: "idle" | "loading" | "ready" | "error";
  persistenceRecoveryBlocked: boolean;
  projectWriteStale: boolean;
  assetReadiness: { document: { state: string } };
};

export type FloorLabBinding = {
  projectId: string;
  documentId: string;
  sourceSha256: string;
  sourceName: string;
  page: number;
  pageCount: number;
  key: string;
  binary: PlanBinary;
};

export type FloorLabSourceState =
  | { status: "restoring"; message: string }
  | { status: "unavailable"; message: string }
  | { status: "unsupported"; message: string }
  | { status: "ready"; binding: FloorLabBinding };

/** Bind Floor Lab to the hydrated, exact source drawing in the active project. */
export function resolveFloorLabSource(state: FloorLabState): FloorLabSourceState {
  if (!state.persistenceHydrated || state.hydrationStatus === "idle" || state.hydrationStatus === "loading")
    return { status: "restoring", message: "Restoring the active project and its source drawing…" };
  if (state.hydrationStatus !== "ready" || state.persistenceRecoveryBlocked)
    return { status: "unavailable", message: "Project recovery needs attention before its drawing can be shown here." };
  if (state.projectWriteStale)
    return { status: "unavailable", message: "This project changed in another view. Return to X-Ray and reload the current project before opening Floor Lab." };

  const document = state.job.documents.find((item) => item.id === state.job.activeDocumentId);
  if (!document || document.source === "sample")
    return { status: "unavailable", message: "Open a drawing in the current project to generate its Floor Lab model." };
  const binary = state.activePlanBinary;
  if (
    !document.sha256 ||
    state.activePlanProjectId !== state.job.id ||
    binary?.documentId !== document.id ||
    binary.sha256 !== document.sha256 ||
    state.assetReadiness.document.state !== "ready"
  )
    return { status: "unavailable", message: "The active project’s exact source drawing is not ready. No other project model will be substituted." };
  if (document.kind !== "pdf" || binary.kind !== "pdf")
    return { status: "unsupported", message: "Automatic 3D tracing in Floor Lab currently supports PDF drawings. The active source remains selected; no sample model was substituted." };
  if (binary.sizeBytes < 1 || binary.bytes.byteLength !== binary.sizeBytes)
    return { status: "unavailable", message: "The active drawing bytes do not match their verified size. Reopen the source in X-Ray before generating a model." };
  if (binary.sizeBytes > 30 * 1024 * 1024)
    return { status: "unsupported", message: `${pdfTooBigForTracingText(binary.sizeBytes)} The active source remains selected; no sample model was substituted.` };

  const pageCount = document.pageCount;
  const page = state.sheet + 1;
  if (!pageCount || page > 2000 || page > pageCount)
    return { status: "unsupported", message: "Select a supported PDF sheet in X-Ray before generating its Floor Lab model." };

  return {
    status: "ready",
    binding: {
      projectId: state.job.id,
      documentId: document.id,
      sourceSha256: document.sha256,
      sourceName: document.name,
      page,
      pageCount,
      key: `${state.job.id}\u0000${document.id}\u0000${document.sha256}\u0000${page}`,
      binary,
    },
  };
}

export function sameFloorLabBinding(left: FloorLabBinding, right: FloorLabBinding): boolean {
  return left.key === right.key && left.binary === right.binary;
}

/**
 * A Floor Lab view only becomes renderable after the route has admitted the
 * exact binding it is currently resolving. During a project, drawing, or sheet
 * switch the previous admission must not keep its scene on screen.
 */
export function floorLabBindingForRender(
  activeBinding: FloorLabBinding | null,
  admittedBinding: FloorLabBinding | null,
): FloorLabBinding | null {
  if (!activeBinding || !admittedBinding) return null;
  return sameFloorLabBinding(activeBinding, admittedBinding) ? activeBinding : null;
}
