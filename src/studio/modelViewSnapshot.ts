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

/** The bounds a view must satisfy to be published, recorded or read back from storage. Throws with the reason. */
export function assertValidModelViewInput(input: ModelViewInput): void {
  const camera = input.camera;
  if (!validId(input.projectId) || !validId(input.documentId) || !validSha(input.sourceSha256) || !validSha(input.sceneSha256) || !/^[a-z0-9-]{1,100}$/.test(input.sceneId)) throw Error("Invalid model view source identity");
  if (!(input.selection === null || (validId(input.selection) && [...(input.selection as string)].every(ch => ch.charCodeAt(0) > 31)))) throw Error("Invalid model view selection");
  if (![input.view.wireframe, input.view.roof, input.view.cutaway, input.view.explode, input.view.plan].every(value => typeof value === "boolean") || !(typeof input.view.level === "string" && /^[a-zA-Z0-9_-]{1,80}$/.test(input.view.level)) || input.view.plan !== (camera.projection === "orthographic")) throw Error("Invalid model view options");
  if (!["perspective", "orthographic"].includes(camera.projection) || ![camera.position, camera.target, camera.up].every(vector => vector.length === 3 && vector.every(finite)) || camera.up.every(value => value === 0) || !(camera.zoom > 0) || !finite(camera.zoom) || !(camera.near > 0) || !(camera.far > camera.near) || !finite(camera.far) || camera.projectionMatrix.length !== 16 || !camera.projectionMatrix.every(finite)) throw Error("Invalid model view camera");
}
/** Only the verified Three.js Model scene publishes this bounded session value. */
export function publishModelView(input: ModelViewInput): ModelViewSnapshot {
  assertValidModelViewInput(input);
  const camera = input.camera;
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
  recorded = note ? Object.freeze({ ...snapshot, annotation: note }) : snapshot;
  recordedSaved = writeStoredModelView(deviceStorage(), recorded);
  notify(); return recorded;
}

/**
 * R-08: the recorded view is kept with its project on this device, so it survives a reload. Only the record is kept (never the live view), a stored value is
 * read back through the same bounds as a published one, and a value that does not parse, does not validate or belongs to another source is ignored and never throws.
 */
