import type { IssueRecord } from "./issueHistory.ts";
import type { ArchitectProject } from "./model.ts";
import { calloutsForSheet, type Callout } from "./sheetCallouts.ts";

/**
 * D-12: the callouts of a re-created earlier issue. An issue freezes the references and the places of the callouts the design had when it was made (issueHistory.ts); a sheet re-created from it prints
 * those callouts, whatever the design has done to its references since. Whether each target can still be trusted is judged against the design as it stands now (a target replaced since is flagged
 * SUPERSEDED), like a live callout. A single re-created sheet is one page, so its callouts are printed and are not links; the links are in the issue set that was exported when the issue was made.
 * An issue made before callouts were frozen holds none, so it prints none.
 */
export function issuedCallouts(issue: IssueRecord, sheetId: string, project: ArchitectProject): Callout[] {
  const sheet = issue.sheets.find((s) => s.sheetId === sheetId), frozen = issue.snapshot;
  if (!sheet || !frozen?.sheetReferences?.length) return [];
  const paper: [number, number] = sheet.size === "A1" ? [841, 594] : [420, 297];
  return calloutsForSheet(project, sheetId, frozen.sheetReferences, frozen.calloutPlacements ?? [], undefined, paper);
}
