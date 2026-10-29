import { createElement, type HTMLAttributes, type ReactElement } from "react";
import { moduleFailureSentence, saveStateOf } from "./projectIdentity.ts";

/**
 * What the header's save chip shows (B-02).
 *
 * `saveStateOf` (projectIdentity.ts) gives the state, the words and the hover text. The header keeps to one row, so when more than one
 * module record did not save the chip says how many ("Not saved: 2 parts need attention") instead of listing every name. The names and
 * their sentences are kept twice over: in the chip's hover text, and in a details box the chip points at, shown while the chip has focus
 * (keyboard, a tap or a click), so they are reachable without a mouse too.
 *
 * Built with createElement so node tests can import this module.
 */

/** There is one header per window, so the details box has a fixed id the chip can point at. */
export const SAVE_CHIP_DETAILS_ID = "save-chip-details";

export type HeaderSave = ReturnType<typeof saveStateOf> & {
  /** One sentence per module record that did not save; empty when the chip is not about module records. */
  details: string[];
};

export function headerSaveState(input: Parameters<typeof saveStateOf>[0]): HeaderSave {
  const save = saveStateOf(input);
  const failures = input.moduleFailures ?? [];
  // The module records are what the chip is about only once the project is read and its own record saved.
  if (!input.hydrated || input.error || failures.length === 0) return { ...save, details: [] };
  return {
    ...save,
    label: failures.length > 1 ? `Not saved: ${failures.length} parts need attention` : save.label,
    details: failures.map(moduleFailureSentence),
  };
}

/** Lets the chip take focus and point at its details, when it has any. */
export function saveChipFocusProps(save: HeaderSave): HTMLAttributes<HTMLElement> {
  return save.details.length ? { tabIndex: 0, "aria-describedby": SAVE_CHIP_DETAILS_ID } : {};
}

/** The details box: placed right after the chip, shown while the chip has focus (saveChip.css). */
export function SaveChipDetails({ save }: { save: HeaderSave }): ReactElement | null {
  if (!save.details.length) return null;
  return createElement("span", { id: SAVE_CHIP_DETAILS_ID, className: "save-chip-details", role: "tooltip" },
    createElement("strong", null, "Not saved on this device"),
    createElement("span", { className: "save-chip-details-list" },
      ...save.details.map((line, index) => createElement("span", { key: index, className: "save-chip-details-line" }, line))));
}
