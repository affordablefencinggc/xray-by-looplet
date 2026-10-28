import { sha256Hex } from "../architect/designedScene.ts";
import { ORIGINAL_RETENTION_DAYS, retentionOf, type Retention } from "./retention.ts";

/**
 * B-14: an audit record for the one-way upgrades of stored records, plus a guarded reversal. Two kinds share one history:
 *  - "project-record": the project record's legacy (schema 1) to current (schema 2) upgrade. The legacy slot keeps the
 *    original bytes; the entry records their SHA-256 and size.
 *  - "module-record": a module record that is upgraded in place under the same key (the source takeoff, v1 to v2). The
 *    original bytes are first copied to an archive key, then the entry is written, and only then is the record rewritten.
 * The entry records the original's SHA-256 and size, the result's SHA-256 and revision, and the time. Reversal needs the
 * original bytes to still match; later edits are only discarded when the caller says so, and are then archived byte for byte.
 * Entries are append-only history and survive clearing the record. Discarding the original is a separate, confirmed step
 * that ends reversibility. A kept original has a retention period (ORIGINAL_RETENTION_DAYS): the period only says when
 * discarding is due, nothing is discarded by itself.
 */
type ReadWrite = Pick<Storage, "getItem" | "setItem">;
type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;
export type MigrationSlots = { main: string; legacy: string };
export type MigrationStatus = "pending" | "applied" | "reversed" | "original-discarded";
export type MigrationKind = "project-record" | "module-record";
export type MigrationAuditEntry = {
  id: string; kind: MigrationKind; projectId: string; fromVersion: number; toVersion: number; migratedAt: string;
  originalKey: string; originalSha256: string; originalBytes: number; resultSha256: string; resultBytes: number; resultRevision: number;
  status: MigrationStatus; reversedAt?: string; discardedAt?: string; laterEditsKey?: string; laterEditsSha256?: string;
  /** Module records only: which module, and the key its record lives under (the same key before and after the upgrade). */
  module?: string; mainKey?: string;
};
type AuditDocument = { schema: "xray.migration-audit/v1"; projectId: string; entries: MigrationAuditEntry[] };

const SCHEMA = "xray.migration-audit/v1" as const;
export const DISCARD_ORIGINAL_CONFIRMATION = "discard original";
export const migrationAuditKey = (projectId: string) => `xray:migration-audit:v1:${encodeURIComponent(projectId)}`;
/** The archived original lives under the audit record's own key family, so it is covered wherever the audit record is. */
export const moduleOriginalKey = (projectId: string, module: string, entryId: string) => `${migrationAuditKey(projectId)}:original:${module}:${encodeURIComponent(entryId)}`;
const bytesOf = (text: string) => new TextEncoder().encode(text).length;

function readDocument(storage: Pick<Storage, "getItem">, projectId: string): AuditDocument {
  const raw = storage.getItem(migrationAuditKey(projectId));
  if (raw === null) return { schema: SCHEMA, projectId, entries: [] };
  const parsed = JSON.parse(raw) as AuditDocument;
  if (parsed?.schema !== SCHEMA || parsed.projectId !== projectId || !Array.isArray(parsed.entries)) throw Error("The migration audit record is unreadable.");
  return parsed;
}
function writeDocument(storage: ReadWrite, doc: AuditDocument) {
  const text = JSON.stringify(doc);
  storage.setItem(migrationAuditKey(doc.projectId), text);
  if (storage.getItem(migrationAuditKey(doc.projectId)) !== text) throw Error("The migration audit record could not be verified after writing.");
}
/** Entries written before module records existed have no kind; they are project records. */
const kindOf = (entry: MigrationAuditEntry): MigrationKind => entry.kind ?? "project-record";

export function readMigrationAudit(storage: Pick<Storage, "getItem">, projectId: string): MigrationAuditEntry[] {
  try { return readDocument(storage, projectId).entries.map(entry => ({ ...entry, kind: kindOf(entry) })); } catch { return []; }
}

