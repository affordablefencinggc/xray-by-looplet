import { z } from "zod";

export const COLLAB_PINS_DB = "xray-collaboration-pins-v1";
export const COLLAB_PINS_STORE = "pins";
export const COLLAB_PINS_SCHEMA = "xray.collaboration-pins/v1" as const;
export const COLLAB_PINS_BUNDLE_SCHEMA = "xray.collaboration-pins-bundle/v1" as const;
export const MAX_PINS_PER_PROJECT = 250;
export const MAX_PIN_BUNDLE_BYTES = 2 * 1024 * 1024;

const finite = z.number().finite().min(-1e7).max(1e7);

export const pinStatusSchema = z.enum(["pending", "approved", "denied"]);
export type PinStatus = z.infer<typeof pinStatusSchema>;

export const pinCategorySchema = z.enum(["review", "client-approval", "variation", "rfi", "defect"]);
export type PinCategory = z.infer<typeof pinCategorySchema>;

export const pinSurfaceSchema = z.enum(["2d-plan", "3d-model"]);
export type PinSurface = z.infer<typeof pinSurfaceSchema>;

export const pinCommentSchema = z
  .object({
    id: z.string().min(1).max(100),
    author: z.string().trim().min(1).max(80),
    role: z.enum(["staff", "client"]),
    text: z.string().trim().min(1).max(1000),
    at: z.string().datetime({ offset: true }),
  })
  .strict();
export type PinComment = z.infer<typeof pinCommentSchema>;

export const pinDecisionSchema = z
  .object({
    status: z.enum(["approved", "denied"]),
    by: z.string().trim().min(1).max(80),
    at: z.string().datetime({ offset: true }),
    note: z.string().trim().max(500),
  })
  .strict();
export type PinDecision = z.infer<typeof pinDecisionSchema>;

export const collaborationPinSchema = z
  .object({
    id: z.string().min(1).max(100),
    number: z.number().int().positive().max(9999),
    projectId: z.string().min(1).max(120),
    surface: pinSurfaceSchema,
    /** [xMm, yMm] for 2d-plan, or [xM, yM, zM] for 3d-model */
    position: z.union([z.tuple([finite, finite]), z.tuple([finite, finite, finite])]),
    levelId: z.string().max(100).optional(),
    partId: z.string().max(120).optional(),
    designRevision: z.number().int().positive().optional(),
    title: z.string().trim().min(1).max(140),
    category: pinCategorySchema,
    status: pinStatusSchema,
    author: z.string().trim().min(1).max(80),
    assignee: z.string().trim().max(80),
    shareWithClient: z.boolean(),
    decision: pinDecisionSchema.nullable(),
    comments: z.array(pinCommentSchema).max(100),
    createdAt: z.string().datetime({ offset: true }),
    updatedAt: z.string().datetime({ offset: true }),
  })
  .strict();

export type CollaborationPin = z.infer<typeof collaborationPinSchema>;

export const projectPinsRecordSchema = z
  .object({
    schema: z.literal(COLLAB_PINS_SCHEMA),
    projectId: z.string().min(1).max(120),
    pins: z.array(collaborationPinSchema).max(MAX_PINS_PER_PROJECT),
    updatedAt: z.string().datetime({ offset: true }),
  })
  .strict();

export const pinsBundleSchema = z
  .object({
    schema: z.literal(COLLAB_PINS_BUNDLE_SCHEMA),
    exportedAt: z.string().datetime({ offset: true }),
    projectId: z.string().min(1).max(120),
    projectName: z.string().trim().min(1).max(200),
    pins: z.array(collaborationPinSchema).max(MAX_PINS_PER_PROJECT),
  })
  .strict();

export type PinsBundle = z.infer<typeof pinsBundleSchema>;

