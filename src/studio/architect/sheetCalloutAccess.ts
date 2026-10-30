import type { Callout } from "./sheetCallouts.ts";

/**
 * D-12: a callout on the paper preview opens its target by click, and now by keyboard: it is a link a person reaches with Tab and opens with Enter or Space. The key rule and the name a screen
 * reader speaks are here so that they are tested without a browser; ArchitectSheets.tsx uses both.
 */
export const activatesCallout = (key: string) => key === "Enter" || key === " ";

/** What the callout is called to a screen reader: the label, what it opens and at which revision, and the reason when it cannot be opened (the same words as its printed caption, in lower case). */
export function calloutAriaLabel(c: Pick<Callout, "label" | "sheetNumber" | "revision" | "state" | "caption" | "detail">): string {
  if (c.state === "unavailable") return `${c.label}: cannot be opened (${(c.caption.at(-1) ?? "target unavailable").toLowerCase()})`;
  const base = `${c.label}: opens ${c.sheetNumber}${c.revision ? ` at Rev ${c.revision}` : ""}${c.detail ? `, ${c.detail}` : ""}`;
  return c.state === "superseded" ? `${base} (superseded; this revision has been replaced)` : base;
}
