import { z } from "zod";
import { parseStoredModelViewRecord, type ModelViewSnapshot } from "./modelViewSnapshot.ts";

export const MODEL_PRESENTATION_FORMAT = "xray.model-presentation/v1" as const;
export const MODEL_PRESENTATION_STORAGE_PREFIX = "xray:model-presentation:v1:";
const MAX_COMMENTS = 100;
const MAX_DECISIONS = 100;
const MAX_CHARS = 1_000_000;
const safeId = z.string().trim().min(1).max(300);
const identitySchema = z.object({
  projectId: safeId, documentId: safeId, sourceSha256: z.string().regex(/^[a-f0-9]{64}$/),
  sceneId: safeId, sceneSha256: z.string().regex(/^[a-f0-9]{64}$/),
}).strict();
const commentSchema = z.object({
  id: safeId, author: z.string().trim().min(1).max(100), text: z.string().trim().min(1).max(2000),
  createdAt: z.string().datetime({ offset: true }),
}).strict();
const decisionSchema = z.object({
  decision: z.enum(["approved", "changes-requested"]), name: z.string().trim().min(1).max(100),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), recordedAt: z.string().datetime({ offset: true }),
}).strict();
const presentationSchema = z.object({
  schema: z.literal("xray.model-presentation/1"), id: safeId,
  projectId: safeId, documentId: safeId, sourceSha256: z.string().regex(/^[a-f0-9]{64}$/),
  sceneId: safeId, sceneSha256: z.string().regex(/^[a-f0-9]{64}$/),
  createdAt: z.string().datetime({ offset: true }), view: z.string().min(1).max(20_000),
  comments: z.array(commentSchema).max(MAX_COMMENTS), decisions: z.array(decisionSchema).max(MAX_DECISIONS),
}).strict().superRefine((presentation, context) => {
  presentation.decisions.forEach((decision, index) => {
    if (!validDate(decision.date)) context.addIssue({ code: "custom", path: ["decisions", index, "date"], message: "The decision date is not a real calendar date." });
  });
  if (new Set(presentation.comments.map(comment => comment.id)).size !== presentation.comments.length)
    context.addIssue({ code: "custom", path: ["comments"], message: "Presentation comment identities must be unique." });
});

export type ModelPresentationIdentity = Readonly<z.infer<typeof identitySchema>>;
export type ModelPresentationComment = Readonly<z.infer<typeof commentSchema>>;
export type ModelPresentationDecision = Readonly<z.infer<typeof decisionSchema>>;
export type ModelPresentation = Readonly<z.infer<typeof presentationSchema>>;
export type ModelPresentationStorage = Pick<Storage, "getItem" | "setItem">;

function validDate(value: string): boolean {
  const [year, month, day] = value.split("-").map(Number);
  const candidate = new Date(Date.UTC(year!, month! - 1, day!));
  return candidate.getUTCFullYear() === year && candidate.getUTCMonth() === month! - 1 && candidate.getUTCDate() === day;
}

function validatePresentation(value: unknown): ModelPresentation {
  const record = presentationSchema.parse(value);
  const view = parseStoredModelViewRecord(record.view, record.projectId, record.documentId, record.sourceSha256);
  if (!view || view.sceneId !== record.sceneId || view.sceneSha256 !== record.sceneSha256)
    throw Error("The presentation camera does not match this exact model revision.");
  return record;
}

export function createModelPresentation(identityInput: ModelPresentationIdentity, view: ModelViewSnapshot, options: { id: string; now: string }): ModelPresentation {
  const identity = identitySchema.parse(identityInput);
  if (view.projectId !== identity.projectId || view.documentId !== identity.documentId || view.sourceSha256 !== identity.sourceSha256 ||
      view.sceneId !== identity.sceneId || view.sceneSha256 !== identity.sceneSha256)
    throw Error("The current model view does not match the presented revision.");
  return validatePresentation({ schema: "xray.model-presentation/1", id: safeId.parse(options.id), ...identity,
    createdAt: z.string().datetime({ offset: true }).parse(options.now), view: JSON.stringify(view), comments: [], decisions: [] });
}