function makeId(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function nextPinNumber(existing: readonly CollaborationPin[]): number {
  let max = 0;
  for (const p of existing) if (p.number > max) max = p.number;
  return max + 1;
}

export function createCollaborationPin(
  existing: readonly CollaborationPin[],
  input: {
    projectId: string;
    surface: PinSurface;
    position: [number, number] | [number, number, number];
    title: string;
    note?: string;
    category?: PinCategory;
    author?: string;
    assignee?: string;
    shareWithClient?: boolean;
    levelId?: string;
    partId?: string;
    designRevision?: number;
  },
  now = new Date(),
): CollaborationPin {
  const iso = now.toISOString();
  const author = (input.author ?? "Staff").trim() || "Staff";
  const initialNote = (input.note ?? "").trim();
  const comments: PinComment[] = initialNote
    ? [{ id: makeId("cmt"), author, role: "staff", text: initialNote, at: iso }]
    : [];
  return collaborationPinSchema.parse({
    id: makeId("pin"),
    number: nextPinNumber(existing),
    projectId: input.projectId,
    surface: input.surface,
    position: input.position,
    ...(input.levelId ? { levelId: input.levelId } : {}),
    ...(input.partId ? { partId: input.partId } : {}),
    ...(input.designRevision ? { designRevision: input.designRevision } : {}),
    title: input.title.trim().slice(0, 140) || `Tag #${nextPinNumber(existing)}`,
    category: input.category ?? "review",
    status: "pending",
    author,
    assignee: (input.assignee ?? "").trim().slice(0, 80),
    shareWithClient: Boolean(input.shareWithClient),
    decision: null,
    comments,
    createdAt: iso,
    updatedAt: iso,
  });
}

export function addPinComment(
  pin: CollaborationPin,
  input: { author: string; role: "staff" | "client"; text: string },
  now = new Date(),
): CollaborationPin {
  const cleanText = input.text.trim();
  if (!cleanText) throw new Error("Enter a comment before posting.");
  const iso = now.toISOString();
  const nextComment = pinCommentSchema.parse({
    id: makeId("cmt"),
    author: input.author.trim() || (input.role === "client" ? "Client" : "Staff"),
    role: input.role,
    text: cleanText.slice(0, 1000),
    at: iso,
  });
  return collaborationPinSchema.parse({
    ...pin,
    comments: [...pin.comments, nextComment],
    updatedAt: iso,
  });
}

export function decideCollaborationPin(
  pin: CollaborationPin,
  input: { status: "approved" | "denied"; by: string; note?: string },
  now = new Date(),
): CollaborationPin {
  const by = input.by.trim();
  if (!by) throw new Error("Enter the reviewer's name before recording an approval or denial.");
  const iso = now.toISOString();
  const note = (input.note ?? "").trim().slice(0, 500);
  const verb = input.status === "approved" ? "Approved" : "Denied";
  const auditComment = pinCommentSchema.parse({
    id: makeId("cmt"),
    author: by,
    role: pin.shareWithClient ? "client" : "staff",
    text: note ? `${verb}: ${note}` : `${verb} by ${by}.`,
    at: iso,
  });
  return collaborationPinSchema.parse({
    ...pin,
    status: input.status,
    decision: { status: input.status, by, at: iso, note },
    comments: [...pin.comments, auditComment],
    updatedAt: iso,
  });
}

export function reopenCollaborationPin(pin: CollaborationPin, by: string, now = new Date()): CollaborationPin {
  const iso = now.toISOString();
  const actor = by.trim() || "Staff";
  return collaborationPinSchema.parse({
    ...pin,
    status: "pending",
    decision: null,
    comments: [
      ...pin.comments,
      { id: makeId("cmt"), author: actor, role: "staff", text: `Reopened for review by ${actor}.`, at: iso },
    ],
    updatedAt: iso,
  });
}

export function pinCounts(pins: readonly CollaborationPin[]) {
  let pending = 0;
  let approved = 0;
  let denied = 0;
  let clientDemo = 0;
  for (const p of pins) {
    if (p.status === "pending") pending += 1;
    else if (p.status === "approved") approved += 1;
    else denied += 1;
    if (p.shareWithClient) clientDemo += 1;
  }
  return { total: pins.length, pending, approved, denied, clientDemo };
}

export function filterCollaborationPins(
  pins: readonly CollaborationPin[],
  statusFilter: "all" | PinStatus,
  clientOnly = false,
): CollaborationPin[] {
  return pins.filter((p) => {
    if (statusFilter !== "all" && p.status !== statusFilter) return false;
    if (clientOnly && !p.shareWithClient) return false;
    return true;
  });
}

export function exportPinsBundleJson(
  projectId: string,
  projectName: string,
  pins: readonly CollaborationPin[],
  now = new Date(),
): string {
  const payload = pinsBundleSchema.parse({
    schema: COLLAB_PINS_BUNDLE_SCHEMA,
    exportedAt: now.toISOString(),
    projectId,
    projectName: projectName.trim() || "X-Ray project",
    pins: [...pins],
  });
  return JSON.stringify(payload, null, 2);
}

export function parsePinsBundleJson(raw: string, targetProjectId: string): CollaborationPin[] {
  if (new TextEncoder().encode(raw).length > MAX_PIN_BUNDLE_BYTES) {
    throw new Error("Pin review package exceeds the 2 MB limit.");
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error("Pin review package is not valid JSON.");
  }
  const checked = pinsBundleSchema.safeParse(parsed);
  if (!checked.success) {
    throw new Error("Pin review package format is invalid or unsupported.");
  }
  return checked.data.pins.map((pin) => ({ ...pin, projectId: targetProjectId }));
}

export function buildClientDemoSummary(projectName: string, pins: readonly CollaborationPin[]): string {
  const lines = [`X-Ray Review & Approval Summary — ${projectName || "Project"}`];
  const counts = pinCounts(pins);
  lines.push(`Tags: ${counts.total} total · ${counts.pending} pending · ${counts.approved} approved · ${counts.denied} denied`);
  lines.push("");
  for (const p of pins) {
    const statusLabel = p.status.toUpperCase();
    const who = p.decision ? ` (${p.decision.by})` : p.assignee ? ` [assigned: ${p.assignee}]` : "";
    lines.push(`#${p.number} [${statusLabel}] ${p.title} (${p.surface === "3d-model" ? "3D Model" : "2D Plan"})${who}`);
    const last = p.comments.at(-1);
    if (last) lines.push(`   Latest (${last.author}): ${last.text}`);
  }
  return lines.join("\n");
}

function openPinsDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB is unavailable in this environment."));
      return;
    }
    const req = indexedDB.open(COLLAB_PINS_DB, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(COLLAB_PINS_STORE)) {
        db.createObjectStore(COLLAB_PINS_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("Could not open approval tags database."));
  });
}

