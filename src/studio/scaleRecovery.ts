/**
 * The one-shot rollback note written just before a CAD or printed scale is applied to a sheet. The apply step reads it back and
 * refuses to proceed unless it names this project, this revision, this source file and the calibration being replaced, so a missing,
 * damaged or stale note stops the change rather than letting it through. Writing it goes through here so that a failing write
 * (for example a full store) leaves any earlier bytes alone and surfaces as an error before the scale is touched.
 */
export type ScaleRecoveryNote = { projectId: string; revision: number; sha256: string; calibration: unknown };

export function scaleRecoveryKey(projectId: string, revision: number, sheet: number): string {
  return `xray:scale-recovery:${projectId}:${revision}:${sheet}`;
}

/**
 * Reads the note back for the apply step. Damaged, empty or unreadable bytes are not a parser error for the person to decode: the change is refused in words and nothing
 * is touched. Returns null when no note is stored (the caller's check then refuses with its own sentence).
 */
export function readScaleRecovery(storage: Pick<Storage, "getItem">, key: string): unknown {
  let raw: string | null;
  try { raw = storage.getItem(key); } catch { throw Error("The note that keeps the previous scale could not be read from this browser, so the new scale was not applied. Nothing was changed."); }
  if (raw === null || raw === "") return null;
  try { return JSON.parse(raw); } catch { throw Error("The note that keeps the previous scale is damaged, so the new scale was not applied. Nothing was changed; the saved note is untouched."); }
}

/** Writes the note and returns its key. A failing write throws and nothing else changes. */
export function saveScaleRecovery(storage: Pick<Storage, "setItem">, sheet: number, note: ScaleRecoveryNote): string {
  const key = scaleRecoveryKey(note.projectId, note.revision, sheet);
  storage.setItem(key, JSON.stringify({ projectId: note.projectId, revision: note.revision, sha256: note.sha256, calibration: note.calibration }));
  return key;
}
