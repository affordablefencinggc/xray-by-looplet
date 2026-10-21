import { sha256Hex } from "../architect/designedScene.ts";

/**
 * B-14: an audit record for the one-way project upgrade from the legacy (schema 1) record to the current one, plus a
 * guarded reversal. The original bytes are never rewritten: the legacy slot keeps them, and the audit entry records their
 * SHA-256 and size, the result's SHA-256 and revision, and the time. Reversal needs those original bytes to still match;
 * later edits are only discarded when the caller says so, and are then archived byte for byte. Entries are append-only
 * history and survive clearing the project record. Discarding the original is a separate, confirmed step that ends reversibility.
 */
type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;
export type MigrationSlots = { main: string; legacy: string };
export type MigrationStatus = "pending" | "applied" | "reversed" | "original-discarded";
export type MigrationAuditEntry = {
  id: string; kind: "project-record"; projectId: string; fromVersion: number; toVersion: number; migratedAt: string;
  originalKey: string; originalSha256: string; originalBytes: number; resultSha256: string; resultBytes: number; resultRevision: number;
  status: MigrationStatus; reversedAt?: string; discardedAt?: string; laterEditsKey?: string; laterEditsSha256?: string;
};
type AuditDocument = { schema: "xray.migration-audit/v1"; projectId: string; entries: MigrationAuditEntry[] };

const SCHEMA = "xray.migration-audit/v1" as const;
export const DISCARD_ORIGINAL_CONFIRMATION = "discard original";
export const migrationAuditKey = (projectId: string) => `xray:migration-audit:v1:${encodeURIComponent(projectId)}`;
const bytesOf = (text: string) => new TextEncoder().encode(text).length;

function readDocument(storage: StorageLike, projectId: string): AuditDocument {
  const raw = storage.getItem(migrationAuditKey(projectId));
  if (raw === null) return { schema: SCHEMA, projectId, entries: [] };
  const parsed = JSON.parse(raw) as AuditDocument;
  if (parsed?.schema !== SCHEMA || parsed.projectId !== projectId || !Array.isArray(parsed.entries)) throw Error("The migration audit record is unreadable.");
  return parsed;
}
function writeDocument(storage: StorageLike, doc: AuditDocument) {
  const text = JSON.stringify(doc);
  storage.setItem(migrationAuditKey(doc.projectId), text);
  if (storage.getItem(migrationAuditKey(doc.projectId)) !== text) throw Error("The migration audit record could not be verified after writing.");
}

export function readMigrationAudit(storage: StorageLike, projectId: string): MigrationAuditEntry[] {
  try { return readDocument(storage, projectId).entries; } catch { return []; }
}

/** Called before the first v2 write of a migrated project. Throws if the audit cannot be stored, so the save is refused. */
export function beginMigrationAudit(storage: StorageLike, input: { projectId: string; legacyKey: string; legacyRaw: string; fromVersion: number; toVersion: number; serialized: string; resultRevision: number; now: string; makeId?: () => string }): string {
  const doc = readDocument(storage, input.projectId);
  const originalSha256 = sha256Hex(input.legacyRaw), resultSha256 = sha256Hex(input.serialized);
  const fields = { originalKey: input.legacyKey, originalSha256, originalBytes: bytesOf(input.legacyRaw), resultSha256, resultBytes: bytesOf(input.serialized), resultRevision: input.resultRevision };
  const pending = doc.entries.find(entry => entry.status === "pending" && entry.originalSha256 === originalSha256);
  if (pending) Object.assign(pending, fields, { migratedAt: input.now });
  else doc.entries.push({ id: input.makeId?.() ?? crypto.randomUUID(), kind: "project-record", projectId: input.projectId, fromVersion: input.fromVersion, toVersion: input.toVersion,
    migratedAt: input.now, status: "pending", ...fields });
  writeDocument(storage, doc);
  return (pending ?? doc.entries[doc.entries.length - 1]).id;
}

export function markMigrationApplied(storage: StorageLike, projectId: string, id: string) {
  const doc = readDocument(storage, projectId), entry = doc.entries.find(item => item.id === id);
  if (!entry || entry.status !== "pending") return;
  entry.status = "applied";
  writeDocument(storage, doc);
}

export type ReverseOptions = { discardLaterEdits?: boolean };
export function reverseProjectMigration(storage: StorageLike, slots: MigrationSlots, projectId: string, now: string, options: ReverseOptions = {}): { reversed: boolean; reason?: string } {
  const doc = readDocument(storage, projectId), entry = [...doc.entries].reverse().find(item => item.status !== "pending") ?? null;
  if (!entry) return { reversed: false, reason: "This project has no recorded upgrade to reverse." };
  if (entry.status === "reversed") return { reversed: false, reason: "The latest upgrade was already reversed." };
  if (entry.status === "original-discarded") return { reversed: false, reason: "The original record was discarded, so this upgrade can no longer be reversed." };
  const original = storage.getItem(slots.legacy);
  if (original === null) return { reversed: false, reason: "The original project record is no longer stored, so the upgrade cannot be reversed." };
  if (sha256Hex(original) !== entry.originalSha256) return { reversed: false, reason: "The stored original project record has changed since the upgrade, so it will not be restored." };
  const main = storage.getItem(slots.main);
  let archived: { key: string; sha256: string } | null = null;
  if (main !== null && sha256Hex(main) !== entry.resultSha256) {
    if (!options.discardLaterEdits) return { reversed: false, reason: "The project was edited since it was upgraded. Reversing would discard those edits; confirm that to continue, and they will be archived." };
    archived = { key: `${migrationAuditKey(projectId)}:later:${entry.id}`, sha256: sha256Hex(main) };
    storage.setItem(archived.key, main);
    if (storage.getItem(archived.key) !== main) return { reversed: false, reason: "The later edits could not be archived, so nothing was changed." };
  }
  storage.removeItem(slots.main);
  entry.status = "reversed"; entry.reversedAt = now;
  if (archived) { entry.laterEditsKey = archived.key; entry.laterEditsSha256 = archived.sha256; }
  writeDocument(storage, doc);
  return { reversed: true };
}

/** Irreversible: removes the stored original record. The audit entry stays. */
export function discardMigrationOriginal(storage: StorageLike, slots: MigrationSlots, projectId: string, confirmation: string, now: string) {
  if (confirmation !== DISCARD_ORIGINAL_CONFIRMATION) throw Error(`Type ${DISCARD_ORIGINAL_CONFIRMATION} to confirm. Nothing was changed.`);
  const doc = readDocument(storage, projectId), entry = [...doc.entries].reverse().find(item => item.status === "applied");
  if (!entry) throw Error("There is no applied upgrade whose original can be discarded.");
  storage.removeItem(slots.legacy);
  entry.status = "original-discarded"; entry.discardedAt = now;
  writeDocument(storage, doc);
}
