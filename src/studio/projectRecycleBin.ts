import { isQuotaError } from "../lib/storageErrors.ts";
import { expandBinSlots, packBinSlots, readBinSlots } from "./persistence/binCompression.ts";
import { parseFencingJob } from "./domain.ts";
import type { PlanContentStore } from "./documentContract.ts";
import type { PhotoContentStore } from "./evidence.ts";
import { FENCING_JOB_STORAGE_KEY, LEGACY_FENCING_JOB_STORAGE_KEY } from "./persistence.ts";
import { BIN_RETENTION_DAYS, retentionOf, type Retention } from "./persistence/retention.ts";
import { forgetBinnedTab, rememberBinnedTab, restoreBinnedTab } from "./projectBinTabs.ts";
import { projectLocalKeys, type ProjectRecordStore } from "./projectData.ts";
import {
  PROJECT_REGISTRY_KEY, entriesNewestFirst, readRegistryStrict, readTabs, serializeRegistry, shelfKey, writeTabs,
  type ProjectRegistry, type ProjectSummary, type StorageLike,
} from "./projectRegistry.ts";

/** B-08: a recycle bin for whole projects. Binning only flags the registry; permanent delete is a separate, confirmed step. */
export type RecycleStorage = StorageLike & Pick<Storage, "length" | "key">;
export type LibraryView = "active" | "archived" | "bin";
/** The phrase that unlocks removing every project whose retention period has passed. Never run on its own. */
export const PURGE_EXPIRED_CONFIRMATION = "delete expired";

export function libraryEntries(registry: ProjectRegistry, view: LibraryView): ProjectSummary[] {
  return entriesNewestFirst(registry).filter(entry => view === "bin" ? Boolean(entry.deletedAt) : !entry.deletedAt && Boolean(entry.archived) === (view === "archived"));
}

/** A binned project is kept for BIN_RETENTION_DAYS. The period only says when it becomes eligible; it never deletes anything. */
export function binRetention(entry: ProjectSummary, now: Date): Retention {
  if (!entry.deletedAt) return { known: false, expiresAt: null, expired: false, daysLeft: 0 };
  return retentionOf(entry.deletedAt, BIN_RETENTION_DAYS, now);
}
export function expiredBinEntries(registry: ProjectRegistry, now: Date): ProjectSummary[] {
  return entriesNewestFirst(registry).filter(entry => Boolean(entry.deletedAt) && binRetention(entry, now).expired);
}

function guardedEntry(storage: StorageLike, id: string, expectedRegistryRaw: string | null) {
  if (storage.getItem(PROJECT_REGISTRY_KEY) !== expectedRegistryRaw) throw Error("The project library changed. Refresh it before trying again.");
  const registry = readRegistryStrict(storage);
  const entry = registry.entries.find(item => item.id === id);
  if (!entry) throw Error("This project is no longer listed. Refresh the library.");
  const main = storage.getItem(FENCING_JOB_STORAGE_KEY);
  if (!main) throw Error("The active project is not saved. Save it before managing projects.");
  if (parseFencingJob(JSON.parse(main)).id === id) throw Error("Open another project before removing this one.");
  return { registry, entry };
}

function shelfIsIntact(storage: StorageLike, id: string) {
  const shelf = storage.getItem(shelfKey(id));
  if (!shelf) return null;
  try {
    const text = readBinSlots(storage, id, shelf)[0].original;
    return parseFencingJob(text).id === id ? text : null;
  } catch { return null; }
}

function writeRegistry(storage: StorageLike, next: ProjectRegistry, expectedRaw: string | null, message: string) {
  if (storage.getItem(PROJECT_REGISTRY_KEY) !== expectedRaw) throw Error("Saved projects changed during review. Refresh the library.");
  const text = serializeRegistry(next);
  storage.setItem(PROJECT_REGISTRY_KEY, text);
  if (storage.getItem(PROJECT_REGISTRY_KEY) !== text) throw Error(message);
  return next;
}

