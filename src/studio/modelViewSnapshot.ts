import { EMPTY_MODEL_VISIBILITY, normaliseModelVisibility, type ModelVisibility } from "./modelVisibility.ts";
import { createModelSection, normaliseModelSection, type ModelSection } from "./modelSectionData.ts";
import { parseBuildingAppearance, type BuildingAppearance } from "./buildingAppearance.ts";
// B-12: a record is refused over a record another window stored after this window read it (see singleRecordGuard.ts).
import { CAMERA_NEWER_COPY, writeUnlessChangedElsewhere } from "./singleRecordGuard.ts";
import { rememberStoredBytes } from "./lastSeenStoredBytes.ts";
type Vector3 = readonly [number, number, number];
type ModelViewSnapshotCore = {
  /** A camera is meaningful only inside the project that published it. */
  projectId: string;
  documentId: string;
  sourceSha256: string;
  sceneId: string;
  sceneSha256: string;
  /** `plan` describes the camera arrangement requested by the viewer; projection remains the actual camera type. */
  view: Readonly<{ wireframe: boolean; roof: boolean; cutaway: boolean; explode: boolean; plan: boolean; level: string }>;
  /** R-03: exact section box and independent clipping plane for this model view. */
  section: ModelSection;
  capturedAt: string;
  /** R-08: the part selected in Model when the view was published, or null. */
  selection: string | null;
  /** R-08: a short note typed by the person when they recorded the view; empty when none. */
  annotation: string;
  /**
   * R-07: the Visual settings in force (preset, colours, wire opacity, lighting, shadows, model palette, environment and weather), when the viewer showing
   * the view has them. Absent on records from viewers without Visual settings and on records taken before this was kept.
   */
  appearance?: Readonly<BuildingAppearance>;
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
};
type ModelViewSnapshotLegacyCore = Omit<ModelViewSnapshotCore, "section">;
export type ModelViewSnapshot = Readonly<ModelViewSnapshotCore & { schema: "xray.model-view/v5"; /** R-04: filters by model kind, assigned layer and explicit alteration phase. */ visibility: ModelVisibility }> |
  Readonly<ModelViewSnapshotLegacyCore & { schema: "xray.model-view/v4"; visibility: ModelVisibility; section?: undefined }> |
  Readonly<ModelViewSnapshotLegacyCore & { schema: "xray.model-view/v3"; visibility?: undefined; section?: undefined }>;
