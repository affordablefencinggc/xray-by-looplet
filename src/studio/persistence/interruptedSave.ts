import { FENCING_JOB_STORAGE_KEY, LEGACY_FENCING_JOB_STORAGE_KEY } from "../persistence.ts";
import type { InterruptedSave } from "./recoveryJournal.ts";

/**
 * Z-10: when the app was stopped in the middle of a save (a closed window, a crash, a killed process), startup puts the
 * last confirmed bytes back before anything loads. This turns that rollback into a plain sentence for the person, so
 * "what happened to my last change" is answered on screen instead of silently.
 */
export type InterruptedSaveNote = {
  title: string;
  body: string;
  /** ISO time the interrupted save started. */
  startedAt: string;
  restored:
    | { kind: "project"; name: string; revision: number }
    | { kind: "older-record" }
    | { kind: "nothing-earlier" }
    | { kind: "unreadable" }
    | { kind: "other" };
};

type NoteStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;
// Dotted like the recovery journal keys: a per-tab message marker, not stored work, so it is not a data-store key family.
export const INTERRUPTED_SAVE_NOTE_KEY = "xray.interrupted-save-note.v1";
const NOT_KEPT = "The change that was being saved was not kept.";

export function describeInterruptedSave(interrupted: InterruptedSave, hasStored: (key: string) => boolean): InterruptedSaveNote {
  const { entry, restoredText } = interrupted;
  const title = "Your last save did not finish";
  const lead = "X-Ray was closed or stopped while it was saving.";
  if (entry.targetKey !== FENCING_JOB_STORAGE_KEY)
    return { title, startedAt: entry.startedAt, restored: { kind: "other" },
      body: `${lead} It put back the last confirmed version of what was being saved, so nothing is half written. ${NOT_KEPT}` };
  if (restoredText === null) {
    if (hasStored(LEGACY_FENCING_JOB_STORAGE_KEY))
      return { title, startedAt: entry.startedAt, restored: { kind: "older-record" },
        body: `${lead} Your project is back to the older saved project record that was stored before the upgrade, exactly as it was. The upgrade runs again at your next save. ${NOT_KEPT}` };
    return { title, startedAt: entry.startedAt, restored: { kind: "nothing-earlier" },
      body: `${lead} There was no earlier confirmed save of this project, so the unfinished one was removed. ${NOT_KEPT}` };
  }
  try {
    const parsed = JSON.parse(restoredText) as { name?: unknown; revision?: unknown };
    if (typeof parsed.name === "string" && typeof parsed.revision === "number")
      return { title, startedAt: entry.startedAt, restored: { kind: "project", name: parsed.name, revision: parsed.revision },
        body: `${lead} Your project is back at its last confirmed save: "${parsed.name}", revision ${parsed.revision}. ${NOT_KEPT}` };
  } catch { /* falls through to the unreadable wording */ }
  return { title, startedAt: entry.startedAt, restored: { kind: "unreadable" },
    body: `${lead} The last confirmed project record was put back, but its details could not be read for this message. Nothing was changed beyond the rollback. ${NOT_KEPT}` };
}

/** The note survives a reload of the same tab until it is dismissed; storage trouble only means it is not remembered. */
export function rememberInterruptedSave(storage: NoteStorage, note: InterruptedSaveNote) {
  try { storage.setItem(INTERRUPTED_SAVE_NOTE_KEY, JSON.stringify(note)); } catch { /* the note is shown anyway for this load */ }
}
export function forgetInterruptedSave(storage: NoteStorage) {
  try { storage.removeItem(INTERRUPTED_SAVE_NOTE_KEY); } catch { /* nothing to forget */ }
}
export function readInterruptedSaveNote(storage: NoteStorage): InterruptedSaveNote | null {
  try {
    const raw = storage.getItem(INTERRUPTED_SAVE_NOTE_KEY);
    if (raw === null) return null;
    const value = JSON.parse(raw) as Partial<InterruptedSaveNote>;
    if (typeof value?.title !== "string" || typeof value.body !== "string" || typeof value.startedAt !== "string" || typeof value.restored?.kind !== "string") return null;
    return value as InterruptedSaveNote;
  } catch { return null; }
}