export async function loadProjectPins(
  projectId: string,
): Promise<{ pins: CollaborationPin[]; error: string | null }> {
  if (!projectId || typeof indexedDB === "undefined") return { pins: [], error: null };
  let db: IDBDatabase | null = null;
  try {
    db = await openPinsDb();
    const raw = await new Promise<unknown>((resolve, reject) => {
      const tx = db!.transaction(COLLAB_PINS_STORE, "readonly");
      const req = tx.objectStore(COLLAB_PINS_STORE).get(projectId);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error ?? new Error("Could not read project approval tags."));
    });
    if (raw === undefined || raw === null) return { pins: [], error: null };
    const decoded = typeof raw === "string" ? JSON.parse(raw) : raw;
    const parsed = projectPinsRecordSchema.safeParse(decoded);
    if (!parsed.success || parsed.data.projectId !== projectId) {
      return { pins: [], error: "Saved approval tags for this project could not be read and were left untouched." };
    }
    return { pins: parsed.data.pins, error: null };
  } catch {
    return { pins: [], error: "Saved approval tags could not be read on this device." };
  } finally {
    db?.close();
  }
}

export async function saveProjectPins(
  projectId: string,
  pins: readonly CollaborationPin[],
  now = new Date(),
): Promise<{ ok: boolean; error: string | null }> {
  if (!projectId) return { ok: false, error: "Project identity is required to save approval tags." };
  if (typeof indexedDB === "undefined") return { ok: true, error: null };
  const record = projectPinsRecordSchema.parse({
    schema: COLLAB_PINS_SCHEMA,
    projectId,
    pins: pins.slice(0, MAX_PINS_PER_PROJECT),
    updatedAt: now.toISOString(),
  });
  let db: IDBDatabase | null = null;
  try {
    db = await openPinsDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db!.transaction(COLLAB_PINS_STORE, "readwrite");
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("Could not save approval tags."));
      tx.onabort = () => reject(tx.error ?? new Error("Could not save approval tags."));
      tx.objectStore(COLLAB_PINS_STORE).put(JSON.stringify(record), projectId);
    });
    emitPinsUpdated(projectId);
    return { ok: true, error: null };
  } catch {
    return { ok: false, error: "Storage is full or unavailable. Approval tags could not be saved." };
  } finally {
    db?.close();
  }
}

