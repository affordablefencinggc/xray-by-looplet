import { authoredSheets } from "./authoredSheetSet.ts";
import type { CalloutPlacement } from "./sheetCalloutPlacements.ts";
import { calloutsForSheet } from "./sheetCallouts.ts";
import type { SheetReference } from "./sheetReferenceRules.ts";
import { drawingRegister } from "./drawingRegister.ts";
import { pdfReport, type ConversionReport, type ReportEntry } from "./conversionReport.ts";
import { printable } from "./pdfText.ts";
import { paperSize } from "./sheets.ts";
import type { IssueRecord } from "./issueHistory.ts";
import { issuedDrawing } from "./issuedDrawing.ts";
import type { Callout } from "./sheetCallouts.ts";
import type { IssueSetReview } from "./issueSet.ts";
import { validateProject, type ArchitectProject } from "./model.ts";

export type IssuePdfCalloutData = {
  references: readonly SheetReference[];
  placements: readonly CalloutPlacement[];
  problem?: string | null;
};

const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;
const item = (id: string, count: number | null, short: string, detail: string): ReportEntry => ({ id, count, short, detail });

/** Visible register strings in the same order and with the same truncation as the issue PDF. */
function issueRegisterText(review: IssueSetReview, issuedAt: Date): string[] {
  const register = drawingRegister(review, issuedAt);
  return [
    "DRAWING ISSUE REGISTER",
    register.project.slice(0, 90),
    `Purpose: ${register.purpose}`,
    `Design revision ${register.designRevision} / model revision ${register.modelRevision} / issued ${register.issuedAt}`,
    `${register.sheetCount} drawing sheet${register.sheetCount === 1 ? "" : "s"} in this issue`,
    "This issue requires design review. Print at 100%, without fit-to-page.",
    "No.  Sheet      Size  Views  Scale printed  Name",
    ...register.sheets.map(row =>
      `${String(row.position).padStart(3, " ")}  ${row.number.slice(0, 9).padEnd(9, " ")}  ` +
      `${row.size.padEnd(4, " ")}  ${String(row.viewports).padStart(5, " ")}  ` +
      `${row.scaleLabel.padEnd(14, " ")}  ` + row.name.slice(0, 34)),
    ...register.scales.map(scale => `${scale.label} — 0 to 5 m as drawn (${scale.sheets} sheet${scale.sheets === 1 ? "" : "s"})`),
    review.signOff
      ? `CHECKED BY: ${review.signOff.checker} (name typed by the issuer; not an authenticated identity). DECLARED LIMITATIONS: ${review.signOff.limitations}`
      : "NO PROFESSIONAL SIGN-OFF RECORDED FOR THIS ISSUE. No checker or limitations were declared.",
  ];
}

/** Add text the exporter prints outside the ordinary sheet drawing (issue register or historical stamp). */
function addPrintableLosses(report: ConversionReport, textRuns: readonly string[]): ConversionReport {
  const newlyUnprintable = [...new Set(textRuns)].filter(text => printable(text) !== text.normalize("NFC"));
  if (!newlyUnprintable.length) return report;
  const existing = report.lost.find(entry => entry.id === "characters");
  const count = (existing?.count ?? 0) + newlyUnprintable.length;
  const extra = newlyUnprintable.map(text => `"${text}" prints as "${printable(text)}"`).join("; ");
  const replacement = item("characters", count, plural(count, "text"), [existing?.detail, extra].filter(Boolean).join("; "));
  return { ...report, lost: [...report.lost.filter(entry => entry.id !== "characters"), replacement] };
}

function issueSetPageReport(
  project: ArchitectProject,
  review: IssueSetReview,
  sheetId: string,
  calloutData: IssuePdfCalloutData,
): ConversionReport {
  const set = authoredSheets(project);
  const sheet = set.sheets.find(candidate => candidate.id === sheetId && !candidate.archived);
  if (!sheet) throw Error("Issue PDF report unavailable: the reviewed sheet is not in its saved project snapshot.");
  const single = structuredClone(project);
  single.sheet = structuredClone(sheet.layout);
  single.sheetSet = { ...structuredClone(set), activeId: sheet.id };
  const issuing = {
    sheetIds: new Set(review.sheets.map(row => row.sheetId)),
    sheetNumbers: new Set(review.sheets.map(row => row.number)),
    designRevision: review.designRevision,
  };
  const callouts = calloutsForSheet(project, sheetId, calloutData.references, calloutData.placements, issuing, paperSize(single));
  return pdfReport(single, { callouts });
}

function aggregateSheetLosses(pages: readonly { number: string; report: ConversionReport }[]): ReportEntry[] {
  const byId = new Map<string, ReportEntry[]>();
  for (const page of pages) {
    for (const entry of page.report.lost) {
      const rows = byId.get(entry.id) ?? [];
      rows.push({ ...entry, detail: `${page.number}: ${entry.detail}` });
      byId.set(entry.id, rows);
    }
  }
  return [...byId.entries()].map(([id, rows]) => {
    if (id === "editable-design") return { ...rows[0], detail: "The issue PDF contains vector drawing pages and an issue register, not an editable X-Ray design." };
    const numeric = rows.every(row => row.count !== null);
    const count = numeric ? rows.reduce((total, row) => total + (row.count ?? 0), 0) : null;
    const short = id === "characters" && count !== null
      ? plural(count, "text")
      : id === "levels" && count !== null
        ? plural(count, "level")
        : id === "clipped" && count !== null
          ? plural(count, "drawn element")
          : rows[0].short;
    return { id, count, short, detail: [...new Set(rows.map(row => row.detail))].join("; ") };
  });
}

