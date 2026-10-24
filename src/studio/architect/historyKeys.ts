/**
 * C-14: undo and redo by keyboard. A shortcut typed into a text field belongs to that field's own text undo, so the
 * workspace ignores it there, with one exception: the Exact entry field is only a place to type a length while a
 * drawing tool is active, and when it is empty there is no typed text to undo. Ctrl+Z there steps the design
 * history, as it does anywhere else in the workspace. Once something is typed, the field keeps its own undo.
 */
export const EXACT_ENTRY_LABEL = "Exact drawing length mm";

export type HistoryKeyTarget = { isTextField: boolean; label: string | null; value: string };

export function historyKeyAllowed(target: HistoryKeyTarget): boolean {
  if (!target.isTextField) return true;
  return target.label === EXACT_ENTRY_LABEL && target.value.length === 0;
}
