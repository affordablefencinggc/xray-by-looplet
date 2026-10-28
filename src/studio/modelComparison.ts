import { z } from "zod";

export const MODEL_REVISIONS_FORMAT = "xray.model-revisions/v1" as const;
export const MODEL_REVISIONS_STORAGE_PREFIX = "xray:model-revisions:v1:";
const MAX_REVISIONS = 20;
const MAX_OBJECTS = 20_000;
const MAX_ARCHIVE_CHARS = 4_000_000;
const MAX_GEOMETRY_VALUES = 2_000_000;

export type ModelComparisonIdentity = Readonly<{
  projectId: string; documentId: string; sourceSha256: string; sceneId: string; sceneSha256: string;
}>;
export type ModelComparisonObjectInput = Readonly<{
  id: string;
  label: string;
  role?: string;
  properties?: readonly string[];
  vertices?: ArrayLike<number>;
  indices?: ArrayLike<number>;
}>;
export type ModelRevisionObject = Readonly<{ id: string; label: string; fingerprint: string }>;
export type ModelRevision = Readonly<{
  schema: "xray.model-revision/1";
  id: string;
  label: string;
  identity: ModelComparisonIdentity;
  capturedAt: string;
  objects: readonly ModelRevisionObject[];
}>;
export type ModelRevisionChange = Readonly<{ id: string; baseline: ModelRevisionObject; current: ModelRevisionObject }>;
export type ModelRevisionDiff = Readonly<{
  added: readonly ModelRevisionObject[];
  removed: readonly ModelRevisionObject[];
  changed: readonly ModelRevisionChange[];
  unchangedCount: number;
}>;
export type ModelRevisionStorage = Pick<Storage, "getItem" | "setItem">;

const validId = z.string().trim().min(1).max(300);
const identitySchema = z.object({
  projectId: validId,
  documentId: validId,
  sourceSha256: z.string().regex(/^[a-f0-9]{64}$/),
  sceneId: validId,
  sceneSha256: z.string().regex(/^[a-f0-9]{64}$/),
}).strict();
const revisionObjectSchema = z.object({ id: validId, label: z.string().min(1).max(300), fingerprint: z.string().regex(/^[a-f0-9]{16}$/) }).strict();
const revisionSchema = z.object({
  schema: z.literal("xray.model-revision/1"), id: validId, label: z.string().trim().min(1).max(80),
  identity: identitySchema, capturedAt: z.string().datetime({ offset: true }), objects: z.array(revisionObjectSchema).max(MAX_OBJECTS),
}).strict().superRefine((revision, context) => {
  if (new Set(revision.objects.map(object => object.id)).size !== revision.objects.length)
    context.addIssue({ code: "custom", message: "A model revision repeats an object identity." });
});
const archiveSchema = z.object({ format: z.literal(MODEL_REVISIONS_FORMAT), projectId: validId, sceneId: validId, revisions: z.array(revisionSchema).max(MAX_REVISIONS) }).strict();

function validRevision(value: unknown): ModelRevision {
  return revisionSchema.parse(value);
}

function sameScope(a: ModelComparisonIdentity, b: ModelComparisonIdentity): boolean {
  return a.projectId === b.projectId && a.documentId === b.documentId && a.sceneId === b.sceneId;
}

function fingerprintObject(object: ModelComparisonObjectInput): string {
  let first = 0x811c9dc5, second = 0x9e3779b9, values = 0;
  const feed = (value: string) => {
    for (let index = 0; index < value.length; index++) {
      const code = value.charCodeAt(index);
      first = Math.imul(first ^ code, 0x01000193) >>> 0;
      second = Math.imul(second ^ (code + index), 0x85ebca6b) >>> 0;
    }
  };
  feed(object.label); feed("\u0000"); feed(object.role ?? ""); feed("\u0000");
  for (const property of object.properties ?? []) { feed(property); feed("\u0000"); }
  for (const array of [object.vertices, object.indices]) if (array) {
    for (let index = 0; index < array.length; index++) {
      const value = array[index]!;
      if (!Number.isFinite(value)) throw Error(`Model object ${object.id} has a non-finite value and cannot be compared.`);
      if (++values > MAX_GEOMETRY_VALUES) throw Error("This model has too many geometry values for a local revision comparison.");
      feed(`${value};`);
    }
    feed("\u0001");
  }
  return `${first.toString(16).padStart(8, "0")}${second.toString(16).padStart(8, "0")}`;
}