export const MODEL_VIEW_RECORD_KEY = "xray:model-view-record:v1:";
/** A record is a few hundred bytes (a 300 character note and part id at most); anything beyond this is not a record and is neither written nor read. */
export const MODEL_VIEW_RECORD_MAX_CHARS = 20000;
const recordKey = (projectId: string) => MODEL_VIEW_RECORD_KEY + projectId;
let recordedSaved = false;
const deviceStorage = (): Storage | null => { try { return typeof localStorage === "undefined" ? null : localStorage; } catch { return null; } };
/** Writes the record under its project. False when the write fails (quota, blocked storage); a failed write leaves what was stored as it was. */
/** The two methods the record store uses, so a test double or the browser Storage both fit. */
export type ViewRecordStore = { getItem(key: string): string | null; setItem(key: string, value: string): void };
export function writeStoredModelView(storage: ViewRecordStore | null, snapshot: ModelViewSnapshot): boolean {
  try {
    if (!storage) return false;
    // Nothing that fails the bounds a view must meet, or that would not be read back, is written.
    assertValidModelViewInput(snapshot as unknown as ModelViewInput);
    if (normaliseAnnotation(snapshot.annotation) !== snapshot.annotation) return false;
    const text = JSON.stringify(snapshot);
    if (text.length > MODEL_VIEW_RECORD_MAX_CHARS) return false;
    storage.setItem(recordKey(snapshot.projectId), text); return true;
  } catch { return false; }
}
/** Reads this project's stored record if it validates and belongs to this source; null otherwise. Never throws and never writes. */
export function readStoredModelView(storage: ViewRecordStore | null, projectId: string, documentId: string | null | undefined, sourceSha256: string | null | undefined): ModelViewSnapshot | null {
  if (!storage || !validId(projectId)) return null;
  let value: unknown;
  try { const raw = storage.getItem(recordKey(projectId)); if (!raw || raw.length > MODEL_VIEW_RECORD_MAX_CHARS) return null; value = JSON.parse(raw); } catch { return null; }
  try {
    const v = value as Record<string, unknown> & { camera: ModelViewSnapshot["camera"]; view: ModelViewSnapshot["view"] };
    if (!v || typeof v !== "object" || Array.isArray(v) || v.schema !== "xray.model-view/v3" || v.projectId !== projectId || typeof v.capturedAt !== "string" || Number.isNaN(Date.parse(v.capturedAt))) return null;
    const input = { projectId: v.projectId as string, documentId: v.documentId as string, sourceSha256: v.sourceSha256 as string, sceneId: v.sceneId as string, sceneSha256: v.sceneSha256 as string, view: v.view, selection: (v.selection ?? null) as string | null, camera: v.camera } as ModelViewInput;
    assertValidModelViewInput(input);
    if (!matches(input as unknown as ModelViewSnapshot, projectId, documentId, sourceSha256)) return null;
    const note = normaliseAnnotation(typeof v.annotation === "string" ? v.annotation : "");
    const vector = (a: Vector3): Vector3 => Object.freeze([...a]) as unknown as Vector3;
    return Object.freeze({ schema: "xray.model-view/v3", projectId: input.projectId, documentId: input.documentId, sourceSha256: input.sourceSha256, sceneId: input.sceneId, sceneSha256: input.sceneSha256, view: Object.freeze({ ...input.view }), capturedAt: v.capturedAt, selection: input.selection, annotation: note, camera: Object.freeze({ ...input.camera, position: vector(input.camera.position), target: vector(input.camera.target), up: vector(input.camera.up), projectionMatrix: Object.freeze([...input.camera.projectionMatrix]) }) });
  } catch { return null; }
}
function dropStoredRecord(projectId: string) { try { deviceStorage()?.removeItem(recordKey(projectId)); } catch { /* nothing stored, or storage unavailable */ } }
/** Whether the recorded view was also written to this device's storage, so the page can say what it is. */
export const recordedViewIsSaved = () => recorded !== null && recordedSaved;
/** Reads back a stored record for this project and source into the session. Returns the recorded view, or null when there is none for this source. */
export function loadRecordedModelView(projectId: string, documentId: string | null | undefined, sourceSha256: string | null | undefined): ModelViewSnapshot | null {
  if (recorded && matches(recorded, projectId, documentId, sourceSha256)) return recorded;
  const stored = readStoredModelView(deviceStorage(), projectId, documentId, sourceSha256);
  if (!stored) return null;
  recorded = stored; recordedSaved = true; notify();
  return recorded;
}
/** R-08: the Render page asks the Model viewer to reopen the recorded view; the viewer takes the request once it shows the matching scene. */
let pendingRestore: ModelViewSnapshot | null = null;
export const requestViewRestore = (snapshot: ModelViewSnapshot) => { pendingRestore = snapshot; notify(); };
export const pendingViewRestore = () => pendingRestore;
export const clearViewRestore = () => { if (pendingRestore) { pendingRestore = null; notify(); } };
/** A source change invalidates both snapshots; leaving Model for Render does not. */
export function invalidateModelViews(projectId: string | null | undefined, documentId: string | null | undefined, sourceSha256: string | null | undefined) {
  let changed = false;
  if (latest && !matches(latest, projectId, documentId, sourceSha256)) { latest = null; latestInputKey = ""; changed = true; }
  if (recorded && !matches(recorded, projectId, documentId, sourceSha256)) { if (recorded.projectId === projectId) dropStoredRecord(projectId); recorded = null; recordedSaved = false; changed = true; }
  if (pendingRestore && !matches(pendingRestore, projectId, documentId, sourceSha256)) { pendingRestore = null; changed = true; }
  if (changed) notify();
}
