import { authoredSheets } from "./authoredSheetSet.ts";
import type { ArchitectProject } from "./model.ts";
import { addReference, type SheetReference } from "./sheetReferenceRules.ts";
import { targetViewports } from "./sheetDetailTargets.ts";

/**
 * D-12 (3): a reference is made by clicking a view on the paper. The click names the view (a viewport of the sheet being shown, the target); the person names the sheet the reference is made from (where its callout
 * will be placed) and its label. This module is what the click asks: which sheets a reference can be made from, the label the next one gets, and the design with the new reference in it. It changes nothing itself.
 */

/** The sheets a reference can be made from: the live ones (an archived sheet is not drawn on any more). */
export const fromSheetOptions = (project: ArchitectProject): { id: string; name: string }[] => authoredSheets(project).sheets.filter((sheet) => !sheet.archived).map((sheet) => ({ id: sheet.id, name: sheet.name }));

/** The label the next reference made from a sheet gets: Detail 1, Detail 2 and so on, the first not used on that sheet (whatever the case, as a label is unique on its sheet that way). */
export function nextDetailLabel(project: ArchitectProject, fromSheetId: string): string {
  const used = new Set((project.sheetReferences ?? []).filter((ref) => ref.fromSheetId === fromSheetId).map((ref) => ref.label.toLowerCase()));
  let n = 1;
  while (used.has(`detail ${n}`)) n++;
  return `Detail ${n}`;
}

/** The sheet a reference is made from by default: the first live sheet other than the one being shown, or that sheet itself when it is the only one live. Null when the sheet shown is not live. */
export function defaultFromSheet(project: ArchitectProject, shownSheetId: string): string | null {
  const live = fromSheetOptions(project);
  return live.find((sheet) => sheet.id !== shownSheetId)?.id ?? live.find((sheet) => sheet.id === shownSheetId)?.id ?? null;
}

/**
 * The design with a live reference from one sheet to a view on another (or on the same) sheet, and the reference itself. It is not placed on any paper: placing it is the existing callout step. Throws with the words
 * to show when the reference cannot be made.
 */
export function referenceToView(
  project: ArchitectProject,
  plan: { fromSheetId: string; label: string },
  toSheetId: string,
  viewportId: string,
  makeId: () => string = () => crypto.randomUUID(),
  now: () => string = () => new Date().toISOString(),
): { project: ArchitectProject; reference: SheetReference } {
  if (!fromSheetOptions(project).some((sheet) => sheet.id === plan.fromSheetId)) throw Error("Choose the sheet the reference is made from.");
  if (!targetViewports(project, toSheetId, null).some((view) => view.id === viewportId)) throw Error("That view is not on this sheet.");
  const list = addReference(project.sheetReferences ?? [], { label: plan.label, fromSheetId: plan.fromSheetId, toSheetId, toIssueId: null, toViewportId: viewportId }, makeId, now);
  return { project: { ...structuredClone(project), sheetReferences: list }, reference: list[list.length - 1]! };
}
