import { parseFencingJob } from "./domain.ts";
import type { PlanContentStore } from "./documentContract.ts";
import type { PhotoContentStore } from "./evidence.ts";
import { FENCING_JOB_STORAGE_KEY } from "./persistence.ts";
import {
  ASSISTANT_PROJECT_TABS_KEY, PROJECT_REGISTRY_KEY, entriesNewestFirst, readRegistryStrict, readTabs, serializeRegistry, shelfKey, writeTabs,
  type ProjectRegistry, type ProjectSummary, type StorageLike,
} from "./projectRegistry.ts";

/** B-08: a recycle bin for whole projects. Binning only flags the registry; permanent delete is a separate, confirmed step. */
export type RecycleStorage = StorageLike & Pick<Storage, "length" | "key">;
export type LibraryView = "active" | "archived" | "bin";

export function libraryEntries(registry: ProjectRegistry, view: LibraryView): ProjectSummary[] {
  return entriesNewestFirst(registry).filter(entry => view === "bin" ? Boolean(entry.deletedAt) : !entry.deletedAt && Boolean(entry.archived) === (view === "archived"));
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
  try { return parseFencingJob(JSON.parse(shelf)).id === id ? shelf : null; } catch { return null; }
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
  return writeRegistry(storage, next, expectedRegistryRaw, "The move was not confirmed saved. Refresh the library to check its state.");
}

export function restoreProjectFromBin(storage: StorageLike, id: string, expectedRegistryRaw: string | null): ProjectRegistry {
  const { registry, entry } = guardedEntry(storage, id, expectedRegistryRaw);
  if (!entry.deletedAt) throw Error("This project is not in the recycle bin.");
  if (!shelfIsIntact(storage, id)) throw Error("This project's saved record is missing or unreadable. It was not restored.");
  const next = { ...registry, entries: registry.entries.map(item => { if (item.id !== id) return item; const { deletedAt: _gone, ...rest } = item; return rest; }) };
  return writeRegistry(storage, next, expectedRegistryRaw, "The restore was not confirmed saved. Refresh the library to check its state.");
}

export type PermanentDeleteStores = { plans: Pick<PlanContentStore, "remove">; photos: Pick<PhotoContentStore, "delete" | "list"> };

/** Per-project storage keys look like xray:<module>:v<N>:<id>[:...]; only an exact id segment matches, so job-1 never touches job-10. */
function projectKeys(storage: RecycleStorage, id: string): string[] {
  const encoded = encodeURIComponent(id), keys: string[] = [];
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    if (!key || key === PROJECT_REGISTRY_KEY || key === ASSISTANT_PROJECT_TABS_KEY || !key.startsWith("xray:")) continue;
    if (key.split(":").slice(3).some(segment => segment === id || segment === encoded)) keys.push(key);
  }
  return keys;
}

/**
 * Irreversible. Needs the project already in the bin and its exact name typed. Assets go first, then module records,
 * then the shelf, then the registry entry last, so a failure leaves the project in the bin and the delete can be retried.
 */
export async function permanentlyDeleteProject(storage: RecycleStorage, id: string, expectedRegistryRaw: string | null, typedName: string, stores: PermanentDeleteStores):
  Promise<{ registry: ProjectRegistry; removedKeys: string[]; removedPlans: number; removedPhotos: number }> {
  const { registry, entry } = guardedEntry(storage, id, expectedRegistryRaw);
  if (!entry.deletedAt) throw Error("Move this project to the recycle bin first. Only a binned project can be deleted permanently.");
  if (typedName !== entry.name) throw Error("Type the project name exactly to confirm. Nothing was deleted.");
  const shelf = shelfIsIntact(storage, id);
  if (!shelf) throw Error("This project's saved record is missing or unreadable, so its source files cannot be listed. Nothing was deleted.");
  const job = parseFencingJob(JSON.parse(shelf));
  const documentIds = [...new Set(job.documents.map(document => document.id))];
  const photoIds = [...new Set((await stores.photos.list(id)).map(photo => photo.id))];
  for (const documentId of documentIds) await stores.plans.remove(id, documentId);
  for (const photoId of photoIds) await stores.photos.delete(id, photoId);
  const keys = [...projectKeys(storage, id).filter(key => key !== shelfKey(id)), shelfKey(id)];
  for (const key of keys) storage.removeItem(key);
  const next = { ...registry, entries: registry.entries.filter(item => item.id !== id) };
  writeRegistry(storage, next, expectedRegistryRaw, "The delete was not confirmed saved. Refresh the library to check its state.");
  writeTabs(storage, readTabs(storage).filter(tab => tab !== id));
  return { registry: next, removedKeys: keys, removedPlans: documentIds.length, removedPhotos: photoIds.length };
}