/** Report the complete issue-set PDF from the exact design snapshot the user reviewed. */
export function issueSetPdfReport(
  review: IssueSetReview,
  issuedAt = new Date(0),
  calloutData?: IssuePdfCalloutData,
): ConversionReport {
  const project = validateProject(JSON.parse(review.projectSnapshot) as ArchitectProject);
  const saved = calloutData ?? { references: [], placements: [], problem: null };
  const pages = review.sheets.map(sheet => ({
    number: sheet.number,
    report: issueSetPageReport(project, review, sheet.sheetId, saved),
  }));
  if (!pages.length) throw Error("Issue PDF report unavailable: the reviewed issue contains no sheets.");
  const registerStrings = issueRegisterText(review, issuedAt);
  pages[0].report = addPrintableLosses(pages[0].report, registerStrings);
  const allKept = pages.flatMap(page => page.report.kept);
  const viewportCount = allKept.filter(entry => entry.id === "viewports").reduce((total, entry) => total + (entry.count ?? 0), 0);
  const calloutCount = allKept.filter(entry => entry.id === "callouts").reduce((total, entry) => total + (entry.count ?? 0), 0);
  const kept = [
    item("issue-register", 1, "one issue register", `project ${review.projectName}, purpose ${review.purpose}, design revision ${review.designRevision}, issue date and printed sheet order`),
    item("sheet-pages", pages.length, plural(pages.length, "vector drawing sheet"), pages.map(page => page.number).join(", ")),
    item("viewports", viewportCount, plural(viewportCount, "viewport"), pages.map(page => `${page.number}: ${page.report.kept.find(entry => entry.id === "viewports")?.detail ?? "no viewports"}`).join("; ")),
    item("title-blocks", pages.length, plural(pages.length, "title block"), "one saved title block, scale bar and north arrow on each drawing page"),
    ...(calloutCount > 0 ? [item("callouts", calloutCount, plural(calloutCount, "callout"), "placed cross-sheet callouts on the selected sheets; issue-set targets are linked when they are included")] : []),
  ];
  const lost = aggregateSheetLosses(pages);
  return {
    format: "pdf",
    name: "Issue-set PDF",
    scope: `One issue-register page followed by ${pages.length} vector drawing sheet${pages.length === 1 ? "" : "s"} in reviewed print order: ${pages.map(page => page.number).join(", ")}. Each sheet uses its saved layout, viewports, title block, scale bar, north arrow and any placed callouts. This file cannot be imported as an editable design.${saved.problem ? ` The saved callout data is unreadable and this export will omit callouts: ${saved.problem}` : ""}`,
    kept,
    lost,
  };
}

function issuedSheetText(issue: IssueRecord, sheetId: string): string[] {
  const sheet = issue.sheets.find(candidate => candidate.sheetId === sheetId);
  if (!sheet) throw Error("Historical drawing unavailable: this sheet is not in the selected issue.");
  const superseded = sheet.status === "superseded";
  const status = superseded ? "SUPERSEDED" : "HISTORICAL ISSUE";
  const date = issue.issuedAt.slice(0, 10);
  const signOff = issue.signOff
    ? `Checked by ${issue.signOff.checker} (typed, not verified) | Limits: ${issue.signOff.limitations}`
    : "No professional sign-off recorded for this issue";
  return [
    `${status} | Rev ${issue.designRevision} | issued ${date} | Recreated from saved issue`,
    ...(superseded ? [`Superseded by Rev ${sheet.supersededByRevision ?? "unknown"} on ${sheet.supersededAt?.slice(0, 10) ?? "date not recorded"}`] : []),
    signOff,
  ];
}

/** Report a recreated historical sheet from its frozen issue geometry and saved layout, never from today's live design. */
export function issuedDrawingPdfReport(issue: IssueRecord, sheetId: string, callouts: readonly Callout[] = []): ConversionReport {
  const sheet = issue.sheets.find(candidate => candidate.sheetId === sheetId);
  if (!sheet) throw Error("Historical drawing unavailable: this sheet is not in the selected issue.");
  const base = addPrintableLosses(pdfReport(issuedDrawing(issue, sheetId), { callouts }), issuedSheetText(issue, sheetId));
  const calloutScope = callouts.length
    ? `The saved issue snapshot retains the original cross-sheet references and placements; this recreated sheet contains ${plural(callouts.length, "placed callout")}.`
    : "The saved issue snapshot has no placed cross-sheet callouts for this sheet, so this recreated sheet contains no callouts.";
  return {
    ...base,
    name: "Recreated issued sheet PDF",
    scope: `Recreated from saved issue ${issue.id}, issued ${issue.issuedAt}, sheet ${sheet.number}; it is not the original issued PDF. The file uses frozen geometry and this sheet's saved layout, then adds the current historical status label, replacement note when superseded, and the issue's declared typed sign-off. ${calloutScope} ${base.scope.replace(" and placed callouts", "")}`,
    kept: [
      ...base.kept,
      item("historical-record", 1, "saved issue identity and status", `issue ${issue.id}, revision ${issue.designRevision}, issued ${issue.issuedAt}; ${sheet.status} status`),
      ...(issue.signOff ? [item("typed-sign-off", 1, "declared typed sign-off", "checker and limitations are printed and are not authenticated")] : []),
    ],
  };
}
