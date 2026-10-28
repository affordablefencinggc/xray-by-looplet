# B-10 re-proof, 2026-10-28 (w-reprove)

Row: **B-10 Backup integrity preview** - Corrupt or missing assets block
replacement before any write.

Why: the ticked row named no code commit (`no-pin`). Its 2026-09-11 proof was
a CDP scenario with script clicks. Daniel's decision of 2026-10-28: re-run on
current code and pin, or send back to partial.

Result: **PASS** for the browser path below.

## What was run

- Code commit `6bdf2f330` (integration tip); the run was made at branch
  commit e60c8ef0, which differs only by proof files (`srcChanges: ""`).
  Own vite dev server on 127.0.0.1:8137.
- Harness: `browser/b10-corrupt-original.mjs`, NEW: a Playwright port of the
  09-11 asset-conflict scenario (`proof/growth/2026-09-11-restore/asset-conflict.json`),
  with real mouse clicks, keyboard typing and the real file chooser at
  1280x800 and 834x1112. The one scripted step, as in the original, is the
  fixture-only damage: the stored original's first byte is set to 0 in
  IndexedDB after the review, standing for corruption after review.
- Two differences from 09-11, both because the app changed: originals now
  live in the `projectDocuments` store scoped by project (was `documents`),
  and backups are listed per project, so the review is made from the
  backed-up project's own list after switching to another project and back
  (09-11 reviewed it from the other project).
- Command: `node proof/growth/2026-10-28-reprove-B-10/browser/b10-corrupt-original.mjs http://127.0.0.1:8137/`
  exit 0 at 2026-10-28 14:43; log ends "B-10 acceptance passed at
  desktop-1280x800 and tablet-834x1112."; evidence
  `browser/b10-corrupt-original.json`.

## Results (both sizes)

1. "Library proof" created, the synthetic SVG imported (stored original 274
   bytes starting 3c 73 76 67 = "<svg"), backup saved ("Library proof -
   revision 2 - 1 plans - 0 photos").
2. Switched to "Before restore" and back; Backups, Inspect, Review restore
   impact: "Integrity review complete. Workspace unchanged.", no conflicts.
3. The stored original's first byte set to 0 (fixture-only).
4. Restore this snapshot and reload: refused with "The backup, editing project
   or target storage changed since the previous review. The earlier review is
   stale. Original plan "Synthetic-B10-Source.svg" has a reused identity,
   different metadata or corrupt bytes. Existing originals must not be
   overwritten. ..." The page did not reload, the editor stayed mounted, the
   active project record is byte-identical to before the attempt, and the
   damaged stored bytes are kept as they were (not overwritten).
5. Zero browser errors.

## Captures (all 4 opened and inspected)

`runs/<size>/01-review-clean.png` (review complete, current and snapshot both
revision 2, rows "unchanged" / "preserve") and `02-restore-refused.png` (the
refusal text under the review; the backup still listed).

## Code the behaviour depends on

`src/studio/backupRestorePreflight.ts`; `src/studio/workspaceRestoreStorage.ts`;
`src/studio/BackupRestoreReview.tsx` (the row's own list) and
`src/studio/ProjectBackups.tsx` (the backup dialog driven here).

## Proposed register text (append to the B-10 row)

Code commit `6bdf2f33`. Code: `src/studio/backupRestorePreflight.ts`; `src/studio/workspaceRestoreStorage.ts`; `src/studio/BackupRestoreReview.tsx`; `src/studio/ProjectBackups.tsx`. Re-proof: `proof/growth/2026-10-28-reprove-B-10/README.md`.

## Limits

The browser run covers a corrupt original after review. Missing or corrupt
package assets and source collisions rest on the unit tests, as before. The
review here is for a snapshot of the same project at the same revision.
Headless Chrome. No production, native, hardware or customer-data claim. Jev
review pending; not an approval.
