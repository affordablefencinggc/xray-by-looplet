# Z-10: a save cut short by a forced process kill, rolled back to the last confirmed revision, in words

No register row is ticked by this work. Synthetic fixtures only (an invented default project; no customer plan, address or imagery). Development browser only. Jev review is pending and no approval is claimed.

## What was wrong (measured)

- Z-10's named boundary: "a partial write after the record was replaced, or a crash in the middle of a save, was not simulated" (B-11, a real forced termination, is a known blocker).
- The recovery journal already rolled an in-flight save back at start, but silently. A person whose window was closed or crashed in the middle of a save got no sentence about what happened to their last change. Reading `WorkspaceStartup.tsx` before this work: only a refused (quarantined) journal was ever shown.

## What changed

- `src/studio/persistence/recoveryJournal.ts`: a rolled-back result now carries `interrupted` (the journal entry of the save that was cut short and the bytes put back, or null when that record did not exist before the save).
- `src/studio/persistence/interruptedSave.ts` (new): turns that into plain words. Project record: `Your project is back at its last confirmed save: "<name>", revision <n>. The change that was being saved was not kept.` First upgrade of an older record: `...back to the older saved project record that was stored before the upgrade, exactly as it was. The upgrade runs again at your next save.` Other stores, an unreadable record and a first write have their own sentences. The note is kept in the tab's sessionStorage so one reload does not lose it.
- `src/studio/persistence/InterruptedSaveNotice.tsx` (new) and `src/studio/WorkspaceStartup.tsx`: a dismissible note over the page ("Got it"), above the live assistant, never moving the layout. The first tablet run of the browser journey found the note sitting under the live assistant (a click on "Got it" was intercepted); its stacking order was raised.
- Unit tests (inside the existing `src/studio/persistence/recoveryJournal.test.ts`, no new test file): the rolled-back result names the interrupted save in the three cases (target written, target not yet written, first write of a record); the wording for each case; the stored note and a damaged stored note.

## Evidence

`browser/z10-crash-rollback.mjs <url> [--expect-red] [--tag=name] [--viewport=desktop|tablet]`, headless Chromium 151 that the script spawns itself on a throwaway profile (so the process can really be killed), desktop 1280x800 and tablet 834x1112, real pointer and keyboard events.