type ModelViewInput = Omit<ModelViewSnapshotCore, "capturedAt" | "annotation" | "section"> & { visibility?: ModelVisibility; section?: ModelSection };
export const ANNOTATION_MAX = 300;
/** Characters as the person sees them: an emoji, or a letter with its accent, is one, not the two or more UTF-16 units it is stored as. */
const graphemes = typeof Intl !== "undefined" && "Segmenter" in Intl ? new Intl.Segmenter(undefined, { granularity: "grapheme" }) : null;
const characterCount = (text: string) => (graphemes ? [...graphemes.segment(text)].length : [...text].length);
/** How many characters of a typed note would be kept (whitespace collapsed), for the live counter. */
export const annotationLength = (text: string) => characterCount(text.trim().replace(/\s+/g, " "));
/** A plain sentence when the note is too long to keep, or null: the note is refused, never cut. */
export function annotationProblem(text: string): string | null {
  const over = annotationLength(text) - ANNOTATION_MAX;
  return over > 0 ? `The note is ${over} ${over === 1 ? "character" : "characters"} over the ${ANNOTATION_MAX} limit. Shorten it: nothing is cut for you.` : null;
}
/** Whitespace is collapsed; an over-long note is refused rather than cut, so what is kept is what was typed. */
export function normaliseAnnotation(text: string): string {
  const note = text.trim().replace(/\s+/g, " ");
  if (characterCount(note) > ANNOTATION_MAX) throw Error(`Keep the snapshot note within ${ANNOTATION_MAX} characters.`);
  return note;
}
const listeners = new Set<() => void>();
/** True while the model last shown in Model has published a view: the prepared reconstruction, an authored design, the plan trace and (R-07/R-08) the source-linked components all do once their model is on screen. */
let shownRecordable = false;
export function markModelShown(recordable: boolean) { if (shownRecordable !== recordable) { shownRecordable = recordable; notify(); } }
const RECORD_BLOCKED = "No view can be recorded yet: the model on screen in Model is still loading, or could not be made from this drawing. Show your drawing's 3D model in Model (Visualise > 3D viewer), then come back to record it, or use the PNG button in Model to keep what you see.";
/** Why Record camera is off right now (the page shows it as a line of text and a tooltip), or null when a view can be recorded. */
export const recordBlockedReason = () => (shownRecordable ? null : RECORD_BLOCKED);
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
  if (![input.view.wireframe, input.view.roof, input.view.cutaway, input.view.explode, input.view.plan].every(value => typeof value === "boolean") || !(typeof input.view.level === "string" && /^[a-zA-Z0-9_-]{1,80}$/.test(input.view.level))) throw Error("Invalid model view options");
  normaliseModelVisibility(input.visibility ?? EMPTY_MODEL_VISIBILITY);
  normaliseModelSection(input.section ?? createModelSection({ min: [0, 0, 0], max: [1, 1, 1] }));
  if (input.appearance !== undefined) parseBuildingAppearance(input.appearance);
  if (!["perspective", "orthographic"].includes(camera.projection) || ![camera.position, camera.target, camera.up].every(vector => vector.length === 3 && vector.every(finite)) || camera.up.every(value => value === 0) || !(camera.zoom > 0) || !finite(camera.zoom) || !(camera.near > 0) || !(camera.far > camera.near) || !finite(camera.far) || camera.projectionMatrix.length !== 16 || !camera.projectionMatrix.every(finite)) throw Error("Invalid model view camera");
}
/** Only the verified Three.js Model scene publishes this bounded session value. */
export function publishModelView(input: ModelViewInput): ModelViewSnapshot {
  const normalizedInput = { ...input, visibility: normaliseModelVisibility(input.visibility ?? EMPTY_MODEL_VISIBILITY), section: normaliseModelSection(input.section ?? createModelSection({ min: [0, 0, 0], max: [1, 1, 1] })), appearance: input.appearance === undefined ? undefined : Object.freeze(parseBuildingAppearance(input.appearance)) };
  assertValidModelViewInput(normalizedInput);
  const camera = normalizedInput.camera;
  const key = JSON.stringify(normalizedInput);
  if (latest && key === latestInputKey) return latest;
  const vector = (value: Vector3): Vector3 => Object.freeze([...value]) as unknown as Vector3;
  latest = Object.freeze({ schema: "xray.model-view/v5", projectId: normalizedInput.projectId, documentId: normalizedInput.documentId, sourceSha256: normalizedInput.sourceSha256, sceneId: normalizedInput.sceneId, sceneSha256: normalizedInput.sceneSha256, view: Object.freeze({ ...normalizedInput.view }), visibility: normalizedInput.visibility!, section: normalizedInput.section!, capturedAt: new Date().toISOString(), selection: normalizedInput.selection, annotation: "", ...(normalizedInput.appearance ? { appearance: normalizedInput.appearance } : {}), camera: Object.freeze({ ...camera, position: vector(camera.position), target: vector(camera.target), up: vector(camera.up), projectionMatrix: Object.freeze([...camera.projectionMatrix]) }) });
  latestInputKey = key; shownRecordable = true; notify(); return latest;
}
export const subscribeModelViews = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
export const latestModelView = () => latest;
export const recordedModelView = () => recorded;
const CAMERA_MATCH_EPSILON = 0.001;
const sameAppearance = (live: Readonly<BuildingAppearance> | undefined, saved: Readonly<BuildingAppearance>) =>
  Boolean(live) && (Object.keys(saved) as (keyof BuildingAppearance)[]).every((key) => live![key] === saved[key]) && Object.keys(live!).length === Object.keys(saved).length;
