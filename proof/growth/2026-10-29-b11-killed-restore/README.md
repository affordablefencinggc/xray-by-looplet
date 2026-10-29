# B-11: a backup restore cut short by a real process kill is rolled back, byte for byte, and the screen says so

No register row is ticked by this work. Synthetic fixtures only (invented project names). Development server and headless Chromium only; no native, installed-app or production claim. Jev review is pending and no approval is claimed. Proof only: no application code changed for this row.

## What was wrong (measured)

B-11's named boundary: "actual forced process termination mid-write, mixed-version windows and native recovery drills are not proved". The backup-restore journal's recovery of a prepared or writing restore had been driven only by injected failures and a simulated persisted interruption, never by a real process kill. (Z-10, 27 Oct, killed the browser in the middle of an ordinary project save; this is the backup restore, the other journaled write.)

## Evidence

`browser/b11-killed-restore.mjs <base url> [--expect-red] [--viewport=desktop|tablet]`, headless Chromium 151.0.7922.34 that the script spawns itself on a throwaway profile (so the process can really be killed), desktop 1280x800 and tablet 834x1112, real clicks and typing.

- Through the screen: the project is renamed to `Backed up state <mark>` (Project name dialog) and saved; Backups > Save project backup; the project is renamed to `Later state <mark>` and saved (revision 3). Then Backups > Inspect > Review restore impact: the review lists `Active editing project: replace` (snapshot revision 2) and every other record `unchanged`; Restore this snapshot and reload.
- The stop: a localStorage write hook installed before the app loads stops the page with a `debugger` statement right after the restore writes the backed-up project record into the project slot (`xray:fencing-job:v2`), before the restore journal records the commit. The record in the slot at the stop is byte for byte the backed-up save. The run then waits, with the page stopped, until the profile's localStorage database files change (the browser writes them on its own timer: 51.5 s on desktop, 50.4 s on tablet), and kills the whole browser process tree with `taskkill /F`.
- After the kill, the profile's own localStorage database (SQLite, read with `node:sqlite`, table `map_entries`) holds `Backed up state <mark>` in the project slot: the half-finished restore is on disk.
- A new browser process opens the same profile. Asserted at both sizes: the start screen says `Previous saved workspace recovered. An earlier restore was interrupted.` with Open workspace, Retry, Download requested backup and Download recovery copy; the project slot is byte for byte the record from before the restore (SHA-256 recorded before and after, equal); Open workspace opens the project as `Later state <mark>`; the backup is still in the library, so the restore can be run again.
- Green at `5bf54535` (no source change in the tree): `browser/b11-killed-restore.json` (PASS, 2 viewports, 6 captures in `runs/`, 0 browser errors).
- Red (`src/studio/workspaceRestore.ts` changed so an interrupted restore found at start is left as it is instead of rolled back; the JSON's `source.changes` names it): `browser/b11-killed-restore-red-desktop.json` and `...-red-tablet.json`, each FAIL at `the screen says the earlier restore was interrupted`. The red start screen says `Restoring saved project records.` with Retry, and the half-restored record stays in the slot. Captures in `runs-red/`. A first desktop red attempt failed earlier, at the disk check (the write had not reached disk before the 90 s limit), and was rerun; only the rerun's JSON is kept.
- Captures read (6 green, 4 red): 01 the restore impact review (replace the active project, the rest unchanged); 02 after the restart, the start screen with the recovery sentence (green) or `Restoring saved project records.` (red); 03 the workspace open at `Later state <mark>` with `Saved on this device`. All at both sizes.

## Limits

- The restore in this run replaced one record (the project record); the other records already matched the snapshot. The kill came after that record was written and before the commit, which is the window the journal protects; a restore writing many records was not killed between two of them.
- The stop is at a chosen point (right after the project slot write), not at a random instant; the browser's own write-ahead logging is trusted for the bytes it reports as written.
- Mixed-version windows (two app versions open against one profile) and native (Tauri) recovery drills are not run here.
- Development server only.
- The development server was started directly with Vite rather than through `scripts/with-app-env.mjs`, so sign-in was on and its session call (`/api/auth/get-session`) answered 404 online; the harness filters "Failed to load resource" lines, as every lifecycle harness does. Nothing in this row depends on sign-in.

## Proposed register wording

B-11: the boundary "actual forced process termination mid-write ... not proved" is closed for the two journaled writes: a project save (Z-10, 27 Oct) and now a backup restore. In a real headless browser at desktop and tablet, a restore started through Backups was stopped right after it wrote the backed-up project record, the record was confirmed on disk in the profile's own localStorage database, and the browser process tree was killed with taskkill /F; the next start said "Previous saved workspace recovered. An earlier restore was interrupted.", the project record was byte for byte the one from before the restore, the workspace opened at that state and the backup stayed in the library; with the start-up rollback switched off the same kill leaves "Restoring saved project records." and the half-restored record. Proof only (no code change); proof `proof/growth/2026-10-29-b11-killed-restore/README.md`. Still open: mixed-version windows, native recovery drills, and a kill between two records of a multi-record restore. Remains partial.

## Gates

No application code changed for this row; the gates are those of the branch at `8134f6bd` (B-05 README): 13 batches, 5067 tests, 0 failures; `npx tsc --noEmit` exit 0; `npm run build` exit 0; planning suites 34 of 34; proof-expiry 15 of 15 and 44 of 44 ticked rows current.
