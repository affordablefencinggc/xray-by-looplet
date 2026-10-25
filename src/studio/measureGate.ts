/**
 * Whether measuring tools may be picked right now, and if not, why in one sentence. The tool buttons are disabled for these reasons (a disabled
 * fieldset); the letter shortcuts used to pick a tool anyway, so Run could be selected with no scale. Both now ask this one function.
 */
export function measuringBlockedReason(scaleLocked: boolean, lineageIssue: string | null | undefined): string | null {
  if (!scaleLocked) return "Set the scale first: Run, Area and the other measuring tools need a locked scale for this sheet.";
  const issue = typeof lineageIssue === "string" && lineageIssue.trim() ? lineageIssue.trim() : null;
  return issue ? `Measuring is paused: ${issue}` : null;
}

/** The shortcut letters that pick a measuring tool (Run, Area, Count, Rectangle, Circle, Arc, Angle, Marker). M, S, O, Escape and the digits are not among them. */
export const MEASURING_TOOL_KEYS = /^[lacrebnk]$/i;