const closeVector = (left: readonly number[], right: readonly number[]) => left.length === right.length && left.every((value, index) => Math.abs(value - right[index]) <= CAMERA_MATCH_EPSILON);
/** The saved note can accompany an export only while the live model still shows the record's view. */
export function recordedViewForExport(): ModelViewSnapshot | null {
  if (!latest || !recorded || latest.projectId !== recorded.projectId || latest.documentId !== recorded.documentId ||
    latest.sourceSha256 !== recorded.sourceSha256 || latest.sceneId !== recorded.sceneId || latest.sceneSha256 !== recorded.sceneSha256 ||
    latest.selection !== recorded.selection || JSON.stringify(latest.view) !== JSON.stringify(recorded.view) ||
    JSON.stringify(latest.visibility ?? EMPTY_MODEL_VISIBILITY) !== JSON.stringify(recorded.visibility ?? EMPTY_MODEL_VISIBILITY) ||
    JSON.stringify(latest.section ?? createModelSection({ min: [0, 0, 0], max: [1, 1, 1] })) !== JSON.stringify(recorded.section ?? createModelSection({ min: [0, 0, 0], max: [1, 1, 1] }))) return null;
  // R-07: a record that kept Visual settings is the export only while the live view shows the same settings.
  if (recorded.appearance && !sameAppearance(latest.appearance, recorded.appearance)) return null;
  const live = latest.camera, saved = recorded.camera;
  if (live.projection !== saved.projection || !closeVector(live.position, saved.position) || !closeVector(live.target, saved.target) ||
    !closeVector(live.up, saved.up) || !closeVector(live.projectionMatrix, saved.projectionMatrix) ||
    Math.abs(live.zoom - saved.zoom) > CAMERA_MATCH_EPSILON ||
    Math.abs(live.near - saved.near) > CAMERA_MATCH_EPSILON || Math.abs(live.far - saved.far) > CAMERA_MATCH_EPSILON) return null;
  return recorded;
}
export const matchingModelView = (
  snapshot: ModelViewSnapshot | null,
  projectId: string | null | undefined,
  documentId: string | null | undefined,
  sourceSha256: string | null | undefined,
) => matches(snapshot, projectId, documentId, sourceSha256) ? snapshot : null;
export function recordModelView(projectId: string, documentId: string, sourceSha256: string, annotation = ""): ModelViewSnapshot {
  const note = normaliseAnnotation(annotation);
  const snapshot = matchingModelView(latest, projectId, documentId, sourceSha256);
  if (snapshot && !shownRecordable) throw Error(RECORD_BLOCKED);
  if (!snapshot) throw Error("Open the matching source in Model before recording its camera.");
  const next = note ? Object.freeze({ ...snapshot, annotation: note }) : snapshot, storage = deviceStorage();
  const result = writeUnlessChangedElsewhere(storage, modelViewRecordKey(next.projectId, next.documentId, next.sourceSha256), () => writeStoredModelView(storage, next));
  if (!result.saved && result.newer) {
    // Another window recorded this drawing after this window read it: nothing was written. The newer record becomes the one shown here (reading it remembers its bytes), and the person is told.
    const stored = readStoredModelView(storage, next.projectId, next.documentId, next.sourceSha256);
    if (stored) { recorded = stored; recordedSaved = true; notify(); }
    throw Error(CAMERA_NEWER_COPY);
  }
  recorded = next; recordedSaved = result.saved;
  notify(); return recorded;
}

/**
 * R-08: the recorded view is kept with its project on this device, so it survives a reload. Only the record is kept (never the live view), a stored value is
 * read back through the same bounds as a published one, and a value that does not parse, does not validate or belongs to another source is ignored and never throws.
 */
export const MODEL_VIEW_RECORD_KEY = "xray:model-view-record:v2:";
/** The earlier key, one record per project: still read (and moved to its drawing's key) so nothing saved with it is lost. */
const LEGACY_RECORD_KEY = "xray:model-view-record:v1:";
/** A record is a few hundred bytes (a 300 character note and part id at most); anything beyond this is not a record and is neither written nor read. */
export const MODEL_VIEW_RECORD_MAX_CHARS = 20000;
/** One record per drawing: the project, the document and the source bytes each name it, so another drawing, project or source never reads or replaces it. */
export const modelViewRecordKey = (projectId: string, documentId: string, sourceSha256: string) => MODEL_VIEW_RECORD_KEY + JSON.stringify([projectId, documentId, sourceSha256]);
/**
 * R-07/R-08: an authored design publishes its views as this document, with its design revision digest as the source bytes. It is not a drawing of the project,
 * so the drawing list does not decide its record: the prune drops it only once a later design revision is the one shown (its view could not be restored any more),
 * the same rule as a drawing whose source bytes changed.
 */
