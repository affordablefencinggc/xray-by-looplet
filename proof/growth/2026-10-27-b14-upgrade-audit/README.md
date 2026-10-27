# B-14: the upgrade audit covers module records, and a kept original has a retention period

No register row is ticked by this work. Synthetic fixtures only. Development browser only. Jev review is pending and no approval is claimed.

## What was wrong (measured)

B-14's named boundary: "Only the main project record's schema 1 to 2 upgrade is audited; backup-archive restore and per-module records are not. Reversal applies to the open project's main record; there is no retention period for the kept original."

Measured in the code (corrected after the 2026-10-28 review): the app performs three stored-record upgrades. The project record (schema 1 to 2, audited since B-14); the saved 3D view record (`xray:model-view-record:v1:<id>` is re-written under the per-drawing v2 key and the v1 bytes are removed when the model view opens, `modelViewSnapshot.ts`), which has NO audit, kept original or reverse and is not changed by this work; and the source takeoff (`xray.source-takeoff/v1` to `v2`), which `persistTakeoff` rewrote under the SAME key, so the first save destroyed the v1 bytes with no audit and no way back. A third thing, workspace backup packages in format v1, is only ever inspected: `planRestoreMutations` refuses to restore anything but v2, so there is no backup upgrade to audit.

## What changed

- `src/studio/persistence/migrationAudit.ts`: one audit history for two kinds of entry. Module-record entries (`kind: "module-record"`, `module`, `mainKey`) archive the original bytes first (read back) under a key of their own entry (after the review: two applied upgrades of the same bytes used to share one archive, so discarding one removed the other's; a test now covers it), write the audit entry, and only then is the record rewritten; if either cannot be stored the upgrading save is refused and nothing is left behind. `reverseModuleMigration` puts the exact original bytes back (refused when the archive is gone or changed; refused after later edits unless the person confirms, and those edits are archived byte for byte first). `discardModuleOriginal` needs the typed phrase and removes only the archive. The project record's reverse and discard now look only at project-record entries. The archive lives under the audit record's own key family (`xray:migration-audit:v1:<id>:original:<module>:<sha>`), so the standing key-family guard in `adversarialStores.test.ts` stays green without editing it.
- `src/studio/construction/altitudeTakeoff.ts`: `persistTakeoff` audits a v1 to v2 upgrade as above; a v2 save is not audited.
- `src/studio/persistence/retention.ts` (new): the periods (kept original 90 days, binned project 30 days). A period only says when discarding is due; nothing is ever discarded by itself. An unreadable date never counts as expired.
- `src/studio/persistence/MigrationAuditPanel.tsx`: lists every entry (Project record, Source takeoff), each applied entry's kept original with `Kept until <date>: N days left.` or `Its retention period has passed ... Nothing is deleted until you choose to delete it.`, a Reverse button per entry, and the confirmed reverse with archived later edits.
- Tests (inside existing files, no new test file): `migrationAudit.test.ts` (module audit order and refusals, reverse, discard, retention, and project entries untouched by module ones) and `altitudeTakeoff.test.ts` (4 tests: the audit and archive, a refused audit, reverse and later edits, no audit for v2). Break-it runs: removing the later-edits guard (1 failing) and removing the audit in `persistTakeoff` (3 failing), restored.

## Evidence

`browser/b14-upgrade-audit.mjs <url> [--expect-red] [--tag=name] [--viewport=desktop|tablet]`, headless Chromium, 1280x800 and 834x1112, real clicks and typing in Project > Project library.

- The project record's upgrade is done through the screen (an older schema 1 record, then the Project name dialog). The source takeoff has a screen only when the Altitude sample drawing is open, which is not a public fixture, so its v1 record is written with the module's own factory and its first save is the module's own `persistTakeoff` called from the page; that is stated plainly. Everything after (the entries, retention lines, Reverse, the confirmed reverse, Discard) is the real library panel.
- Checks: both entries listed with the SHA-256 of the exact original bytes (both asserted) and `90 days left`; Reverse source takeoff upgrade puts the exact v1 bytes back (byte-compared after the reload); a second upgrade then a later edit: Reverse is refused in words, then `Reverse and archive my later edits` archives them byte for byte and restores v1; a third upgrade discarded with the typed phrase removes the archive and the entry stays as `Original discarded`; an entry moved 100 days back says its retention period has passed and its original is still stored; with storage filled to its quota the upgrade is refused (`the upgrade could not be recorded`) and the v1 takeoff is untouched.
- Green at `8358ab77`: `browser/b14-upgrade-audit.json` (PASS, 2 viewports, 10 captures in `runs/`, 0 browser errors).
- Red (the audit in `persistTakeoff` switched off): `browser/b14-upgrade-audit-red-no-audit-desktop.json` and `...-tablet.json`, each FAIL at the first check that the takeoff entry is listed (`0 !== 1`), before any capture, so the red runs have no captures.
- Captures read: 01 both entries with the retention lines; 02 `Reversed`; 03 the refused reverse with the confirm button and the sentence; 04 `Original discarded`; 05 the passed retention, at both sizes; all 10 captures were opened and read.

## Limits

- The saved 3D view record's v1 to v2 migration (above) is still not audited, kept or reversible.
- Reversal and the history apply to the open project's records only (the panel reads the open project's audit), as the register said.
- The harness drops console errors that say the storage quota was exceeded for the whole journey (step 7 fills storage on purpose); "0 browser errors" means no other error.
- Backup packages: format v1 packages can only be inspected; there is no upgrade or restore path, so no backup upgrade exists to audit. Building one means changing the restore planner (`workspaceRestorePlan.ts`, claimed by another chat) and deciding what a restore of a package that never held price books or sheet organisation should do to the project's own (the planner writes "nothing" for an omitted price book record). Not built. OWNER-QUESTION below.
- Only the source takeoff has an in-place module upgrade today; other modules refuse a newer or unreadable record and keep their bytes (Q-12) but have no upgrade of their own. A restore of a backup that overwrites a v1 takeoff goes through the restore journal, not this audit.
- The retention period is informational. An automatic purge after the period is not built.
- The panel's layout is dense when two upgrades are listed (cosmetic).

## Proposed register wording

B-14: the boundary "per-module records are not audited" is closed for the one module record the app upgrades in place (source takeoff v1 to v2): archived original, audit entry before the rewrite, reversible, discardable with the typed phrase; "no retention period for the kept original" is closed as a 90 day period shown for each kept original, with discarding left to the person. Of the three stored-record upgrades the app performs, the project record and the source takeoff are now audited; the saved 3D view record's is not. Code commits `b820e8d6` (audit, retention, panel, takeoff), `883352f5` (the mount in the library), `8358ab77` (an archive per entry); proof `proof/growth/2026-10-27-b14-upgrade-audit/README.md`. Still open: the saved 3D view record's migration (v1 per-project key to v2 per-drawing key) is not audited; reversal applies to the open project's records only; backup packages (v1 packages are inspect-only, there is no upgrade path to audit); no automatic purge. Remains partial.

## OWNER-QUESTION

Should an older (v1) backup package be upgradable to the current format and restorable? Safe default applied: no (it stays inspect-only, as before).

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
