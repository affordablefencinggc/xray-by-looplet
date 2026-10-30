import { authoredSheets } from "./authoredSheetSet.ts";
import { issueHistory } from "./issueHistory.ts";
import type { ArchitectProject } from "./model.ts";

/**
 * D-12: a reference can point at a detail on the target sheet, which is one of its viewports. The detail is named the way the paper names its viewport (the line printed under it): view, level and scale.
 * For a reference pinned to an issued revision the details are the ones in that revision's frozen layout, not the live sheet's.
 */
export type DetailOption = { id: string; label: string };
type ViewportLike = { view: string; levelId: string; scale: string };

export const viewportLabel = (v: ViewportLike, levels: readonly { id: string; name: string }[]) => `${v.view.toUpperCase()} / ${levels.find((l) => l.id === v.levelId)?.name ?? "?"} / 1:${v.scale}`;

/** The details of a target sheet: the live sheet's, or the issued revision's when the issue is given. Empty when the sheet or the issue is not there. */
export function targetViewports(project: ArchitectProject, toSheetId: string, toIssueId: string | null): DetailOption[] {
  if (toIssueId !== null) {
    const issue = issueHistory(project).find((i) => i.id === toIssueId), frozen = issue?.sheets.find((s) => s.sheetId === toSheetId);
    if (!issue || !frozen) return [];
    const levels = (issue.snapshot?.levels ?? project.levels) as { id: string; name: string }[];
    return frozen.layout.viewports.map((v) => ({ id: v.id, label: viewportLabel(v, levels) }));
  }
  const live = authoredSheets(project).sheets.find((s) => s.id === toSheetId);
  return live ? live.layout.viewports.map((v) => ({ id: v.id, label: viewportLabel(v, project.levels) })) : [];
}
