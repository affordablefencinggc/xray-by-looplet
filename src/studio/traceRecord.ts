import type { ModelViewSnapshot } from "./modelViewSnapshot.ts";
import type { ModelVisibility } from "./modelVisibility.ts";
import type { ModelSection } from "./modelSection.ts";

/**
 * Recording a camera on the automatic plan trace (and on its framed version): which scene the view belongs to, the digest that says the trace is the same one, and what
 * a restore request means for the trace viewer. Pure, so it is tested without a browser.
 */
/** R-07/R-08: "components" is Visualise > 3D viewer > Source-linked components (the parts read from a CAD drawing), which records a view the same way. */
export type TraceMode = "plan-trace" | "framing" | "components";
export type TraceBinding = Readonly<{ projectId: string; documentId: string; sourceSha256: string }>;

export const MAX_RECORDED_FAR = 1e12;
export const traceSceneId = (mode: TraceMode) => (mode === "framing" ? "trace-framing" : mode === "components" ? COMPONENTS_SCENE_ID : "plan-trace");
export const isTraceSceneId = (id: string) => id === "plan-trace" || id === "trace-framing";
/** The source-linked components of a CAD drawing (not a trace: a record of them never opens the trace viewer). */
export const COMPONENTS_SCENE_ID = "source-components";
export const isComponentsSceneId = (id: string) => id === COMPONENTS_SCENE_ID;

/**
 * The way the model's axes are laid out in the viewer. A camera recorded before the model was turned to match the drawing (page down is plan south) points at the other side of the
 * building, so the revision is part of every digest and such a record is stale instead of restored to the wrong place. Change it whenever the mapping from the drawing to the viewer changes.
 */
export const TRACE_AXES_REVISION = "north-up-1";

/** SHA-256 of the drawing's own hash, the trace revision (page and framing), the mode and the axes revision: the same digest means the same trace seen from the same side. */
export async function traceSceneDigest(sourceSha256: string, modelRevision: string | number | undefined, mode: TraceMode): Promise<string> {
  const bytes = new TextEncoder().encode(`${TRACE_AXES_REVISION}:${sourceSha256}:${modelRevision ?? ""}:${mode}`);
  return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)), (n) => n.toString(16).padStart(2, "0")).join("");
}

type Vector = readonly [number, number, number];
export type TraceViewState = Readonly<{
  binding: TraceBinding; mode: TraceMode; sceneSha256: string; wireframe: boolean; roofVisible: boolean; plan: boolean; selection: string | null; visibility: ModelVisibility; section?: ModelSection;
  camera: Readonly<{ position: Vector; target: Vector; up: Vector; zoom: number; near: number; far: number; projectionMatrix: readonly number[] }>;
}>;

/** The view the Render page can record: camera, display options and the selected visible-object filters. */
export function traceViewInput(state: TraceViewState) {
  return {
    projectId: state.binding.projectId,
    documentId: state.binding.documentId,
    sourceSha256: state.binding.sourceSha256,
    sceneId: traceSceneId(state.mode),
    sceneSha256: state.sceneSha256,
    view: { wireframe: state.wireframe, roof: state.roofVisible, cutaway: false, explode: false, plan: state.plan, level: "all" },
    visibility: state.visibility,
    section: state.section,
    selection: state.selection,
    // The trace viewer's far plane is huge (1e14, so any drawing fits); a record keeps it within the bounds the store accepts, and a restore leaves the viewer's own near and far alone.
    camera: { projection: "perspective" as const, ...state.camera, far: Math.min(state.camera.far, MAX_RECORDED_FAR) },
  };
}

export type TraceRestoreAction = "ignore" | "wait" | "stale" | "apply";

/**
 * What a pending restore means for this trace viewer: ignore it (it is for another project, drawing or kind of model), wait (it is for this drawing's trace but the
 * other version, plain or framed, or the digest is not ready yet), stale (this is the trace it was taken of, but the trace has changed since: another page or a new
 * scale), or apply.
 */
export function traceRestoreAction(pending: ModelViewSnapshot | null, binding: TraceBinding | undefined, mode: TraceMode, digest: string | null): TraceRestoreAction {
  // A trace viewer takes trace records (plain or framed); the source-linked components viewer takes its own. Neither takes the other's.
  if (!pending || !binding || !(mode === "components" ? isComponentsSceneId(pending.sceneId) : isTraceSceneId(pending.sceneId))) return "ignore";
  if (pending.projectId !== binding.projectId || pending.documentId !== binding.documentId || pending.sourceSha256 !== binding.sourceSha256) return "ignore";
  if (pending.sceneId !== traceSceneId(mode) || !digest) return "wait";
  return pending.sceneSha256 === digest ? "apply" : "stale";
}

export const TRACE_RESTORE_STALE = "The saved view was taken of an earlier trace of this drawing (its page or scale has changed since, or it was saved before the model was turned to match the drawing), so it cannot be put back exactly. The view was not changed.";
