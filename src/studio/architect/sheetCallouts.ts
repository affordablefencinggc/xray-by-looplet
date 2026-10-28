import { authoredSheets } from "./authoredSheetSet.ts";
import { issueHistory } from "./issueHistory.ts";
import type { ArchitectProject } from "./model.ts";
import { referenceStatus, type SheetReference } from "./sheetReferenceRules.ts";
import type { CalloutPlacement } from "./sheetCalloutPlacements.ts";

/**
 * D-12: a placed cross-sheet reference as it is printed, and the one drawing of it that the paper preview and the PDF both use.
 *
 * The bubble is the usual detail callout: the reference's tag above a divider, the printed number of the sheet it points to below it. Under it go the
 * issued revision it is pinned to and anything that means the target cannot be trusted (superseded, archived, missing); a bubble whose target cannot be
 * opened is dashed and its warning is in red, so a printed sheet never shows a callout that points nowhere as if it worked.
 */
export const CALLOUT_RADIUS_MM = 6;
export type CalloutState = "ok" | "superseded" | "unavailable";
export type Callout = {
  referenceId: string;
  label: string;
  /** The bubble's centre on its sheet, in paper millimetres from the top-left corner. */
  x: number;
  y: number;
  /** Top half of the bubble: the reference's label, shortened to fit. */
  tag: string;
  /** Bottom half: the printed number of the sheet it points to. */
  sheetNumber: string;
  /** The issued revision it is pinned to, or null for the live sheet. */
  revision: string | null;
  state: CalloutState;
  /** Lines under the bubble: the pinned revision and anything that means the target cannot be trusted. */
  caption: string[];
  toSheetId: string;
  toIssueId: string | null;
};
/** Text in millimetres: x is the centre of the run, y its baseline, size its font size. */
export type GlyphText = { text: string; x: number; y: number; size: number; red: boolean };
export type CalloutGlyph = {
  circle: { cx: number; cy: number; r: number; dashed: boolean };
  divider: { x1: number; y1: number; x2: number; y2: number };
  texts: GlyphText[];
};

const TAG_CHARS = 9, NUMBER_CHARS = 8, CAPTION_CHARS = 16;
/** Shorten to at most `max` characters with two dots, never a glyph the PDF's standard font does not have. */
export const fitCalloutText = (text: string, max: number) => (text.length <= max ? text : `${text.slice(0, max - 2)}..`);

/**
 * The issue that is being made while these callouts print. Recording an issue supersedes every sheet of an earlier, still-current issue that shares a sheet
 * identity or a printed number with it (recordDrawingIssue), but the PDF is made before that is recorded, so a callout pinned to such a sheet has to be flagged
 * now or the issue that supersedes it would print it as current.
 */
export type IssueBeingMade = { sheetIds: ReadonlySet<string>; sheetNumbers: ReadonlySet<string>; designRevision: string };

/** Every placed reference that was made on `sheetId`, as it prints against the project as it stands. A placement whose reference is gone draws nothing. */
export function calloutsForSheet(project: ArchitectProject, sheetId: string, references: readonly SheetReference[], placements: readonly CalloutPlacement[], issuing?: IssueBeingMade): Callout[] {
  const sheets = authoredSheets(project).sheets, issues = issueHistory(project), out: Callout[] = [];
  for (const placement of placements) {
    const ref = references.find((r) => r.id === placement.referenceId);
    if (!ref || ref.fromSheetId !== sheetId) continue;
    const status = referenceStatus(project, ref);
    let sheetNumber = "?", revision: string | null = null, reissued = false;
    if (ref.toIssueId !== null) {
      const issue = issues.find((i) => i.id === ref.toIssueId), frozen = issue?.sheets.find((s) => s.sheetId === ref.toSheetId);
      if (issue && frozen) {
        sheetNumber = frozen.number.trim() || frozen.name; revision = issue.designRevision;
        reissued = Boolean(issuing && (issuing.sheetIds.has(frozen.sheetId) || issuing.sheetNumbers.has(frozen.number)));
      }
    } else {
      const live = sheets.find((s) => s.id === ref.toSheetId);
      if (live) sheetNumber = live.layout.number.trim() || live.name;
    }
    const superseded = status.state === "superseded" || (status.state === "ok" && reissued);
    const state: CalloutState = superseded ? "superseded" : status.state === "ok" ? "ok" : "unavailable";
    const caption: string[] = [];
    if (revision !== null) caption.push(`Rev ${revision}`);
    if (superseded) caption.push("SUPERSEDED");
    else if (status.state === "archived") caption.push("TARGET ARCHIVED");
    else if (status.state === "missing") caption.push("TARGET MISSING");
    out.push({
      referenceId: ref.id, label: ref.label, x: placement.x, y: placement.y,
      tag: fitCalloutText(ref.label.trim(), TAG_CHARS), sheetNumber: fitCalloutText(sheetNumber, NUMBER_CHARS), revision, state,
      caption: caption.map((line) => fitCalloutText(line, CAPTION_CHARS)), toSheetId: ref.toSheetId, toIssueId: ref.toIssueId,
    });
  }
  return out;
}

/** The one drawing of a callout: a circle, a divider across it, and its text. The paper preview and the PDF both draw exactly this. */
export function calloutGlyph(callout: Callout): CalloutGlyph {
  const { x, y } = callout, r = CALLOUT_RADIUS_MM;
  const texts: GlyphText[] = [
    { text: callout.tag, x, y: y - 1.3, size: 1.9, red: false },
    { text: callout.sheetNumber, x, y: y + 3.6, size: 2.0, red: false },
  ];
  callout.caption.forEach((text, i) => texts.push({ text, x, y: y + r + 2.6 + i * 2.4, size: 1.9, red: /^(SUPERSEDED|TARGET)/.test(text) }));
  return { circle: { cx: x, cy: y, r, dashed: callout.state === "unavailable" }, divider: { x1: x - r, y1: y, x2: x + r, y2: y }, texts };
}
