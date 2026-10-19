import type { PresentationModel } from "./sourceModel.ts";

export type FloorConstructionStageId = "foundation" | "source-trace" | "wall-framing";

export type FloorConstructionStage = {
  id: FloorConstructionStageId;
  title: string;
  description: string;
  modelKind: "trace" | "framing";
  contextPartIds: string[];
  stepPartIds: string[];
  state: "unresolved" | "ready" | "waiting";
};

function assertUniqueIds(ids: string[], label: string): void {
  if (new Set(ids).size !== ids.length) throw new Error(`${label} contains duplicate part identities.`);
}

/**
 * Build a small, honest construction sequence from the active source trace and
 * its derived wall framing. Foundation geometry is deliberately unresolved:
 * the current automatic trace does not extract a foundation/slab schedule.
 */
export function buildFloorConstructionSequence(
  traceModel: PresentationModel | null,
  framedModel: PresentationModel | null,
): FloorConstructionStage[] {
  const sourcePartIds = traceModel?.objects.map((part) => part.nodeId) ?? [];
  assertUniqueIds(sourcePartIds, "The source trace");

  const framedSourcePartIds = traceModel && framedModel ? framedModel.objects
    .filter((part) => !part.type.startsWith("frame-"))
    .map((part) => part.nodeId) : [];
  const framedPartIds = traceModel && framedModel ? framedModel.objects
    .filter((part) => part.type.startsWith("frame-"))
    .map((part) => part.nodeId) : [];
  assertUniqueIds(framedSourcePartIds, "The framed source context");
  assertUniqueIds(framedPartIds, "Generated framing");

  if (traceModel && framedModel && traceModel.source.sha256.toLowerCase() !== framedModel.source.sha256.toLowerCase()) {
    throw new Error("The construction stages must come from the same active drawing.");
  }
  if (traceModel && framedModel) {
    const framingIds = new Set(framedSourcePartIds);
    if (sourcePartIds.some((id) => !framingIds.has(id))) {
      throw new Error("The framing result does not retain every source-traced part.");
    }
  }

  return [
    {
      id: "foundation",
      title: "Foundation & under-slab services",
      description: "The current automatic trace does not extract foundation or slab components. The drawing remains visible as context; no generic footings, concrete, or services are invented.",
      modelKind: "trace",
      contextPartIds: sourcePartIds,
      stepPartIds: [],
      state: "unresolved",
    },
    {
      id: "source-trace",
      title: "Source-traced geometry",
      description: "Reveal the individually tagged geometry traced from this project drawing. Any heights or roof form are presentation assumptions, not takeoff quantities.",
      modelKind: "trace",
      contextPartIds: [],
      stepPartIds: sourcePartIds,
      state: traceModel ? "ready" : "waiting",
    },
    {
      id: "wall-framing",
      title: "Wall framing",
      description: "Keep the source-traced model visible, then reveal each inferred timber member from this drawing and the saved framing defaults.",
      modelKind: "framing",
      contextPartIds: sourcePartIds,
      stepPartIds: framedPartIds,
      state: traceModel && framedModel ? "ready" : "waiting",
    },
  ];
}

/** Visible model identities are unique and cumulative within each stage. */
export function visibleFloorConstructionPartIds(stage: FloorConstructionStage, revealedCount: number): string[] {
  const count = Math.max(0, Math.min(stage.stepPartIds.length, Math.floor(revealedCount)));
  const ids = [...stage.contextPartIds, ...stage.stepPartIds.slice(0, count)];
  assertUniqueIds(ids, `Visible ${stage.title.toLocaleLowerCase()}`);
  return ids;
}
