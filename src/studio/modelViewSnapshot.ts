type Vector3 = readonly [number, number, number];
export type ModelViewSnapshot = Readonly<{
  schema: "xray.model-view/v3";
  /** A camera is meaningful only inside the project that published it. */
  projectId: string;
  documentId: string;
  sourceSha256: string;
  sceneId: string;
  sceneSha256: string;
  view: Readonly<{ wireframe: boolean; roof: boolean; cutaway: boolean; explode: boolean; plan: boolean; level: string }>;
  capturedAt: string;
  /** R-08: the part selected in Model when the view was published, or null. */
  selection: string | null;
  /** R-08: a short note typed by the person when they recorded the view; empty when none. */
  annotation: string;
  camera: Readonly<{
    projection: "perspective" | "orthographic";
    position: Vector3;
    target: Vector3;
    up: Vector3;
    zoom: number;
    near: number;
    far: number;
    projectionMatrix: readonly number[];
  }>;
}>;
type ModelViewInput = Omit<ModelViewSnapshot, "schema" | "capturedAt" | "annotation">;
export const ANNOTATION_MAX = 300;
/** Whitespace is collapsed; an over-long note is refused rather than cut, so what is kept is what was typed. */
export function normaliseAnnotation(text: string): string {
  const note = text.trim().replace(/\s+/g, " ");
  if (note.length > ANNOTATION_MAX) throw Error(`Keep the snapshot note within ${ANNOTATION_MAX} characters.`);
  return note;
}
const listeners = new Set<() => void>();
let latest: ModelViewSnapshot | null = null, recorded: ModelViewSnapshot | null = null;
let latestInputKey = "";
const finite = (value: number) => Number.isFinite(value) && Math.abs(value) <= 1e12;
const validId = (value: unknown) => typeof value === "string" && value.length > 0 && value.length <= 300;
const validSha = (value: unknown) => typeof value === "string" && /^[a-f0-9]{64}$/.test(value);
const matches = (
  snapshot: ModelViewSnapshot | null,
  projectId: string | null | undefined,
  documentId: string | null | undefined,
  sourceSha256: string | null | undefined,
) => Boolean(
  snapshot &&
    snapshot.projectId === projectId &&
    snapshot.documentId === documentId &&
    snapshot.sourceSha256 === sourceSha256,
);
const notify = () => listeners.forEach(listener => listener());

/**
 * A bounded, exact identity for model-only session state. JSON keeps arbitrary
 * project and document IDs unambiguous, so one ID cannot collide with another
 * through separators in a local cache key.
 */
export function modelViewScopeKey(projectId: string, documentId: string, sourceSha256: string) {
  if (!validId(projectId) || !validId(documentId) || !validSha(sourceSha256))
    throw Error("Invalid model view source identity");
  return JSON.stringify([projectId, documentId, sourceSha256]);
}

/** Viewer preference cache identity; intentionally includes the same three bounds as camera snapshots. */
export const viewerSessionOptionsKey = modelViewScopeKey;

/** Only the verified Three.js Model scene publishes this bounded session value. */
export function publishModelView(input: ModelViewInput): ModelViewSnapshot {
  const camera = input.camera;
  if (!validId(input.projectId) || !validId(input.documentId) || !validSha(input.sourceSha256) || !validSha(input.sceneSha256) || !/^[a-z0-9-]{1,100}$/.test(input.sceneId)) throw Error("Invalid model view source identity");
  if (!(input.selection === null || (validId(input.selection) && [...(input.selection as string)].every(ch => ch.charCodeAt(0) > 31)))) throw Error("Invalid model view selection");
  if (![input.view.wireframe, input.view.roof, input.view.cutaway, input.view.explode, input.view.plan].every(value => typeof value === "boolean") || !(typeof input.view.level === "string" && /^[a-zA-Z0-9_-]{1,80}$/.test(input.view.level)) || input.view.plan !== (camera.projection === "orthographic")) throw Error("Invalid model view options");
  if (!["perspective", "orthographic"].includes(camera.projection) || ![camera.position, camera.target, camera.up].every(vector => vector.length === 3 && vector.every(finite)) || camera.up.every(value => value === 0) || !(camera.zoom > 0) || !finite(camera.zoom) || !(camera.near > 0) || !(camera.far > camera.near) || !finite(camera.far) || camera.projectionMatrix.length !== 16 || !camera.projectionMatrix.every(finite)) throw Error("Invalid model view camera");
  const key = JSON.stringify(input);
  if (latest && key === latestInputKey) return latest;
  const vector = (value: Vector3): Vector3 => Object.freeze([...value]) as unknown as Vector3;
  latest = Object.freeze({ schema: "xray.model-view/v3", projectId: input.projectId, documentId: input.documentId, sourceSha256: input.sourceSha256, sceneId: input.sceneId, sceneSha256: input.sceneSha256, view: Object.freeze({ ...input.view }), capturedAt: new Date().toISOString(), selection: input.selection, annotation: "", camera: Object.freeze({ ...camera, position: vector(camera.position), target: vector(camera.target), up: vector(camera.up), projectionMatrix: Object.freeze([...camera.projectionMatrix]) }) });
  latestInputKey = key; notify(); return latest;
}
export const subscribeModelViews = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
export const latestModelView = () => latest;
export const recordedModelView = () => recorded;
export const matchingModelView = (
  snapshot: ModelViewSnapshot | null,
  projectId: string | null | undefined,
  documentId: string | null | undefined,
  sourceSha256: string | null | undefined,
) => matches(snapshot, projectId, documentId, sourceSha256) ? snapshot : null;
export function recordModelView(projectId: string, documentId: string, sourceSha256: string, annotation = ""): ModelViewSnapshot {
  const note = normaliseAnnotation(annotation);
  const snapshot = matchingModelView(latest, projectId, documentId, sourceSha256);
  if (!snapshot) throw Error("Open the matching source in Model before recording its camera.");
  recorded = note ? Object.freeze({ ...snapshot, annotation: note }) : snapshot; notify(); return recorded;
}
/** A source change invalidates both snapshots; leaving Model for Render does not. */
export function invalidateModelViews(projectId: string | null | undefined, documentId: string | null | undefined, sourceSha256: string | null | undefined) {
  let changed = false;
  if (latest && !matches(latest, projectId, documentId, sourceSha256)) { latest = null; latestInputKey = ""; changed = true; }
  if (recorded && !matches(recorded, projectId, documentId, sourceSha256)) { recorded = null; changed = true; }
  if (changed) notify();
}
