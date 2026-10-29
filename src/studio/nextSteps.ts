import type { Pane } from "./store";

export type NextStep = { id: string; action: string; detail: string; pane: Pane };

/** What a person does once the drawing is in, in the getting-started guide's order, each one click away. */
export const NEXT_STEPS: readonly NextStep[] = [
  { id: "see", action: "See it in 3D", detail: "A model of your walls and openings.", pane: "model" },
  { id: "measure", action: "Measure it", detail: "Set the scale, then measure runs and areas.", pane: "measure" },
  { id: "price", action: "Price it", detail: "Put a price on what you measured.", pane: "cost" },
  { id: "check", action: "Check and export", detail: "Checks lists what is still open. The draft quote PDF is made in Estimate > Costs & pricing.", pane: "review" },
];

export const NEXT_STEPS_HIDDEN_KEY = "xray:next-steps-hidden:v1";
type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** Only the exact value "1" means hidden, so a damaged value shows the card; an unreadable storage shows it too. */
export function readNextStepsHidden(storage: StorageLike | undefined): boolean {
  try { return storage?.getItem(NEXT_STEPS_HIDDEN_KEY) === "1"; } catch { return false; }
}

/** False when the choice could not be saved, so the page can say it holds for this visit only. */
export function writeNextStepsHidden(storage: StorageLike | undefined, hidden: boolean): boolean {
  try {
    if (!storage) return false;
    if (hidden) storage.setItem(NEXT_STEPS_HIDDEN_KEY, "1"); else storage.removeItem(NEXT_STEPS_HIDDEN_KEY);
    return true;
  } catch { return false; }
}