/** Called before the first v2 write of a migrated project. Throws if the audit cannot be stored, so the save is refused. */
export function beginMigrationAudit(storage: ReadWrite, input: { projectId: string; legacyKey: string; legacyRaw: string; fromVersion: number; toVersion: number; serialized: string; resultRevision: number; now: string; makeId?: () => string }): string {
  const doc = readDocument(storage, input.projectId);
  const originalSha256 = sha256Hex(input.legacyRaw), resultSha256 = sha256Hex(input.serialized);
  const fields = { originalKey: input.legacyKey, originalSha256, originalBytes: bytesOf(input.legacyRaw), resultSha256, resultBytes: bytesOf(input.serialized), resultRevision: input.resultRevision };
  const pending = doc.entries.find(entry => kindOf(entry) === "project-record" && entry.status === "pending" && entry.originalSha256 === originalSha256);
  if (pending) Object.assign(pending, fields, { migratedAt: input.now });
  else doc.entries.push({ id: input.makeId?.() ?? crypto.randomUUID(), kind: "project-record", projectId: input.projectId, fromVersion: input.fromVersion, toVersion: input.toVersion,
    migratedAt: input.now, status: "pending", ...fields });
  writeDocument(storage, doc);
  return (pending ?? doc.entries[doc.entries.length - 1]).id;
}

export type ModuleUpgradeInput = { projectId: string; module: string; mainKey: string; originalRaw: string; resultRaw: string; fromVersion: number; toVersion: number; resultRevision: number; now: string; makeId?: () => string };
/**
 * Called before a module record is upgraded in place. The original bytes are archived (and read back) first, then the
 * entry is written. Throws, leaving no archive and no entry, if either cannot be stored, so the upgrading save is refused.
 */
export function beginModuleUpgradeAudit(storage: ReadWrite & Partial<Pick<Storage, "removeItem">>, input: ModuleUpgradeInput): string {
  const originalSha256 = sha256Hex(input.originalRaw), resultSha256 = sha256Hex(input.resultRaw);
  const doc = readDocument(storage, input.projectId);
  // A pending entry for the same original (an earlier attempt that never completed) is reused with its own archive. Every new
  // entry gets an archive of its own, keyed by the entry, so two upgrades of the same bytes never share one: discarding one
  // entry's original can never remove another's.
  const pending = doc.entries.find(entry => kindOf(entry) === "module-record" && entry.module === input.module && entry.status === "pending" && entry.originalSha256 === originalSha256);
  const id = pending?.id ?? input.makeId?.() ?? crypto.randomUUID();
  const archiveKey = pending?.originalKey ?? moduleOriginalKey(input.projectId, input.module, id);
  const hadArchive = storage.getItem(archiveKey) !== null;
  try {
    if (!hadArchive) {
      storage.setItem(archiveKey, input.originalRaw);
      if (storage.getItem(archiveKey) !== input.originalRaw) throw Error("The original record could not be archived and verified.");
    } else if (storage.getItem(archiveKey) !== input.originalRaw) throw Error("An archived original with the same name holds different bytes; the upgrade was not recorded.");
    const fields = { originalKey: archiveKey, originalSha256, originalBytes: bytesOf(input.originalRaw), resultSha256, resultBytes: bytesOf(input.resultRaw), resultRevision: input.resultRevision, module: input.module, mainKey: input.mainKey };
    if (pending) Object.assign(pending, fields, { migratedAt: input.now });
    else doc.entries.push({ id, kind: "module-record", projectId: input.projectId, fromVersion: input.fromVersion, toVersion: input.toVersion, migratedAt: input.now, status: "pending", ...fields });
    writeDocument(storage, doc);
    return id;
  } catch (error) {
    if (!hadArchive) { try { storage.removeItem?.(archiveKey); } catch { /* nothing more to undo */ } }
    throw error;
  }
}

export function markMigrationApplied(storage: ReadWrite, projectId: string, id: string) {
  const doc = readDocument(storage, projectId), entry = doc.entries.find(item => item.id === id);
  if (!entry || entry.status !== "pending") return;
  entry.status = "applied";
  writeDocument(storage, doc);
}