export const DESIGNED_VIEW_DOCUMENT_ID = "designed";
const recordKeyParts = (key: string): unknown[] | null => {
  try { const parts = JSON.parse(key.slice(MODEL_VIEW_RECORD_KEY.length)); return Array.isArray(parts) ? parts : null; } catch { return null; }
};
let recordedSaved = false;
const deviceStorage = (): Storage | null => { try { return typeof localStorage === "undefined" ? null : localStorage; } catch { return null; } };
/** The two methods the record store uses, so a test double or the browser Storage both fit. */
export type ViewRecordStore = { getItem(key: string): string | null; setItem(key: string, value: string): void; removeItem?(key: string): void };
/** Writes the record under its drawing's key. False when the write fails (quota, blocked storage); a failed write leaves what was stored as it was. */
export function writeStoredModelView(storage: ViewRecordStore | null, snapshot: ModelViewSnapshot): boolean {
  try {
    if (!storage) return false;
    // Nothing that fails the bounds a view must meet, or that would not be read back, is written.
    assertValidModelViewInput(snapshot as unknown as ModelViewInput);
    if (normaliseAnnotation(snapshot.annotation) !== snapshot.annotation) return false;
    const text = JSON.stringify(snapshot);
    if (text.length > MODEL_VIEW_RECORD_MAX_CHARS) return false;
    storage.setItem(modelViewRecordKey(snapshot.projectId, snapshot.documentId, snapshot.sourceSha256), text); return true;
  } catch { return false; }
}
function parseRecord(raw: string | null, projectId: string, documentId: string | null | undefined, sourceSha256: string | null | undefined): ModelViewSnapshot | null {
  if (!raw || raw.length > MODEL_VIEW_RECORD_MAX_CHARS) return null;
  let value: unknown;
  try { value = JSON.parse(raw); } catch { return null; }
  try {
    const v = value as Record<string, unknown> & { camera: ModelViewSnapshot["camera"]; view: ModelViewSnapshot["view"] };
    const legacyV3 = v?.schema === "xray.model-view/v3";
    const legacyV4 = v?.schema === "xray.model-view/v4";
    const currentV5 = v?.schema === "xray.model-view/v5";
    if (!v || typeof v !== "object" || Array.isArray(v) || (!legacyV3 && !legacyV4 && !currentV5) || (!legacyV3 && !v.visibility) || v.projectId !== projectId || typeof v.capturedAt !== "string" || Number.isNaN(Date.parse(v.capturedAt))) return null;
    const input = { projectId: v.projectId as string, documentId: v.documentId as string, sourceSha256: v.sourceSha256 as string, sceneId: v.sceneId as string, sceneSha256: v.sceneSha256 as string, view: v.view, visibility: legacyV3 ? EMPTY_MODEL_VISIBILITY : v.visibility, section: currentV5 ? v.section as ModelSection : undefined, selection: (v.selection ?? null) as string | null, camera: v.camera } as ModelViewInput;
    assertValidModelViewInput(input);
    if (!matches(input as unknown as ModelViewSnapshot, projectId, documentId, sourceSha256)) return null;
    const note = normaliseAnnotation(typeof v.annotation === "string" ? v.annotation : "");
    // R-07: settings, when the record kept them, are read through the same check as live ones; damaged settings make the record unreadable.
    const appearance = v.appearance === undefined ? undefined : Object.freeze(parseBuildingAppearance(v.appearance));
    const vector = (a: Vector3): Vector3 => Object.freeze([...a]) as unknown as Vector3;
    return Object.freeze({ schema: "xray.model-view/v5", projectId: input.projectId, documentId: input.documentId, sourceSha256: input.sourceSha256, sceneId: input.sceneId, sceneSha256: input.sceneSha256, view: Object.freeze({ ...input.view }), visibility: normaliseModelVisibility(input.visibility), section: normaliseModelSection(input.section ?? createModelSection({ min: [0, 0, 0], max: [1, 1, 1] })), capturedAt: v.capturedAt, selection: input.selection, annotation: note, ...(appearance ? { appearance } : {}), camera: Object.freeze({ ...input.camera, position: vector(input.camera.position), target: vector(input.camera.target), up: vector(input.camera.up), projectionMatrix: Object.freeze([...input.camera.projectionMatrix]) }) });
  } catch { return null; }
}
/** Parse one exact source-bound local record. Returns null on damaged, oversized, mismatched or out-of-bounds bytes. */
export function parseStoredModelViewRecord(raw: string | null, projectId: string, documentId: string, sourceSha256: string): ModelViewSnapshot | null {
  return parseRecord(raw, projectId, documentId, sourceSha256);
}
export type StoredModelViewDocument = Readonly<{ id: string; sha256: string | null | undefined; name?: string }>;
/** Capture known current drawing keys only. A present but invalid record blocks the backup and remains untouched. */
export function captureStoredModelViewRecords(projectId: string, documents: readonly StoredModelViewDocument[], storage: ViewRecordStore | null): string | null {
  if (!storage) throw Error("Recorded views cannot be read from this device. No backup was saved.");
  if (!validId(projectId)) throw Error("The project identity is invalid. No recorded views were backed up.");
  const records: string[] = [];
  for (const document of documents) {
    if (document.sha256 == null) continue;
    const label = document.name?.trim() || document.id;
    if (!validId(document.id) || !validSha(document.sha256)) throw Error(`The source identity for ${label} is invalid. No backup was saved.`);
    const key = modelViewRecordKey(projectId, document.id, document.sha256);
    let raw: string | null;
    try { raw = storage.getItem(key); }
    catch { throw Error(`The recorded view for ${label} could not be read. No backup was saved; its stored bytes were left alone.`); }
    if (raw === null) continue;
    if (!parseRecord(raw, projectId, document.id, document.sha256))
      throw Error(`The recorded view for ${label} is unreadable or belongs to another source. No backup was saved; its stored bytes were left alone.`);
    records.push(raw);
  }
  return records.length ? JSON.stringify(records) : null;
}
/** Reads this drawing's stored record if it validates; null otherwise. Never throws and never writes. */
export function readStoredModelView(storage: ViewRecordStore | null, projectId: string, documentId: string | null | undefined, sourceSha256: string | null | undefined): ModelViewSnapshot | null {
  if (!storage || !validId(projectId) || !validId(documentId) || !validSha(sourceSha256)) return null;
  try {
    const key = modelViewRecordKey(projectId, documentId as string, sourceSha256 as string), raw = storage.getItem(key);
    rememberStoredBytes(storage, key, raw);
    return parseRecord(raw, projectId, documentId, sourceSha256);
  } catch { return null; }
}
/** True when this drawing's stored record exists but cannot be read (damaged, or not a record). It is left in storage; the page says so instead of showing "Not recorded". */
export function storedViewIsUnreadable(projectId: string, documentId: string | null | undefined, sourceSha256: string | null | undefined): boolean {
  const storage = deviceStorage();
  if (!storage || !validId(projectId) || !validId(documentId) || !validSha(sourceSha256)) return false;
  try {
    const raw = storage.getItem(modelViewRecordKey(projectId, documentId as string, sourceSha256 as string));
    return raw !== null && parseRecord(raw, projectId, documentId, sourceSha256) === null;
  } catch { return false; }
}
/** Whether the recorded view was also written to this device's storage, so the page can say what it is. */
export const recordedViewIsSaved = () => recorded !== null && recordedSaved;
/** Reads back this drawing's stored record into the session. Returns the recorded view, or null when there is none for this drawing. */
export function loadRecordedModelView(projectId: string, documentId: string | null | undefined, sourceSha256: string | null | undefined): ModelViewSnapshot | null {
  if (recorded && matches(recorded, projectId, documentId, sourceSha256)) return recorded;
  const storage = deviceStorage();
  let stored = readStoredModelView(storage, projectId, documentId, sourceSha256);
  if (!stored && storage && validId(projectId) && validId(documentId) && validSha(sourceSha256)) {
    // A record saved under the earlier per-project key: adopt it for this drawing if it is this drawing's, and move it only after the new copy is written.
    let legacy: ModelViewSnapshot | null = null;
    try { legacy = parseRecord(storage.getItem(LEGACY_RECORD_KEY + projectId), projectId, documentId, sourceSha256); } catch { legacy = null; }
    if (legacy && writeStoredModelView(storage, legacy)) {
      // The copy just written is this window's own: remember its bytes so the next recording is not mistaken for another window's.
      const copyKey = modelViewRecordKey(projectId, documentId as string, sourceSha256 as string);
      try { rememberStoredBytes(storage, copyKey, storage.getItem(copyKey)); } catch { /* the copy is already safe */ }
      try { storage.removeItem(LEGACY_RECORD_KEY + projectId); } catch { /* the copy is already safe */ } stored = legacy;
    }
    else if (legacy) stored = legacy;
  }
  if (!stored) return null;
  recorded = stored; recordedSaved = true; notify();
  return recorded;
}
/**
 * Removes stored records of THIS project whose drawing is no longer in it, or whose source bytes changed since the record was made. Nothing else is ever deleted:
 * not another project's record, and not anything when the document list is empty (it may simply not be loaded yet).
 */