export type ProjectPinsRecord = z.infer<typeof projectPinsRecordSchema>;

/**
 * Validates a backed-up 2D/3D approval tags JSON record against its owning project.
 * Returns `null` when absent; throws on malformed JSON, schema violations, or foreign project IDs.
 */
export function validateBackedUpCollaborationPins(
  raw: string | null | undefined,
  projectId: string,
): ProjectPinsRecord | null {
  if (raw == null) return null;
  let decoded: unknown;
  try {
    decoded = JSON.parse(raw);
  } catch {
    throw Error("Approval tags are not valid JSON.");
  }
  const parsed = projectPinsRecordSchema.safeParse(decoded);
  if (!parsed.success) {
    throw Error("Approval tags failed backup format verification.");
  }
  if (parsed.data.projectId !== projectId || parsed.data.pins.some((pin) => pin.projectId !== projectId)) {
    throw Error("Approval tags belong to a different project.");
  }
  return parsed.data;
}

/**
 * Reads the exact stored raw JSON string for a project's 2D/3D approval tags from IndexedDB.
 * Returns `null` when absent or when IndexedDB is unavailable; throws if stored bytes are unreadable.
 */
export async function readRawProjectPins(projectId: string): Promise<string | null> {
  if (!projectId || typeof indexedDB === "undefined") return null;
  let db: IDBDatabase | null = null;
  try {
    db = await openPinsDb();
    const raw = await new Promise<unknown>((resolve, reject) => {
      const tx = db!.transaction(COLLAB_PINS_STORE, "readonly");
      const req = tx.objectStore(COLLAB_PINS_STORE).get(projectId);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error ?? new Error("Could not read project approval tags."));
    });
    if (raw === undefined || raw === null) return null;
    if (typeof raw !== "string") throw new Error("Approval tags storage is unreadable.");
    return raw;
  } finally {
    db?.close();
  }
}

const PINS_UPDATED_EVENT = "xray:collab-pins-updated";
const JUMP_TO_PIN_EVENT = "xray:collab-pin-jump";

export function emitPinsUpdated(projectId: string): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(PINS_UPDATED_EVENT, { detail: { projectId } }));
}

export function subscribePinsUpdated(projectId: string, onUpdate: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = (ev: Event) => {
    const detail = (ev as CustomEvent<{ projectId?: string }>).detail;
    if (!detail?.projectId || detail.projectId === projectId) onUpdate();
  };
  window.addEventListener(PINS_UPDATED_EVENT, handler);
  return () => window.removeEventListener(PINS_UPDATED_EVENT, handler);
}

export function emitJumpToPin(pin: CollaborationPin): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(JUMP_TO_PIN_EVENT, { detail: pin }));
}

export function subscribeJumpToPin(onJump: (pin: CollaborationPin) => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = (ev: Event) => {
    const pin = (ev as CustomEvent<CollaborationPin>).detail;
    if (pin && typeof pin.id === "string") onJump(pin);
  };
  window.addEventListener(JUMP_TO_PIN_EVENT, handler);
  return () => window.removeEventListener(JUMP_TO_PIN_EVENT, handler);
}
