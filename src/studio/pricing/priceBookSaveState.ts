import { STORAGE_FULL_SENTENCE } from "../../lib/storageErrors.ts";

/** B-02: the visible save state of the price-book library. "Saved" is only ever the result of a confirmed write. */
export type PriceBookSaveState =
  | { kind: "saving" }
  | { kind: "saved"; revision: number; at: string }
  | { kind: "failed"; message: string; at: string };

export type SaveOutcome = { ok: true; revision: number; at: string } | { ok: false; message: string; at: string };

export function nextSaveState(_previous: PriceBookSaveState | null, outcome: SaveOutcome): PriceBookSaveState {
  return outcome.ok ? { kind: "saved", revision: outcome.revision, at: outcome.at } : { kind: "failed", message: outcome.message, at: outcome.at };
}

export function describeSaveState(state: PriceBookSaveState | null): string {
  if (!state) return "";
  if (state.kind === "saving") return "Saving...";
  if (state.kind === "saved") return `Saved to this device | library revision ${state.revision} | ${state.at.slice(11, 19)} UTC`;
  // A full browser is said in words; any other failure keeps its own message.
  const message = /quota/i.test(state.message) ? STORAGE_FULL_SENTENCE : state.message;
  return `Not confirmed saved. ${message} Your previous saved copy is unchanged. Retry, or keep this window open.`;
}
