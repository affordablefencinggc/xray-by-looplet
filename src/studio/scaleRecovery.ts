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

/** Writes the note and returns its key. A failing write throws and nothing else changes. */
export function saveScaleRecovery(storage: Pick<Storage, "setItem">, sheet: number, note: ScaleRecoveryNote): string {
  const key = scaleRecoveryKey(note.projectId, note.revision, sheet);
  storage.setItem(key, JSON.stringify({ projectId: note.projectId, revision: note.revision, sha256: note.sha256, calibration: note.calibration }));
  return key;
}
