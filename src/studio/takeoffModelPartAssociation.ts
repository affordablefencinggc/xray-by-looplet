import type { TakeoffModelPartAssociation } from "./domain.ts";
import type { PublishedSourceModel } from "./SourceModelPartsContext.tsx";

export type ModelPartAssociationState =
  | "current"
  | "source-unverified"
  | "source-stale"
  | "model-not-loaded"
  | "model-stale"
  | "part-missing";

export type ActiveModelPartSource = {
  projectId: string;
  documentId: string | null;
  sourceSha256: string | null;
  ready: boolean;
};

export type ModelPartExportReference = { ids: readonly string[]; status: string };

/** Resolve a saved part link only against the currently verified project, drawing and model snapshot. */
export function getModelPartAssociationState(
  association: TakeoffModelPartAssociation,
  model: PublishedSourceModel | null,
  active: ActiveModelPartSource,
): ModelPartAssociationState {
  if (!active.ready || !active.documentId || !active.sourceSha256) return "source-unverified";
  if (
    association.projectId !== active.projectId || association.documentId !== active.documentId ||
    association.sourceSha256 !== active.sourceSha256
  ) return "source-stale";
  if (!model) return "model-not-loaded";
  if (
    model.projectId !== active.projectId || model.documentId !== active.documentId ||
    model.sourceSha256 !== active.sourceSha256 || model.fingerprint !== association.modelFingerprint ||
    model.kind !== association.modelKind
  ) return "model-stale";
  if (!model.parts.some((part) => part.id === association.modelPartId)) return "part-missing";
  return "current";
}

/** Include part IDs in an evidence export only when every identity check is current at export time. */
export function modelPartExportReferences(
  associations: readonly TakeoffModelPartAssociation[],
  measurements: readonly { entityType: TakeoffModelPartAssociation["entityType"]; entityId: string }[],
  model: PublishedSourceModel | null,
  active: ActiveModelPartSource,
): ReadonlyMap<string, ModelPartExportReference> {
  const result = new Map<string, ModelPartExportReference>();
  for (const measurement of measurements) {
    const key = `${measurement.entityType}:${measurement.entityId}`;
    const related = associations.filter((association) =>
      association.entityType === measurement.entityType && association.entityId === measurement.entityId,
    );
    if (!related.length) continue;
    const states = related.map((association) => getModelPartAssociationState(association, model, active));
    const currentIds = [...new Set(related.filter((_, index) => states[index] === "current").map((association) => association.modelPartId))];
    if (currentIds.length) {
      result.set(key, {
        ids: currentIds,
        status: states.every((state) => state === "current")
          ? "operator-linked to the exact current source model; quantity unchanged"
          : "current model parts linked by operator; stale links omitted; quantity unchanged",
      });
      continue;
    }
    const uniqueStates = new Set(states);
    const status = uniqueStates.size === 1
      ? states[0] === "source-unverified"
        ? "active drawing identity could not be verified"
        : states[0] === "source-stale"
          ? "saved link belongs to a different drawing revision"
          : states[0] === "model-not-loaded"
            ? "saved link needs the matching source model loaded to re-check"
            : states[0] === "model-stale"
              ? "saved link needs re-check against the changed model"
              : "saved link part is not present in the current model"
      : "saved link needs model-part recheck";
    result.set(key, { ids: [], status });
  }
  return result;
}
