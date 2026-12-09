import { isQuotaError } from "../../lib/storageErrors.ts";
import { validateProject, emptyProject, type ArchitectProject } from "./model.ts";
import { reportModuleSaveFailure, reportModuleSaved } from "../persistence/moduleSaveStatus.ts";
export type StorageLike = Pick<Storage, "getItem" | "setItem">;
export type ArchitectSession = {
  value: ArchitectProject;
  raw: string | null;
  blocked: boolean;
  error: string | null;
};
/** What the person reads when the browser has no room left: plain words, and the stored design is untouched. */
export const STORAGE_FULL_MESSAGE = "Design was not saved: this browser's storage is full. Your stored design is unchanged. Free some space (for example delete old projects or backups) and try again.";

export const architectKey = (id: string) => "xray:architect:v1:" + encodeURIComponent(id);
export function loadArchitect(id: string, storage: StorageLike): ArchitectSession {
  let raw: string | null = null;
  try {
    raw = storage.getItem(architectKey(id));
    const value = raw === null ? emptyProject(id) : validateProject(JSON.parse(raw));
    if (value.id !== id) throw Error("Wrong project identity.");
    return { value, raw, blocked: false, error: null };
  } catch (e) {
    return {
      value: emptyProject(id),
      raw,
      blocked: true,
      error:
        "Saved design could not be restored. Original bytes preserved; editing and autosave blocked. " +
        (e instanceof Error ? e.message : "Storage unavailable."),
    };
  }
}
export function saveArchitect(
  session: ArchitectSession,
  next: ArchitectProject,
  storage: StorageLike,
  recovery = false,
  options: { prevalidated?: boolean } = {},
): ArchitectSession {
  const result = writeArchitect(session, next, storage, recovery, options.prevalidated === true);
  // B-02: the header reads this, so a design that did not save is never shown as "Saved". A blocked session that was not attempted is not a write.
  if (result.error && result !== session) reportModuleSaveFailure(session.value.id, "design", result.error);
  else if (!result.error && !result.blocked) reportModuleSaved(result.value.id, "design");
  return result;
}
function writeArchitect(
  session: ArchitectSession,
  next: ArchitectProject,
  storage: StorageLike,
  recovery: boolean,
  prevalidated: boolean,
): ArchitectSession {
  if (session.blocked && !recovery) return session;
  try {
    const value = prevalidated ? next : validateProject(next);
    if (value.id !== session.value.id) throw Error("Design identity changed.");
    const key = architectKey(value.id);
    if (storage.getItem(key) !== session.raw)
      return {
        ...session,
        blocked: true,
        error: "Design changed in another window. Reload before editing.",
      };
    const raw = JSON.stringify(value);
    if (recovery && session.raw !== null)
      storage.setItem(key + ":recovery:" + Date.now(), session.raw);
    storage.setItem(key, raw);
    return { value, raw, blocked: false, error: null };
  } catch (e) {
    return {
      ...session,
      error: isQuotaError(e) ? STORAGE_FULL_MESSAGE : "Design was not saved: " + (e instanceof Error ? e.message : "Storage unavailable."),
    };
  }
}