export function pruneStoredModelViews(projectId: string, documents: ReadonlyArray<{ id: string; sha256: string | null | undefined }>, currentDesignSha256?: string | null): { removed: number } {
  const storage = deviceStorage();
  if (!storage || !documents.length || !validId(projectId)) return { removed: 0 };
  const live = new Set(documents.map((d) => modelViewRecordKey(projectId, d.id, d.sha256 ?? "")));
  const mine: string[] = [];
  try {
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (!key || !key.startsWith(MODEL_VIEW_RECORD_KEY)) continue;
      // An authored design's record is not a drawing's: it goes only when the design now shown is a later revision (see DESIGNED_VIEW_DOCUMENT_ID).
      const parts = recordKeyParts(key);
      if (!parts || parts[0] !== projectId) continue;
      if (parts[1] !== DESIGNED_VIEW_DOCUMENT_ID) mine.push(key);
      else if (validSha(currentDesignSha256) && parts[2] !== currentDesignSha256) mine.push(key);
    }
  } catch { return { removed: 0 }; }
  let removed = 0;
  const removedKeys = new Set<string>();
  for (const key of mine) if (!live.has(key)) { try { storage.removeItem(key); rememberStoredBytes(storage, key, null); removed++; removedKeys.add(key); } catch { /* leave it */ } }
  const recordedKey = recorded ? modelViewRecordKey(recorded.projectId, recorded.documentId, recorded.sourceSha256) : "";
  if (recorded && recorded.projectId === projectId && (recorded.documentId === DESIGNED_VIEW_DOCUMENT_ID ? removedKeys.has(recordedKey) : removed > 0 && !live.has(recordedKey))) { recorded = null; recordedSaved = false; notify(); }
  return { removed };
}
/** R-08: the Render page asks the Model viewer to reopen the recorded view; the viewer takes the request once it shows the matching scene. */
let pendingRestore: ModelViewSnapshot | null = null;
export const requestViewRestore = (snapshot: ModelViewSnapshot) => { pendingRestore = snapshot; notify(); };
export const pendingViewRestore = () => pendingRestore;
export const clearViewRestore = () => { if (pendingRestore) { pendingRestore = null; notify(); } };
/** A source change clears the session's snapshots; leaving Model for Render does not. Stored records are only ever removed by pruneStoredModelViews. */
export function invalidateModelViews(projectId: string | null | undefined, documentId: string | null | undefined, sourceSha256: string | null | undefined) {
  let changed = false;
  if (latest && !matches(latest, projectId, documentId, sourceSha256)) { latest = null; latestInputKey = ""; changed = true; }
  // The session forgets a record that is not for this drawing; the stored copy is NOT touched (a switch of drawing or project must never delete one).
  if (recorded && !matches(recorded, projectId, documentId, sourceSha256)) { recorded = null; recordedSaved = false; changed = true; }
  if (pendingRestore && !matches(pendingRestore, projectId, documentId, sourceSha256)) { pendingRestore = null; changed = true; }
  if (changed) notify();
}