export function addPresentationComment(recordInput: ModelPresentation, input: { author: string; text: string }, options: { id: string; now: string }): ModelPresentation {
  const record = validatePresentation(recordInput);
  if (record.comments.length >= MAX_COMMENTS) throw Error(`A presentation can store at most ${MAX_COMMENTS} comments.`);
  const next = { ...record, comments: [...record.comments, commentSchema.parse({ id: options.id, author: input.author, text: input.text, createdAt: options.now })] };
  return validatePresentation(next);
}

export function recordPresentationDecision(recordInput: ModelPresentation, input: { decision: "approved" | "changes-requested"; name: string; date: string }, recordedAt: string): ModelPresentation {
  const record = validatePresentation(recordInput);
  if (record.decisions.length >= MAX_DECISIONS) throw Error(`A presentation can store at most ${MAX_DECISIONS} decisions.`);
  if (!validDate(input.date)) throw Error("The decision date is not a real calendar date.");
  return validatePresentation({ ...record, decisions: [...record.decisions, decisionSchema.parse({ ...input, recordedAt })] });
}

export function modelPresentationStorageKey(identityInput: ModelPresentationIdentity): string {
  const identity = identitySchema.parse(identityInput);
  return `${MODEL_PRESENTATION_STORAGE_PREFIX}${encodeURIComponent(identity.projectId)}:${encodeURIComponent(identity.documentId)}:${identity.sourceSha256}:${encodeURIComponent(identity.sceneId)}:${identity.sceneSha256}`;
}

export function modelPresentationArchive(recordInput: ModelPresentation): string {
  const raw = JSON.stringify(validatePresentation(recordInput));
  if (raw.length > MAX_CHARS) throw Error("Model presentation exceeds its 1 MB local storage limit.");
  return raw;
}

export function parseModelPresentation(raw: string): ModelPresentation {
  if (raw.length > MAX_CHARS) throw Error("Model presentation exceeds its 1 MB local storage limit.");
  let value: unknown;
  try { value = JSON.parse(raw); } catch { throw Error("Model presentation is not valid JSON."); }
  return validatePresentation(value);
}

export function readModelPresentation(storage: ModelPresentationStorage | null, identity: ModelPresentationIdentity): ModelPresentation | null {
  if (!storage) return null;
  const expected = identitySchema.parse(identity);
  const raw = storage.getItem(modelPresentationStorageKey(expected));
  if (raw === null) return null;
  const record = parseModelPresentation(raw);
  if (record.projectId !== expected.projectId || record.documentId !== expected.documentId || record.sourceSha256 !== expected.sourceSha256 ||
      record.sceneId !== expected.sceneId || record.sceneSha256 !== expected.sceneSha256)
    throw Error("Model presentation belongs to a different project, drawing or model revision.");
  return record;
}

export function writeModelPresentation(storage: ModelPresentationStorage | null, record: ModelPresentation): boolean {
  try {
    if (!storage) return false;
    const valid = validatePresentation(record);
    const identity = {
      projectId: valid.projectId,
      documentId: valid.documentId,
      sourceSha256: valid.sourceSha256,
      sceneId: valid.sceneId,
      sceneSha256: valid.sceneSha256,
    };
    const key = modelPresentationStorageKey(identity);
    const existing = storage.getItem(key);
    if (existing !== null) {
      const current = parseModelPresentation(existing);
      if (current.projectId !== identity.projectId || current.documentId !== identity.documentId || current.sourceSha256 !== identity.sourceSha256 ||
          current.sceneId !== identity.sceneId || current.sceneSha256 !== identity.sceneSha256) return false;
    }
    storage.setItem(key, modelPresentationArchive(valid));
    return true;
  } catch { return false; }
}
