import type { BomIssue } from "./bomContract.ts";

/**
 * The Materials / BOM panel's "Resolve before generating" list, kept current.
 *
 * The list comes from the last build check. An assumption the reviewer has accepted since then is no longer an open issue, so it is
 * dropped straight away instead of staying until "Check again" is pressed. Every other issue stays until the next check.
 */
export function currentBomIssues(
  issues: readonly BomIssue[],
  recipes: ReadonlyArray<{ id: string; assumptions: ReadonlyArray<{ id: string; status: string }> }>,
): BomIssue[] {
  const accepted = new Set(recipes.flatMap((recipe) => recipe.assumptions.filter((a) => a.status === "accepted").map((a) => `recipeSet.${recipe.id}.assumptions.${a.id}`)));
  const current = issues.filter((issue) => !(issue.code === "assumption" && issue.path !== null && accepted.has(issue.path)));
  return current.length === issues.length ? (issues as BomIssue[]) : current;
}

/** What the panel says when "Accept assumption" is pressed before a reviewer is named. It is not a build problem. */
export const REVIEWER_NEEDED_TO_ACCEPT =
  "Enter your name under Responsible estimator first. An assumption is only accepted in a named reviewer's name.";
