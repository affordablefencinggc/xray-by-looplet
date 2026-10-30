# B-10 re-proof on the wave 32 tree (2026-10-30, re-proof worker for the chief xray-engine-ad)

Row: **B-10 Backup integrity preview**

Why: wave 32 changed files this row lists or depends on since its last pin (`97bc8929`): src/studio/ProjectBackups.tsx (wave 32 changes, commit 8649b7593: the Backups and Archive notices go through safeErrorText). Harness reaches Project > Backups, the verified backup contents, the restore review and the refusal text.

Result: **PASS at desktop 1280x800 and tablet 834x1112, first attempt, 0 browser errors.**

## What was run

- Code commit `f18496c0` (HEAD of the clone C:/repos/xray-engine-b0, branch `merge/wave-1030s`, the chief's merge clone). No product code changed for the run: the harness evidence records the source tree clean under src (where it records it). Nothing installed. The chief's dev server on 127.0.0.1:8140; installed Chrome or Playwright Chromium as the harness chooses, headless; real pointer and keyboard input; TEMP and TMP inside the clone, throwaway profiles removed by the harness.
- Harness: `browser/b10-corrupt-original.mjs`, copied unchanged (cmp identical) from `proof/growth/2026-10-30-reprove-B-10-lifecycle/browser`, the package that last pinned this row at `97bc8929`.
- Command: `node proof/growth/2026-10-30-wave32-reprove-B-10/browser/b10-corrupt-original.mjs http://127.0.0.1:8140/`; exit 0; log `browser/b10-corrupt-original.log`; evidence `browser/b10-corrupt-original.json`. Recorded source commit f18496c0a53e7103ae7909b0d87e7c788c4b959c, srcChanges empty. The harness deletes its throwaway profile.

## Results and hand checks

Four checks per size, all pass: backup-saved ('Library proof - 10/30/2026', revision 2, 1 plan, 0 photos, 3.3 KB; the stored original is 274 bytes, first byte 60, hex 3c73766720786d6c6e733d2268747470 = '<svg xmlns="http'), review-clean ('Integrity review complete. Workspace unchanged.'), restore-refused (after the stored original's first byte is set to 0 by the fixture, the review refuses: 'The backup, editing project or target storage changed since the previous review. The earlier review is stale. Original plan Synthetic-B10-Source.svg has a reused identity, different metadata or corrupt bytes. Existing originals must not be overwritten. Current original plan ... does not match the open project's metadata; a complete before-restore backup cannot yet be made.', and the active project record is unchanged: activeRecordUnchanged true), browser-errors (count 0).

## Against the previous evidence

Compared with `proof/growth/2026-10-30-reprove-B-10-lifecycle/browser/b10-corrupt-original.json` with the volatile keys dropped: two differences per the whole file, both the wall-clock time inside the backup list item text ('saved 10/30/2026, 11:05:44 AM' then, '12:52:07 PM' now, and the same for tablet). Everything else, including the refusal wording, the byte figures and the unchanged-record flags, is identical.

## Captures

Opened with the Read tool: desktop-1280x800/02-restore-refused.png: Project backups dialog for 'Library proof' over the workspace, Review restoration section with the stale-review refusal text quoted above, a 'Review restore impact' button and 'Close contents', and the list entry 'Library proof - 10/30/2026, revision 2, 3.3 KB, 1 plans, 0 photos, saved 10/30/2026, 12:52:07 PM' with Inspect, Download, Rename, Archive. tablet-834x1112/01-review-clean.png: the same dialog in one column: Referenced files 'Stored and verified', backup name field, 'Verified backup contents' with 'hashes verified', 'The open workspace remains unchanged.', and 'Integrity review complete. Workspace unchanged.' with Current and Snapshot lines both 'Library proof . revision 2'. No clipping or overlap in either. Other captures (01 desktop, 02 tablet) were not opened individually.

## Limits

As in the row. Headless browser on a development server. No production, native, hardware or customer-data claim. Jev review pending; not an approval. The chief applies the register text.

## Proposed register text (append to the row)

Re-run and pinned 2026-10-30 on the wave 32 tree (ProjectBackups.tsx changed): PASS in headless Chrome at desktop 1280x800 and tablet 834x1112, 0 browser errors, every check and figure the same as the re-proof at `97bc8929` (only the saved-at clock time in the list differs).

Code commit `f18496c0`. Code: `src/studio/backupRestorePreflight.ts`; `src/studio/workspaceRestoreStorage.ts`; `src/studio/BackupRestoreReview.tsx`; `src/studio/ProjectBackups.tsx`. Re-proof: `proof/growth/2026-10-30-wave32-reprove-B-10/README.md`.
