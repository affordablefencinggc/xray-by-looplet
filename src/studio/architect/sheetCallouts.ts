import { authoredSheets } from "./authoredSheetSet.ts";
import { issueHistory } from "./issueHistory.ts";
import type { ArchitectProject } from "./model.ts";
import { referenceStatus, type SheetReference } from "./sheetReferenceRules.ts";
import { CALLOUT_RADIUS_MM, CAPTION_FIRST_MM, CAPTION_STEP_MM } from "./sheetCalloutGeometry.ts";
import { clampCalloutPlacements, type CalloutPlacement } from "./sheetCalloutPlacements.ts";
import { spaceCallouts } from "./sheetCalloutSpacing.ts";
import { printable } from "./pdfText.ts";
import { targetViewports } from "./sheetDetailTargets.ts";

/**
 * D-12: a placed cross-sheet reference as it is printed, and the one drawing of it that the paper preview and the PDF both use.
 *
 * The bubble is the usual detail callout: the reference's tag above a divider, the printed number of the sheet it points to below it. Under it go the
 * issued revision it is pinned to and anything that means the target cannot be trusted (superseded, archived, missing); a bubble whose target cannot be
 * trusted is dashed and its warning is in red, so a printed sheet never shows a callout that points nowhere, or at a replaced revision, as if it worked.
 */
export { CALLOUT_RADIUS_MM };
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
  /** The detail it points at on the target sheet (a viewport, named as the paper names it), or null for the whole sheet. */
  toViewportId?: string | null;
  detail?: string | null;
  /** Where the person placed it, when it prints somewhere else to keep clear of another callout (sheetCalloutSpacing.ts). */
  placedAt?: { x: number; y: number };
  /** There was no clear place left on the paper, so it prints where it was placed, on top of another callout. */
  crowded?: boolean;
};
/** Text in millimetres: x is the centre of the run, y its baseline, size its font size. */
export type GlyphText = { text: string; x: number; y: number; size: number; red: boolean };
export type CalloutGlyph = {
  /** The bubble is filled with the paper colour so a wall, hatch or dimension line under it does not run through its text. */
  circle: { cx: number; cy: number; r: number; dashed: boolean; fill: string };
  divider: { x1: number; y1: number; x2: number; y2: number };
  texts: GlyphText[];
};

const TAG_CHARS = 9, NUMBER_CHARS = 8, CAPTION_CHARS = 16;
const PAPER_FILL = "#fffefa";
/** Shorten to at most `max` characters with two dots (plain ASCII, which the PDF's standard font has). */
export const fitCalloutText = (text: string, max: number) => (text.length <= max ? text : `${text.slice(0, max - 2)}..`);

/** What the PDF's fonts can draw, and the one rule that makes any other text drawable, is in pdfText.ts; a callout's text passes through it like every other string of the sheet. */
export { printable };

/**
 * The issue that is being made while these callouts print. Recording an issue supersedes every sheet of an earlier, still-current issue that shares a sheet
 * identity or a printed number with it (recordDrawingIssue), but the PDF is made before that is recorded, so a callout pinned to such a sheet has to be flagged
 * now or the issue that supersedes it would print it as current.
 */
export type IssueBeingMade = { sheetIds: ReadonlySet<string>; sheetNumbers: ReadonlySet<string>; designRevision: string };

/**
 * Every placed reference that was made on `sheetId`, as it prints against the project as it stands. A placement whose reference is gone draws nothing.
 * With the sheet's paper size (millimetres) given, a place that is outside that paper's frame, or low enough to put the captions in the title block, prints at the
 * nearest place inside it: a sheet made smaller after its callouts were placed still prints every one of them on the paper. A callout that would print on top of
 * one placed before it prints at the nearest clear place instead (`placedAt` keeps where it was placed).
 */
export function calloutsForSheet(
  project: ArchitectProject,
  sheetId: string,
  references: readonly SheetReference[],
  placements: readonly CalloutPlacement[],
  issuing?: IssueBeingMade,
  paper?: readonly [number, number],
): Callout[] {
  const sheets = authoredSheets(project).sheets, issues = issueHistory(project), out: Callout[] = [];
  const onThisSheet = new Set(references.filter((r) => r.fromSheetId === sheetId).map((r) => r.id));
  for (const placement of paper ? clampCalloutPlacements(placements, onThisSheet, paper).list : placements) {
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
    if (revision !== null) caption.push(printable(`Rev ${revision}`));
    if (superseded) caption.push("SUPERSEDED");
    else if (status.state === "archived") caption.push("TARGET ARCHIVED");
    else if (status.state === "missing") caption.push("TARGET MISSING");
    out.push({
      referenceId: ref.id, label: ref.label, x: placement.x, y: placement.y,
      tag: fitCalloutText(printable(ref.label.trim()), TAG_CHARS), sheetNumber: fitCalloutText(printable(sheetNumber), NUMBER_CHARS), revision, state,
      caption: caption.map((line) => fitCalloutText(line, CAPTION_CHARS)), toSheetId: ref.toSheetId, toIssueId: ref.toIssueId,
      ...(ref.toViewportId ? { toViewportId: ref.toViewportId, detail: targetViewports(project, ref.toSheetId, ref.toIssueId).find((d) => d.id === ref.toViewportId)?.label ?? null } : {}),
    });
  }
  if (!paper) return out;
  // No two callouts print on top of each other (sheetCalloutSpacing.ts): the paper preview, the PDF and the link boxes of an issue set all take their places from here.
  const spaced = spaceCallouts(out, paper);
  return out.map((callout, i) => {
    const s = spaced[i];
    return s.moved ? { ...callout, x: s.x, y: s.y, placedAt: { x: callout.x, y: callout.y } } : s.crowded ? { ...callout, crowded: true } : callout;
  });
}

/** The one drawing of a callout: a circle, a divider across it, and its text. The paper preview and the PDF both draw exactly this. */
export function calloutGlyph(callout: Callout): CalloutGlyph {
  const { x, y } = callout, r = CALLOUT_RADIUS_MM;
  const texts: GlyphText[] = [
    { text: callout.tag, x, y: y - 1.3, size: 1.9, red: false },
    { text: callout.sheetNumber, x, y: y + 3.6, size: 2.0, red: false },
  ];
  callout.caption.forEach((text, i) => texts.push({ text, x, y: y + r + CAPTION_FIRST_MM + i * CAPTION_STEP_MM, size: 1.9, red: /^(SUPERSEDED|TARGET)/.test(text) }));
  return { circle: { cx: x, cy: y, r, dashed: callout.state !== "ok", fill: PAPER_FILL }, divider: { x1: x - r, y1: y, x2: x + r, y2: y }, texts };
}
