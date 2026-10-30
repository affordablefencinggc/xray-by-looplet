/**
 * B-09 (Codex A finding 9): what the restore preview shows for each row, in words.
 *
 * The impact review (backupRestorePreflight.ts) lists the same record kinds twice when the snapshot is another project: once for the
 * snapshot's project and once for the open project. Shown as one list, two "Architectural design" rows could not be told apart, and a
 * kept record with nothing saved at it read as an existing value being kept. So the rows are grouped under the project they belong to,
 * each group headed by its role and name, and a kept address with nothing saved is "nothing saved", not "preserve".
 */
import type { BackupRestorePreflight, RestoreImpactRow } from "./backupRestorePreflight.ts";

export type RestoreImpactGroup = { scope: RestoreImpactRow["scope"]; heading: string; rows: RestoreImpactRow[] };

/**
 * The action as the preview says it. A record the restore leaves alone is "preserve" only when something is saved there, and "unchanged"
 * only when there is a saved value to match; with nothing saved (and, for "unchanged", nothing in the package) it is "nothing saved".
 */
export function restoreActionWords(row: RestoreImpactRow): string {
  if (row.action === "preserve" && !row.existing) return "nothing saved";
  if (row.action === "unchanged" && !row.existing && !row.incoming) return "nothing saved";
  return row.action;
}

const ORDER: RestoreImpactRow["scope"][] = ["target-project", "current-project", "workspace", "global"];

/** The rows grouped by whose they are, in the order: the snapshot's project, the open project, this browser's workspace, every project. */
export function restoreImpactGroups(review: Pick<BackupRestorePreflight, "project" | "rows">): RestoreImpactGroup[] {
  const { current, target, sameProject } = review.project;
  // The names as the review's own "Current: ... / Snapshot: ..." line and the dialog title give them, so one screen uses one name.
  const name = (value: string) => value.trim() || "Untitled project";
  const heading = (scope: RestoreImpactRow["scope"]) => {
    switch (scope) {
      case "target-project": return sameProject
        ? `This project: ${name(target.name)} (open now, and what this backup restores)`
        : `Snapshot project: ${name(target.name)} (what this backup restores)`;
      case "current-project": return `Open project: ${name(current.name)} (open now; it stays in the library)`;
      case "workspace": return "This browser's workspace";
      case "global": return "Every project on this device";
    }
  };
  return ORDER.map((scope) => ({ scope, heading: heading(scope), rows: review.rows.filter((row) => row.scope === scope) })).filter((group) => group.rows.length);
}