export type ReverseOptions = { discardLaterEdits?: boolean };
export function reverseProjectMigration(storage: StorageLike, slots: MigrationSlots, projectId: string, now: string, options: ReverseOptions = {}): { reversed: boolean; reason?: string } {
  const doc = readDocument(storage, projectId), entry = [...doc.entries].reverse().find(item => kindOf(item) === "project-record" && item.status !== "pending") ?? null;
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

/**
 * Reverses one module record upgrade: the archived original bytes go back under the module's own key. Refused when the
 * archive is gone or changed, and when the record was edited since unless the caller confirms (the edits are archived first).
 */
export function reverseModuleMigration(storage: StorageLike, projectId: string, id: string, now: string, options: ReverseOptions = {}): { reversed: boolean; reason?: string } {
  const doc = readDocument(storage, projectId), entry = doc.entries.find(item => item.id === id && kindOf(item) === "module-record") ?? null;
  if (!entry || !entry.mainKey) return { reversed: false, reason: "This upgrade is not recorded." };
  if (entry.status === "reversed") return { reversed: false, reason: "This upgrade was already reversed." };
  if (entry.status === "original-discarded") return { reversed: false, reason: "The original record was discarded, so this upgrade can no longer be reversed." };
  if (entry.status === "pending") return { reversed: false, reason: "This upgrade was started but never confirmed, so the record was not changed and there is nothing to reverse." };
  const original = storage.getItem(entry.originalKey);
  if (original === null) return { reversed: false, reason: "The original record is no longer stored, so the upgrade cannot be reversed." };
  if (sha256Hex(original) !== entry.originalSha256) return { reversed: false, reason: "The stored original record has changed since the upgrade, so it will not be restored." };
  const main = storage.getItem(entry.mainKey);
  let archived: { key: string; sha256: string } | null = null;
  if (main !== null && sha256Hex(main) !== entry.resultSha256) {
    if (!options.discardLaterEdits) return { reversed: false, reason: "The record was edited since it was upgraded. Reversing would discard those edits; confirm that to continue, and they will be archived." };
    archived = { key: `${migrationAuditKey(projectId)}:later:${entry.id}`, sha256: sha256Hex(main) };
    storage.setItem(archived.key, main);
    if (storage.getItem(archived.key) !== main) return { reversed: false, reason: "The later edits could not be archived, so nothing was changed." };
  }
  storage.setItem(entry.mainKey, original);
  if (storage.getItem(entry.mainKey) !== original) return { reversed: false, reason: "The original record could not be written back and verified, so the upgrade was not reversed." };
  entry.status = "reversed"; entry.reversedAt = now;
  if (archived) { entry.laterEditsKey = archived.key; entry.laterEditsSha256 = archived.sha256; }
  writeDocument(storage, doc);
  return { reversed: true };
}

/** Irreversible: removes the stored original record. The audit entry stays. */
export function discardMigrationOriginal(storage: StorageLike, slots: MigrationSlots, projectId: string, confirmation: string, now: string) {
  if (confirmation !== DISCARD_ORIGINAL_CONFIRMATION) throw Error(`Type ${DISCARD_ORIGINAL_CONFIRMATION} to confirm. Nothing was changed.`);
  const doc = readDocument(storage, projectId), entry = [...doc.entries].reverse().find(item => kindOf(item) === "project-record" && item.status === "applied");
  if (!entry) throw Error("There is no applied upgrade whose original can be discarded.");
  storage.removeItem(slots.legacy);
  entry.status = "original-discarded"; entry.discardedAt = now;
  writeDocument(storage, doc);
}

/** Irreversible: removes one module upgrade's archived original. The audit entry stays. */
export function discardModuleOriginal(storage: StorageLike, projectId: string, id: string, confirmation: string, now: string) {
  if (confirmation !== DISCARD_ORIGINAL_CONFIRMATION) throw Error(`Type ${DISCARD_ORIGINAL_CONFIRMATION} to confirm. Nothing was changed.`);
  const doc = readDocument(storage, projectId), entry = doc.entries.find(item => item.id === id && kindOf(item) === "module-record" && item.status === "applied");
  if (!entry) throw Error("There is no applied upgrade whose original can be discarded.");
  storage.removeItem(entry.originalKey);
  entry.status = "original-discarded"; entry.discardedAt = now;
  writeDocument(storage, doc);
}

/** The retention period of a kept original: only an applied upgrade still holds one. */
export function originalRetention(entry: MigrationAuditEntry, now: Date): Retention | null {
  return entry.status === "applied" ? retentionOf(entry.migratedAt, ORIGINAL_RETENTION_DAYS, now) : null;
}
