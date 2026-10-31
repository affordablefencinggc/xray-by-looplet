import { authoredSheets } from "./authoredSheetSet.ts";
import { issueHistory } from "./issueHistory.ts";
import type { ArchitectProject } from "./model.ts";

/**
 * D-12: a reference can point at a detail on the target sheet, which is one of its viewports. The detail is named the way the paper names its viewport (the line printed under it): view, level and scale.
 * For a reference pinned to an issued revision the details are the ones in that revision's frozen layout, not the live sheet's. A sheet with no viewport of its own (the first demonstration sheet) is drawn with a default plan;
 * that plan is its one detail, under the id the paper gives it, so the form offers it and the paper outlines it. The first edit of the sheet's viewports (Add viewport) saves that plan as an explicit viewport under the same
 * id, so a reference to it stays valid; it is gone only if that viewport is removed (Remove viewport), as for any detail. A reference pinned to an issue finds it in the frozen layout.
 */
export type DetailOption = { id: string; label: string };
type ViewportLike = { view: string; levelId: string; scale: string };
/** The id sheets.ts gives the plan it draws for a sheet that has no viewport of its own (sheetViewports). */
export const DEFAULT_VIEWPORT_ID = "default-plan";
/** A sheet's viewports as the paper draws them: its own, or the one default plan of the first level at the sheet's scale. */
const drawnViewports = (layout: { viewports: readonly { id: string; view: string; levelId: string; scale: string }[]; scale: string }, levels: readonly { id: string }[]): { id: string; view: string; levelId: string; scale: string }[] =>
  layout.viewports.length ? [...layout.viewports] : levels[0] ? [{ id: DEFAULT_VIEWPORT_ID, view: "plan", levelId: levels[0].id, scale: layout.scale }] : [];

export const viewportLabel = (v: ViewportLike, levels: readonly { id: string; name: string }[]) => `${v.view.toUpperCase()} / ${levels.find((l) => l.id === v.levelId)?.name ?? "?"} / 1:${v.scale}`;

/** The details of a target sheet: the live sheet's, or the issued revision's when the issue is given. Empty when the sheet or the issue is not there. */
export function targetViewports(project: ArchitectProject, toSheetId: string, toIssueId: string | null): DetailOption[] {
  if (toIssueId !== null) {
    const issue = issueHistory(project).find((i) => i.id === toIssueId), frozen = issue?.sheets.find((s) => s.sheetId === toSheetId);
    if (!issue || !frozen) return [];
    const levels = (issue.snapshot?.levels ?? project.levels) as { id: string; name: string }[];
    return drawnViewports(frozen.layout, levels).map((v) => ({ id: v.id, label: viewportLabel(v, levels) }));
  }
  const live = authoredSheets(project).sheets.find((s) => s.id === toSheetId);
  return live ? drawnViewports(live.layout, project.levels).map((v) => ({ id: v.id, label: viewportLabel(v, project.levels) })) : [];
}
