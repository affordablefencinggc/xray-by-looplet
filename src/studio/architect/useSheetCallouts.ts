import type { ArchitectProject } from "./model.ts";
import { authoredSheets } from "./authoredSheetSet.ts";
import { paperSize } from "./sheets.ts";
import type { SheetReference } from "./sheetReferenceRules.ts";
import { calloutsForSheet, type Callout } from "./sheetCallouts.ts";
import type { CalloutPlacement } from "./sheetCalloutPlacements.ts";

type PlacedProject = Pick<ArchitectProject, "id" | "sheetReferences" | "calloutPlacements">;
export type SheetCalloutData = {
  references: SheetReference[];
  placements: CalloutPlacement[];
  /** Why callouts cannot be used right now, or null. The references are part of the design now, so this is always null; it stays in the type for the callers that say it. */
  problem: string | null;
};

/** The project's cross-sheet references and where it places them: both are part of the design, so the callouts of a design are the same in any browser and in any backup of it. */
export function savedCalloutData(project: PlacedProject): SheetCalloutData {
  return { references: project.sheetReferences ?? [], placements: project.calloutPlacements ?? [], problem: null };
}

/** The same data for the sheets panel; the design re-renders the panel when it changes, so nothing is watched. */
export const useSheetCallouts = (project: PlacedProject): SheetCalloutData => savedCalloutData(project);

/** The callouts of the active sheet as an export of this project would print them, on the active sheet's own paper. */
export function activeSheetCallouts(project: ArchitectProject, data: SheetCalloutData): Callout[] {
  return calloutsForSheet(project, authoredSheets(project).activeId, data.references, data.placements, undefined, paperSize(project));
}
