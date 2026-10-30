import { activePlanForCurrentProject, type ActivePlanScopeState } from "./activePlanScope.ts";
import type { PresentationModel } from "./sourceModel.ts";
import type { TraceBinding } from "./traceRecord.ts";

/**
 * R-07/R-08: Visualise > 3D viewer > Source-linked components records a view like the other 3D models. Its record belongs to the open CAD drawing (the project,
 * the document and the drawing's SHA-256, the same identity as a plan trace's), and its model revision is the drawing's bytes plus what the engine read from them:
 * the same bytes read the same way give the same scene digest, and a record taken of an earlier reading is stale instead of restored onto different parts.
 */
/** The record identity for the source-linked components on screen, or undefined when the model is not the open drawing's (so nothing is offered for recording). */
export function componentsRecordBinding(state: ActivePlanScopeState, model: Pick<PresentationModel, "source"> | null): TraceBinding | undefined {
  if (!model) return undefined;
  const plan = activePlanForCurrentProject(state);
  if (!plan || !/^[a-f0-9]{64}$/.test(plan.sha256) || model.source.sha256 !== plan.sha256) return undefined;
  return Object.freeze({ projectId: state.job.id, documentId: plan.documentId, sourceSha256: plan.sha256 });
}

/** What the engine read from the drawing, in a stable form: the parts and their identities, kinds and boxes, the bounds and the height basis. */
export function componentsModelRevision(model: PresentationModel): string {
  const parts = model.objects.map((part) => [part.nodeId, part.type, part.box.map((n) => Math.round(n * 1000) / 1000)]);
  return JSON.stringify({ schema: model.schema, bounds: model.bounds, heightBasis: model.heightBasis, parts });
}
