# B-14 Migration and retention (worker wk-b14, 2026-11-06)

Row: **B-14 Migration and retention** - "Older supported backups upgrade with a reversible audit record."
Branch `feature/proof-b14-z01-1106`, started from integration tip `77b3fc60c`. Synthetic fixtures only. Headless Chromium on a development
server at desktop 1280x800 and tablet 834x1112. Jev review is pending and no approval is claimed. No register row is edited or ticked here.

## Step 1: the decision, written before anything was built

**Decision: NOT met.** Reasoning, from the acceptance sentence alone, checked against the code:

1. "Older supported backups". The app says which older backups it supports: `ProjectBackups.tsx` ("What this package includes") says v2 and v3
   packages "can still be reviewed and restored" and that v1 packages "can be inspected and imported but not restored";
   `isRestorableBackupFormat` in `src/studio/projectBackup.ts` is true for v4, v3 and v2 only. So the older supported backups are the v2 and v3
   packages (v1 is inspect-only).
2. "upgrade". Nothing upgrades a backup. A package is stored byte for byte as imported (`storeProjectBackup`), and a restore writes the records
   the package carries verbatim (`planRestoreMutations`); the record families an older package did not carry are preserved, never inferred
   deleted. There is no conversion of an older package to the current one and no step that says "this package was older".
3. "reversible audit record". The upgrade history (`MigrationAuditPanel`, "Project record upgrades") lists only two things: the project
   record's schema 1 to 2 upgrade and the source takeoff's v1 to v2 upgrade. A restore of an older package leaves two things behind: a recovery
   copy stored in the backup library ("Before restore - <project>") and a retained restore journal in IndexedDB (`xray-workspace-restore-v1`).
   Neither is shown in the upgrade history, the journal is not shown anywhere, and the only way back is the person finding the recovery copy and
   running a second restore of it. That is a recovery path, not an audit record with a reverse action.
4. The row also still has the third stored-record upgrade unaudited: the saved 3D view record (`xray:model-view-record:v1:<project>` is
   re-written under the per-drawing v2 key and the v1 bytes are removed when the Render page opens, `loadRecordedModelView` in
   `src/studio/modelViewSnapshot.ts`). No original is kept, nothing is recorded and nothing can be reversed.

What IS met (re-run below at the current tip, unchanged harness): the project record's schema 1 to 2 upgrade and the source takeoff's v1 to v2
upgrade each write an audit entry before the write, keep the original, can be reversed (later edits archived on confirmation) and have a 90 day
retention line; a failed audit refuses the upgrading save.

**Why nothing was built.** The addendum says to stop after the analysis when the row needs an owner decision or a feature bigger than a small
build, and never to edit `src/studio/modelViewSnapshot.ts`. Both apply: the 3D view record's audit has to live in that file (the move and the
removal of the v1 bytes are inside `loadRecordedModelView`, and its only caller is `RenderStudio.tsx`, which ticked R rows list), and "upgrade
an older backup with a reversible audit record" has no obvious meaning until the owner decides what a reversed restore should do (see
"Owner questions"). The exact change and the questions are written down below; this package measures the present behaviour so the decision is
made on facts.

(Sections below are filled in as the measurements are made.)