- Journey A (a later save of an upgraded project): the header name is renamed through the real Project name dialog and saved (a confirmed revision). A second rename is typed. A hook stops the page inside the save, between the new project bytes being written (and the journal's in-flight entry) and the journal commit, using a real debugger pause (`debugger;` with CDP Debugger enabled). The harness waits until the half-finished save is on disk (Chromium keeps localStorage in `Default/LocalStorage` and its `-wal`; the harness scans them for the typed name), then kills the whole browser process tree with `taskkill /F`. A new browser process opens the same profile. Asserted: the header shows the last confirmed name and revision; the stored project record is byte for byte the last confirmed save; the journal has no save in flight; the note says so, names the confirmed name and revision, and does not name the unconfirmed one; the note survives one reload, dismisses, and stays gone after a reload; the next save is the next revision after the confirmed one.
- Journey B (the first save of an older schema 1 record, the upgrade itself): same kill. Asserted: the project is the older record again, the stored v1 record is byte for byte unchanged, no v2 record exists, the note says the older record is back and the upgrade runs again at the next save, the Project library lists the interrupted upgrade as `Upgrade started, not confirmed`, and the next save completes the upgrade reusing that entry: one audit entry, `applied`, holding the SHA-256 of the exact original bytes.
- Green run at `8358ab77`: `browser/z10-crash-rollback.json` (PASS, 2 viewports, 8 captures in `runs/`, 0 browser errors). Each viewport's `found` holds journey A's results and `found.journeyB` journey B's (the first version overwrote journey A's text with journey B's; fixed after the 2026-10-28 review), and `browserVersion` names the Chromium build.
- Red run against a build with the journal playback switched off in `WorkspaceStartup.tsx` (the old build's silent state would be a variation; with playback off the unconfirmed save simply stays): `browser/z10-crash-rollback-red-no-rollback-desktop.json` and `...-tablet.json`, each FAIL at the first check after the relaunch: `the project shows its last confirmed save, not the unconfirmed rename (shows: Unconfirmed save ...)`. The red run's only capture is the pre-kill rename dialog, in `runs-red/` for each viewport (the failure comes before the next capture).
- Unit red: putting the old rolled-back result back, and changing the note wording, each turned the new tests red (2 and 1 failing, then restored).
- Every capture in `runs/` (8) and `runs-red/` (2) was opened and read: 01 shows the rename dialog with the unconfirmed name typed before the kill; 02 the project after the restart at its last confirmed revision with the note; 03 (journey B) the older record back with the note; 04 the Project library listing `Upgrade started, not confirmed`, at both sizes.

## Limits

- The kill is a real termination of a process we started, but at a chosen point (the page is stopped at the journal commit write), not at a random instant of a random write. A storage engine that loses an acknowledged write cannot be tested this way.
- Chromium's own write-ahead log is read to know when the half-finished save is on disk; the kill is not before it.
- There is still no application version upgrade path (installer, updater) to test; this proves the data upgrade the app has and the journal.
- Mixed-version windows, a disk-full, and a second window racing the upgrade are not exercised here (the editing lock keeps a second window read-only).
- A reload straight after a load can land on the app's own "Project is currently open in another window (Read-Only Mode)" screen while the old document's lock is still being released. This was seen under load; the harness presses the screen's own Retry and records each press in the JSON (`retryPressed`). It is not caused by this work (the lock and startup code were not changed); reported as a finding.
- A relaunched Chromium reopens the tab the killed profile had (session restore). That second tab holds the editing lock, so the harness drops the old session folder before relaunching; the stored data is untouched.

## Proposed register wording (the chief applies it)

Z-10: the boundary "a partial write after the record was replaced, or a crash in the middle of a save, was not simulated" is now closed for the project record: a real forced kill of the browser process in the middle of a save, on desktop and tablet, leaves the last confirmed revision (byte for byte) and the app says so in words; the first upgrade of an older record interrupted the same way leaves the older record untouched, lists the upgrade as not confirmed, and the next save completes it. Code commit `0d776a38` (the note, journal result), `33602a3d` (tests), `a409eccd` (shared page-note stack); proof `proof/growth/2026-10-27-z10-crash-rollback/README.md`. Still open: no application version upgrade path (installer or updater), mixed-version windows, disk-full and a second window racing the upgrade; the kill is at a chosen point. Remains partial.

## Gates (branch tip `2c44207a`; `071764a5` merges integration `3fc9d691`)

- `node scripts/run-src-tests.mjs`: 13 batches, 4718 tests, 0 failures, exit 0 (the manifest accepted it, so no new test file is unregistered).
- `npx tsc --noEmit`: exit 0, no output.
- `npm run build`: exit 0 (the database migration step is skipped because `DATABASE_URL` is unset).
- Planning suites (assessment, audit-crosswalk, audit-reference-lock, evidence-paths, coordination): 34 tests, 34 pass.
- `node scripts/proof-expiry.mjs`: 15 verified rows, 15 current, 0 expired, 0 unpinned. Partial rows made stale by this branch: B-03, B-08, B-14, Z-10 (their own code moved) and Q-12 (`projectRegistry.ts` changed); they still say partial. Python engine suite: not run (nothing under `engine/python` changed).
- The code each evidence run used: B-03 green and red and B-08 green at `2c44207a`; B-14 and Z-10 green and red, and B-08 red, at `8358ab77`. `2c44207a` changes only the wording of the Duplicate note (`projectDuplicateModules.ts`) and its test, which the B-08, B-14 and Z-10 journeys do not show. Each JSON's `source.commit` names its commit.
- Commits, by row. First round: Z-10 `0d776a38`, `33602a3d`; B-14 `b820e8d6`; B-03 `c5cbf789`, `3eefb4e2`, `aed4459a`; B-08 `a0138a23`, `ce8fe69e`; shared library and page host `883352f5` (B-03 and B-08), `a409eccd` (B-03 note, Z-10 stack), `ba0f8d65` (B-03 and B-08 wording); first evidence `9be8e89e`. After the 2026-10-28 review: `8358ab77` (B-08: the context log, the kept original in the legacy slot, materials recovery rows, one place per key shape, review counts tied to their project and photos counted without reading their bytes; B-14: an archive per entry; B-03: the full not-carried list), `2c44207a` (B-03: the note says "Not carried over"; this commit also took the first-round evidence files out of the index, and the evidence commit that follows adds the new runs back). Merges `e33f91c5` (integration `e6fe47a5`) and `071764a5` (integration `3fc9d691`).

## How the red runs were made

Each break was applied to the working tree, that row's two red runs (desktop and tablet) were made against it, and the break was then restored with `git checkout --`. The `source.changes` field of each red JSON names exactly the files that were broken while it ran.

- Z-10, at `8358ab77`: the startup journal playback switched off in `WorkspaceStartup.tsx`. Fails at the first check after the relaunch (the unconfirmed name is still shown).
- B-14, at `8358ab77`: the audit in `persistTakeoff` switched off in `altitudeTakeoff.ts`. Fails at the first check that the takeoff entry is listed (`0 !== 1`).
- B-08, at `8358ab77`: the context log's remove stubbed to remove nothing in `projectDataBrowser.ts` (the B-03 break in `ProjectLibrary.tsx` was in the same tree; the B-08 journey does not use Duplicate). Fails at `no IndexedDB row of the deleted project remains` with `context-log: 2`.
- B-03, at `2c44207a`, alone: the module copy stubbed in `ProjectLibrary.tsx`. Fails at the note check (the note no longer lists the design and other workspaces).

The unit tests added after the review (the context log in the browser store list, the new key shapes, ids equal to key tokens owning nothing, this project's original in the legacy slot, the review's photo count, separate archives for two upgrades) were each red against the code before `8358ab77`. The green runs were made on clean committed trees.