/** One metadata write. No record, shelf, module or asset is removed or rewritten. */
export function moveProjectToBin(storage: StorageLike, id: string, expectedRegistryRaw: string | null, now: string): ProjectRegistry {
  const { registry, entry } = guardedEntry(storage, id, expectedRegistryRaw);
  if (entry.deletedAt) throw Error("This project is already in the recycle bin.");
  if (!shelfIsIntact(storage, id)) throw Error("This project's saved record is missing or unreadable. Nothing was changed.");
  const next = { ...registry, entries: registry.entries.map(item => item.id === id ? { ...item, deletedAt: now } : item) };
  const written = writeRegistry(storage, next, expectedRegistryRaw, "The move was not confirmed saved. Refresh the library to check its state.");
  rememberBinnedTab(storage, id); // B-08: the assistant prunes the tab of a binned project; Restore puts it back where it was
  return written;
}

/** Explicit opt-in. Binning alone never rewrites project records. */
export function compressBinnedProject(storage: RecycleStorage, id: string, expectedRegistryRaw: string | null): number {
  const { entry } = guardedEntry(storage, id, expectedRegistryRaw);
  if (!entry.deletedAt) throw Error("Only a project in the recycle bin can be compressed.");
  const raw = storage.getItem(shelfKey(id));
  if (!raw) throw Error("This project's saved record is missing.");
  return packBinSlots(storage, id, raw, expectedRegistryRaw);
}

export function restoreProjectFromBin(storage: StorageLike, id: string, expectedRegistryRaw: string | null): ProjectRegistry {
  const { registry, entry } = guardedEntry(storage, id, expectedRegistryRaw);
  if (!entry.deletedAt) throw Error("This project is not in the recycle bin.");
  const shelf = storage.getItem(shelfKey(id));
  if (!shelf) throw Error("This project's saved record is missing or unreadable. It was not restored.");
  const slots = readBinSlots(storage, id, shelf);
  if (parseFencingJob(slots[0].original).id !== id) throw Error("This project's identity could not be confirmed.");
  try { expandBinSlots(storage, slots, expectedRegistryRaw); }
  catch (error) {
    if (isQuotaError(error)) throw Error("More space is needed to restore this project. It stays in the bin. Compress another project and retry.");
    throw error;
  }
  const next = { ...registry, entries: registry.entries.map(item => { if (item.id !== id) return item; const { deletedAt: _gone, ...rest } = item; return rest; }) };
  const written = writeRegistry(storage, next, expectedRegistryRaw, "The restore was not confirmed saved. Refresh the library to check its state.");
  restoreBinnedTab(storage, id);
  return written;
}

export type PermanentDeleteStores = {
  plans: Pick<PlanContentStore, "remove">; photos: Pick<PhotoContentStore, "delete" | "list">;
  /** Everything else held outside localStorage for a project: materials, conversations, assistant files, work packets, saved sites. */
  records?: ProjectRecordStore[];
};
export type PermanentDeleteResult = { registry: ProjectRegistry; removedKeys: string[]; removedPlans: number; removedPhotos: number; removedRecords: { id: string; label: string; count: number }[] };

/**
 * After a B-14 upgrade the project's original record stays in the single legacy slot until it is discarded from that project's
 * upgrade history. Deleting the project deletes that history, so the kept original goes with it; another project's never does.
 */
function keptOriginalKeys(storage: StorageLike, id: string): string[] {
  const raw = storage.getItem(LEGACY_FENCING_JOB_STORAGE_KEY);
  if (raw === null) return [];
  try { const record = JSON.parse(raw) as { id?: unknown }; return record?.id === id ? [LEGACY_FENCING_JOB_STORAGE_KEY] : []; } catch { return []; }
}
const projectKeysToRemove = (storage: RecycleStorage, id: string) => [...projectLocalKeys(storage, id).filter(key => key !== shelfKey(id)), ...keptOriginalKeys(storage, id), shelfKey(id)];

/** What a permanent delete would remove, counted before anything is touched, so the review can say it exactly. */
export async function describeProjectDeletion(storage: RecycleStorage, id: string, stores: Pick<PermanentDeleteStores, "photos">, records: ProjectRecordStore[] = []):
  Promise<{ keys: number; plans: number; photos: number; records: { id: string; label: string; count: number }[] }> {
  const shelf = shelfIsIntact(storage, id);
  // The built-in sample drawing is not a stored original, so it is not counted.
  const plans = shelf ? new Set(parseFencingJob(JSON.parse(shelf)).documents.filter(document => document.source !== "sample").map(document => document.id)).size : 0;
  // Photos are counted from the photo records the project names, so opening the review never reads a photo's bytes.
  const job = shelf ? parseFencingJob(JSON.parse(shelf)) : null;
  const photos = job ? new Set([...job.photos, ...Object.values(job.documentWorkspaces ?? {}).flatMap(workspace => workspace.photos)].map(photo => photo.id)).size : 0;
  void stores;
  const keys = shelf ? projectKeysToRemove(storage, id).length : projectLocalKeys(storage, id).length + keptOriginalKeys(storage, id).length;
  return { keys, plans, photos, records: await Promise.all(records.map(async store => ({ id: store.id, label: store.label, count: await store.count(id) }))) };
}