/** Captures compact per-object signatures; object IDs, rather than array positions, define identity. */
export function createModelRevision(input: {
  identity: ModelComparisonIdentity;
  label: string;
  objects: readonly ModelComparisonObjectInput[];
}, options: { id: string; now: string }): ModelRevision {
  const identity = identitySchema.parse(input.identity);
  const label = z.string().trim().min(1).max(80).parse(input.label);
  const id = validId.parse(options.id);
  const capturedAt = z.string().datetime({ offset: true }).parse(options.now);
  if (input.objects.length > MAX_OBJECTS) throw Error(`A saved model revision can contain at most ${MAX_OBJECTS.toLocaleString()} objects.`);
  input.objects.reduce((total, object) => {
    const lengths = [object.vertices?.length ?? 0, object.indices?.length ?? 0];
    if (lengths.some(length => !Number.isSafeInteger(length) || length < 0)) throw Error("A model object has an invalid geometry array length and cannot be compared.");
    const next = total + lengths[0]! + lengths[1]!;
    if (next > MAX_GEOMETRY_VALUES) throw Error(`A local model revision can process at most ${MAX_GEOMETRY_VALUES.toLocaleString()} geometry values.`);
    return next;
  }, 0);
  const objects = input.objects.map(object => {
    const parsed = z.object({ id: validId, label: z.string().trim().min(1).max(300) }).parse(object);
    return { ...parsed, fingerprint: fingerprintObject(object) };
  }).sort((a, b) => a.id.localeCompare(b.id));
  if (new Set(objects.map(object => object.id)).size !== objects.length) throw Error("The current model repeats an object identity and cannot be compared safely.");
  return validRevision({ schema: "xray.model-revision/1", id, label, identity, capturedAt, objects });
}

/** Added/removed/changed are identity-based. Source revisions may differ; project, drawing and model identity must match. */
export function diffModelRevisions(baselineInput: ModelRevision, currentInput: ModelRevision): ModelRevisionDiff {
  const baseline = validRevision(baselineInput), current = validRevision(currentInput);
  if (!sameScope(baseline.identity, current.identity)) throw Error("Model revisions must belong to the same project, drawing and model before they can be compared.");
  const before = new Map(baseline.objects.map(object => [object.id, object]));
  const after = new Map(current.objects.map(object => [object.id, object]));
  const added: ModelRevisionObject[] = [], removed: ModelRevisionObject[] = [], changed: ModelRevisionChange[] = [];
  let unchangedCount = 0;
  for (const [id, object] of after) {
    const previous = before.get(id);
    if (!previous) added.push(object);
    else if (previous.fingerprint !== object.fingerprint) changed.push({ id, baseline: previous, current: object });
    else unchangedCount++;
  }
  for (const [id, object] of before) if (!after.has(id)) removed.push(object);
  added.sort((a, b) => a.id.localeCompare(b.id));
  removed.sort((a, b) => a.id.localeCompare(b.id));
  changed.sort((a, b) => a.id.localeCompare(b.id));
  return { added, removed, changed, unchangedCount };
}

export function modelRevisionStorageKey(projectId: string, sceneId: string): string {
  if (!projectId.trim() || projectId.length > 300 || !sceneId.trim() || sceneId.length > 300) throw Error("A project and model identity are required for revision history.");
  return `${MODEL_REVISIONS_STORAGE_PREFIX}${encodeURIComponent(projectId)}:${encodeURIComponent(sceneId)}`;
}

export function modelRevisionArchive(projectId: string, sceneId: string, revisionsInput: readonly ModelRevision[]): string {
  const revisions = revisionsInput.map(validRevision);
  if (revisions.length > MAX_REVISIONS) throw Error(`A model history can store at most ${MAX_REVISIONS} revisions.`);
  if (revisions.some(revision => revision.identity.projectId !== projectId || revision.identity.sceneId !== sceneId)) throw Error("A model revision belongs to a different project or scene.");
  if (new Set(revisions.map(revision => revision.id)).size !== revisions.length) throw Error("Model revision identities must be unique.");
  const raw = JSON.stringify({ format: MODEL_REVISIONS_FORMAT, projectId, sceneId, revisions });
  if (raw.length > MAX_ARCHIVE_CHARS) throw Error("Model revision history exceeds its 4 MB local storage limit.");
  return raw;
}

export function parseModelRevisionArchive(raw: string, projectId: string, sceneId: string): ModelRevision[] {
  if (raw.length > MAX_ARCHIVE_CHARS) throw Error("Model revision history exceeds its 4 MB local storage limit.");
  let value: unknown;
  try { value = JSON.parse(raw); } catch { throw Error("Model revision history is not valid JSON."); }
  const archive = archiveSchema.parse(value);
  if (archive.projectId !== projectId) throw Error("Model revision history belongs to a different project.");
  if (archive.sceneId !== sceneId) throw Error("Model revision history belongs to a different scene.");
  return archive.revisions.map(validRevision);
}

export function readModelRevisions(storage: ModelRevisionStorage | null, projectId: string, sceneId: string): ModelRevision[] {
  if (!storage) return [];
  const raw = storage.getItem(modelRevisionStorageKey(projectId, sceneId));
  return raw === null ? [] : parseModelRevisionArchive(raw, projectId, sceneId);
}

export function writeModelRevisions(storage: ModelRevisionStorage | null, projectId: string, sceneId: string, revisions: readonly ModelRevision[]): boolean {
  try {
    if (!storage) return false;
    const key = modelRevisionStorageKey(projectId, sceneId);
    const existing = storage.getItem(key);
    // Do not replace bytes that this reader cannot validate. A failed parse is a held data error, not an empty revision list.
    if (existing !== null) parseModelRevisionArchive(existing, projectId, sceneId);
    storage.setItem(key, modelRevisionArchive(projectId, sceneId, revisions));
    return true;
  } catch { return false; }
}
