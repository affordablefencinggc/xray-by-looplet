# B-10 re-proof on the wave 33 tree (2026-10-30, the chief xray-engine-ad)

Row: **B-10 Backup integrity preview**

Why: wave 33 changed files this row lists or depends on since its last pin (`f18496c0`): src/studio/BackupRestoreReview.tsx (the review's text goes through safeErrorText, w-assistant), src/studio/ProjectBackups.tsx (the contents list names the saved model alignment) and src/studio/backupRestorePreflight.ts (the alignment is a row and a warning in the restore impact review, w-services).

Result: **PASS at desktop 1280x800 and tablet 834x1112, first attempt, 0 browser errors.**

## What was run

- Code commit `19c6b32f267f534db2c4ae7d9832403c1888e2bd` (HEAD of C:/repos/xray-engine-b0, branch `merge/wave-1030t`, the wave 33 merge tree: tsc 0, run-src-tests 0, build 0). The harness records source commit 19c6b32f2 and no change under src. Nothing installed. The chief's dev server on 127.0.0.1:8140; headless; real pointer and keyboard input; TEMP and TMP inside the clone.
- Harness: `browser/b10-corrupt-original.mjs`, copied unchanged (cmp identical) from `proof/growth/2026-10-30-wave32-reprove-B-10/browser`.
- Command: `node proof/growth/2026-10-30-wave33-reprove-B-10/browser/b10-corrupt-original.mjs http://127.0.0.1:8140/`; exit 0; log `browser/b10-corrupt-original.log`; evidence `browser/b10-corrupt-original.json`.

## Results

Four checks per size, all pass: backup-saved, review-clean ('Integrity review complete. Workspace unchanged.'), restore-refused (after the stored original is corrupted by the fixture the review refuses with the stale-review text) and browser-errors (none).

Against the previous run (`../2026-10-30-wave32-reprove-B-10/browser/b10-corrupt-original.json`), keys dropped for time, host and commit: the differences are the wall-clock time inside the backup list item, the active-record hashes (a record carries the new optional alignment field) and the screenshot byte counts and hashes. Check names, figures and the refusal wording are unchanged.

## Captures

Opened with the Read tool: desktop-1280x800/02-restore-refused.png (Project backups dialog for 'Library proof', Review restoration, the refusal text 'The backup, editing project or target storage changed since the previous review. The earlier review is stale. Original plan "Synthetic-B10-Source.svg" has a reused identity, different metadata or corrupt bytes. ...', the list entry '1 plans, 0 photos, saved 10/30/2026, 3:38:37 PM') and tablet-834x1112/01-review-clean.png (the same dialog in one column: Referenced files 'Stored and verified', Verified backup contents, 'Integrity review complete. Workspace unchanged.').

## Limits

Headless browser on a development server, synthetic fixture. No production, native, hardware or customer-data claim. Jev review pending; not an approval.

Code commit `19c6b32f`. Code: `src/studio/backupRestorePreflight.ts`; `src/studio/workspaceRestoreStorage.ts`; `src/studio/BackupRestoreReview.tsx`; `src/studio/ProjectBackups.tsx`. Re-proof: `proof/growth/2026-10-30-wave33-reprove-B-10/README.md`.
