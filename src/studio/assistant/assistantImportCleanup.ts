import { validateAssistantFile } from "./attachmentFiles.ts";

/**
 * I-13: an invalid import leaves the current project unchanged. Two assistant file entries stored something before the content was known to be good:
 *   - the NCC reference PDF import stores the original and then opens it, so a PDF that cannot be read left an orphan original behind
 *     (discardStoredOriginalOnFailure removes it again);
 *   - a selection of several files stored the good ones before reaching the bad one (assertAssistantBatchStorable checks the whole selection first).
 * The storage layout is attachmentFiles.ts's; this module only deletes what that module just wrote.
 */
const DATABASE = "xray-assistant-files-v1";
function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore("metadata", { keyPath: "id" }).createIndex("projectId", "projectId");
      request.result.createObjectStore("content");
    };
    request.onerror = () => reject(request.error ?? Error("File storage unavailable."));
    request.onblocked = () => reject(Error("File storage is blocked by another window."));
    request.onsuccess = () => resolve(request.result);
  });
}

/** Delete one stored assistant file (its record and its bytes) when it belongs to `projectId`. Returns whether anything was removed. */
export async function removeAssistantFile(projectId: string, fileId: string): Promise<boolean> {
  const db = await open();
  try {
    return await new Promise<boolean>((resolve, reject) => {
      const tx = db.transaction(["metadata", "content"], "readwrite"), metadata = tx.objectStore("metadata"), read = metadata.get(fileId);
      let removed = false;
      read.onsuccess = () => {
        const row = read.result as { projectId?: string } | undefined;
        if (!row || row.projectId !== projectId) return;
        metadata.delete(fileId);
        tx.objectStore("content").delete(fileId);
        removed = true;
      };
      tx.oncomplete = () => resolve(removed);
      tx.onabort = () => reject(tx.error ?? Error("The stored file could not be removed."));
      tx.onerror = () => reject(tx.error ?? Error("The stored file could not be removed."));
    });
  } finally { db.close(); }
}

/**
 * Run `work` after a file was stored. When it fails, the file stored for it is removed again and the ORIGINAL error is passed on unchanged (a failure to remove
 * never replaces it), so a refused import leaves the file store as it was.
 */
export async function discardStoredOriginalOnFailure<T>(projectId: string, fileId: string, work: () => Promise<T>): Promise<T> {
  try { return await work(); }
  catch (error) {
    await removeAssistantFile(projectId, fileId).catch(() => false);
    throw error;
  }
}

/** Check a whole selection before the first file is stored: one file the store would refuse means none of them is saved. */
export async function assertAssistantBatchStorable(files: readonly File[]): Promise<void> {
  for (const file of files) {
    try {
      validateAssistantFile(file);
      if (/\.pdf$/i.test(file.name) && new TextDecoder().decode(new Uint8Array(await file.slice(0, 5).arrayBuffer())) !== "%PDF-")
        throw Error("This file does not contain a PDF header.");
    } catch (error) {
      throw Error((error instanceof Error ? error.message : String(error)) + " No file from this selection was saved.");
    }
  }
}
