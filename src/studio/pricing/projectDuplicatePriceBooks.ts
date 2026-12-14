import { parsePriceBookLibrary, priceBookKey } from "./priceBooks.ts";
import { wrapModuleStorageIfBrowser } from "../persistence/moduleIdbCache.ts";

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/**
 * B-03: copy a project's supplier price library into its duplicate under the new project id. Books, revisions,
 * priced lines, material mappings, stock rules and reviewed conversions travel; issued quotes and the last-apply
 * undo record describe the source project and stay with it. Nothing is shared: the copy is a new storage record.
 */
export function copyPriceBooksToDuplicate(storage: StorageLike, sourceId: string, targetId: string): { copied: boolean } {
  if (!targetId || targetId === sourceId) throw Error("A duplicate needs a fresh project identity for its price books.");
  const targetStorage = wrapModuleStorageIfBrowser(storage);
  const raw = targetStorage.getItem(priceBookKey(sourceId));
  if (raw === null) return { copied: false };
  if (targetStorage.getItem(priceBookKey(targetId)) !== null) throw Error("The new project already has price books; refusing to overwrite them.");
  const source = parsePriceBookLibrary(raw, sourceId);
  const { issuedQuotes: _quotes, lastApply: _undo, ...kept } = structuredClone(source);
  const text = JSON.stringify({ ...kept, jobId: targetId });
  parsePriceBookLibrary(text, targetId);
  targetStorage.setItem(priceBookKey(targetId), text);
  if (targetStorage.getItem(priceBookKey(targetId)) !== text) throw Error("The duplicate's price books were not confirmed saved.");
  return { copied: true };
}

/** Removes only the duplicate's library, for a failed duplication. */
export function removeDuplicatedPriceBooks(storage: StorageLike, targetId: string): void {
  wrapModuleStorageIfBrowser(storage).removeItem(priceBookKey(targetId));
}