/**
 * Removes a binned project. Assets go first, then the records held outside localStorage, then the per-project keys with the
 * shelf last, then the registry entry, so a failure leaves the project in the bin and the delete can be retried.
 */
async function removeBinnedProject(storage: RecycleStorage, id: string, expectedRegistryRaw: string | null, stores: PermanentDeleteStores, authorise: (entry: ProjectSummary) => void): Promise<PermanentDeleteResult> {
  const { registry, entry } = guardedEntry(storage, id, expectedRegistryRaw);
  if (!entry.deletedAt) throw Error("Move this project to the recycle bin first. Only a binned project can be deleted permanently.");
  authorise(entry);
  const shelf = shelfIsIntact(storage, id);
  if (!shelf) throw Error("This project's saved record is missing or unreadable, so its source files cannot be listed. Nothing was deleted.");
  const job = parseFencingJob(JSON.parse(shelf));
  const documentIds = [...new Set(job.documents.map(document => document.id))];
  const photoIds = [...new Set((await stores.photos.list(id)).map(photo => photo.id))];
  for (const documentId of documentIds) await stores.plans.remove(id, documentId);
  for (const photoId of photoIds) await stores.photos.delete(id, photoId);
  const removedRecords: PermanentDeleteResult["removedRecords"] = [];
  for (const store of stores.records ?? []) removedRecords.push({ id: store.id, label: store.label, count: await store.remove(id) });
  const keys = projectKeysToRemove(storage, id);
  for (const key of keys) storage.removeItem(key);
  const next = { ...registry, entries: registry.entries.filter(item => item.id !== id) };
  writeRegistry(storage, next, expectedRegistryRaw, "The delete was not confirmed saved. Refresh the library to check its state.");
  writeTabs(storage, readTabs(storage).filter(tab => tab !== id));
  forgetBinnedTab(storage, id);
  return { registry: next, removedKeys: keys, removedPlans: new Set(job.documents.filter(document => document.source !== "sample").map(document => document.id)).size, removedPhotos: photoIds.length, removedRecords };
}

/** Irreversible. Needs the project already in the bin and its exact name typed. */
export function permanentlyDeleteProject(storage: RecycleStorage, id: string, expectedRegistryRaw: string | null, typedName: string, stores: PermanentDeleteStores): Promise<PermanentDeleteResult> {
  return removeBinnedProject(storage, id, expectedRegistryRaw, stores, entry => { if (typedName !== entry.name) throw Error("Type the project name exactly to confirm. Nothing was deleted."); });
}

/**
 * Irreversible, and always explicit: removes every binned project whose retention period has passed, after the exact phrase
 * is typed. Nothing is ever purged by itself. A project that cannot be removed stays in the bin and is reported; the others go on.
 */
export async function purgeExpiredBin(storage: RecycleStorage, confirmation: string, now: Date, stores: PermanentDeleteStores): Promise<{ deleted: string[]; failed: { id: string; name: string; error: string }[] }> {
  if (confirmation !== PURGE_EXPIRED_CONFIRMATION) throw Error(`Type ${PURGE_EXPIRED_CONFIRMATION} to confirm. Nothing was deleted.`);
  const deleted: string[] = [], failed: { id: string; name: string; error: string }[] = [];
  for (const candidate of expiredBinEntries(readRegistryStrict(storage), now)) {
    try {
      await removeBinnedProject(storage, candidate.id, storage.getItem(PROJECT_REGISTRY_KEY), stores, entry => {
        if (!binRetention(entry, now).expired) throw Error("This project's retention period has not passed.");
      });
      deleted.push(candidate.id);
    } catch (error) { failed.push({ id: candidate.id, name: candidate.name, error: error instanceof Error ? error.message : String(error) }); }
  }
  return { deleted, failed };
}
