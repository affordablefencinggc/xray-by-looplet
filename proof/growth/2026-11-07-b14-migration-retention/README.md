# B-14 Migration and retention: analysis, unchanged re-runs on the wave tip, and a typed-content journey (wk-b12, 2026-11-07)

Worker `wk-b12`, own clone `C:\repos\xray-engine-w-reprove`, branch `feature/proof-b14-b08-1107` cut from the integration wave tip `b281600165736e2e8656dc4bad900f0afbc1391e` (`merge/wave-1107c`, wave 97). Own `vite dev` on 127.0.0.1:8128 and headless Chromium only (a fresh profile per size, desktop 1280x800 and tablet 834x1112, real pointer events, real typing and the real file chooser). Synthetic content only. No production, native or hardware claim. Jev review is pending; nothing here is an approval. Nothing was installed. No register row, manifest or `package.json` was edited and nothing of this row's Code list changed (the expected-red breaks are temporary and restored byte for byte, hashes in each red JSON). The branch DOES carry two source fixes made on the chief's GO for other rows (B-08's assistant tab, the Project library's 390 px CSS); they are described in `proof/growth/2026-11-07-b08-recycle-bin/README.md` and `proof/growth/2026-11-07-library-layout/README.md`. This package and the B-08 one share one branch and one dev server run.

Row: **B-14 Migration and retention** - "Older supported backups upgrade with a reversible audit record." (`PROFESSIONAL-A-Z-CHECKLIST.md:120`). State today: partial, not ticked.

## In one paragraph: which words are demonstrated, which are not, why, and the decision

"Older supported backups" are the v2 and v3 packages (`ProjectBackups.tsx` says they can still be reviewed and restored; `isRestorableBackupFormat` in `projectBackup.ts` is true for v4, v3, v2; v1 is inspect-only). DEMONSTRATED here, with typed content: an older v3 and an older v2 package made from one backup the app wrote are imported, reviewed and restored through the real Backups screen; each restore writes the package's design record byte for byte (project name, design name, address, revision and the typed 4500 mm wall), first saves a recovery copy that holds exactly the state it replaces (including an edit typed between two restores), and leaves a verified restore journal operation; the way back (restoring the recovery copy) brings the earlier typed state back byte for byte, 11 of 11 checks per size at both sizes. "Reversible audit record" is DEMONSTRATED for the two stored-record upgrades the app performs in place (the project record's schema 1 to 2 and the source takeoff's v1 to v2): the unchanged 2026-10-27 harness passes again on the wave tip (audit entry before the write, original kept, reverse, discard on the typed phrase, a 90 day period shown). NOT demonstrated, and why: (1) "upgrade" of a BACKUP: nothing upgrades a backup (a restore writes the records the package carries verbatim, a backup can never hold a schema 1 project, and no step says "this package was older"), so "upgrade ... audit record" has no object for backups until the owner says what counts; (2) the restores I ran left a recovery copy and a journal operation but NOTHING in "Project record upgrades" and no Reverse action: recorded as gap g1 at both sizes, never as a pass; (3) a v1 package's restore button is disabled with no sentence saying why (unchanged harness check `v1blocked`); (4) the saved 3D view record's own v1 to v2 upgrade still removes the v1 bytes with no kept original and no audit entry (`viewRecordUnaudited`, unchanged harness, still true at the tip); (5) recovery copies and journal operations have no stated period; (6) NEW, from the typed journey: after a restore the design's Undo is disabled (the design's undo history is not carried over), so the recovery copy is the only history. DECISION: proof only was the cheap part, and it is done; what is left is a BUILD behind an owner answer, not a small fix. The smallest build is a new module that writes a "restore" entry into the upgrade history with a "Reverse this restore" action that stages the recovery copy through the existing reviewed flow; its only hook that touches a ticked row is `workspaceRestoreStorage.ts` (B-10). Exact rows each candidate change would expire are in the table near the end; today `node scripts/proof-expiry.mjs --register` on my committed tip says 0 expired (output pasted below).

## Why this row was stale

B-14's pin (`5f54e459`, and its later updates up to wk-b14's `6e08fe0b9`) sits before `dc9b014c4` (ProjectLibrary.tsx: a refused copy or open says one plain sentence) and `256dcb98c` (projectRegistry.ts: Duplicate restarts every kept workspace's history), both from B-03; `15a729c44` (B-12: modelViewSnapshot.ts refuses a recording over a record another window stored) is the third file of the row's last Code list that changed. `git diff 6e08fe0b9 b28160016 -- <the row's last Code list>` names ProjectLibrary.tsx and modelViewSnapshot.ts; projectRegistry.ts is the B-08 row's file.

## Step 1: the unchanged harnesses, re-run on the wave tip (b28160016)

Each harness is a copy of the latest package's file, `cmp` identical, run once at both sizes against my own server:

| Harness (copied from) | SHA-256 | Result | Checks per size vs the last run | Captures |
|---|---|---|---|---|
| `browser/b14-older-backups.mjs` (`2026-11-06-b14-migration-retention`) | `e28f2293...a659f49` | PASS, 0 browser errors, `source.changes` empty | 12 and 12, previous 12 and 12, same ids, all ok | 10 |
| `browser/b14-upgrade-audit.mjs` (`2026-11-06-b14-migration-retention`, itself unchanged from 2026-10-27) | `f5a79fc1...d2f772` | PASS, 0 browser errors | the same two upgrade journeys as before | 10 |

Compared with the last recorded evidence (normalising ids, times, host, port, paths, commits): the older-backups check list is identical (24 of 24, every id and result the same); the differences are data that changes every run (the SHA-256 and review timestamp of the packages the app writes, and the order in which the two journal operations are listed); the upgrade-audit differences are only the original records' SHA-256 values. No regression. Captures opened: `runs/desktop-1280x800/01-v1-reviewed-restore-disabled.png` (the v1 package reviewed: "Restore this snapshot and reload" greyed out, no sentence beside it) and `03-reverse-needs-confirmation.png` (the upgrade history: Reversed and Upgraded entries with original SHA-256 and "Kept until 5 Feb 2027: 90 days left.", the refusal "The record was edited since it was upgraded. Reversing would discard those edits; confirm that to continue, and they will be archived."). The other eight captures per run were not opened; their checks read page text and stored bytes, which the JSON records.

## Step 2: the typed-content journey (what the 2026-11-06 package did not measure)

`browser/b14-typed-restore.mjs`, green `browser/b14-typed-restore.json` (PASS, 2 sizes, 22 checks, 10 captures, 0 browser errors). The 2026-11-06 journey restored an older package into a project holding only a BOM and a component inventory, with no edit between the restore and the way back, and drove v1 and v3 only. Here the project holds a typed design and moves on between every step. Typed (expected values are computed from these, never read from the app): S1 = project "Garden wall A", design "Plan A", address "12 Test Street", revision "B", the wall drawn with the pointer and its length typed as 4500 mm; the backup P1 is taken; S2 = project "Garden wall B", design "Plan B", address "99 Other Road", wall 6000 mm; the v3 package made from P1 is restored; S3 = design renamed "Plan C", project "Garden wall C"; the recovery copy is restored (the way back); then the v2 package made from P1 is restored.

| Check | What it establishes (both sizes) |
|---|---|
| typedOk | what was typed is what is stored: name, address, revision, and the two end points of the wall 4500 mm apart |
| packageHoldsTyped | the v4 package holds exactly that design record, and the v3 and v2 packages made from it hold the same record |
| editedAfterBackup | the later typed edits are stored and differ from the package |
| v3RestoreWritesPackageDesign | after the v3 restore the stored design record is the package's byte for byte, the project name is the package's, the Design screen shows Plan A |
| recoveryOneHoldsEdits | the recovery copy saved first holds the design exactly as it was just before the restore (S2) |
| editAfterRestore | a further typed edit (Plan C, project C) is stored |
| reversalRestoresS2 | restoring the recovery copy puts S2 back: the design record is byte for byte the one from before the first restore |
| recoveryTwoHoldsEditAfterRestore | the way back saved a recovery copy holding the edit made between the two restores, exactly |
| v2RestoreWritesPackageDesign | restoring the v2 package (never driven before) writes the package's design record byte for byte and its project name |
| recoveryThreeHoldsWhatWasThere | the v2 restore saved a recovery copy holding what was there just before it |
| journalKeepsThreeOperations | the journal retains three verified operations, formats v3, v4, v2, each naming its recovery copy |

Gap g1 (recorded as a gap, never a pass): after the three restores "Project record upgrades" still says "none yet. If an older project record is upgraded it is listed here, with a way to reverse it." and no `xray:migration-audit:v1:` record exists; the only way back is the person finding the recovery copy in Backups and restoring it. Observed, at both sizes: after a restore the design's Undo button is disabled ("Undo: last design change" greyed out in `03-after-v3-restore-design.png`), so no design history survives a restore.

Captures per size (all ten opened and read): `01-s1-typed-design.png` (Garden wall A, Design: Plan A, 1 walls, Inspector: Plan A, 12 Test Street, revision B), `02-v3-review-before-restore.png` (the review names Current Garden wall B revision 3, Snapshot Garden wall A revision 2; Architectural design "replace: Different saved target data exists; a recovery before-image and explicit replacement review would be required."), `03-after-v3-restore-design.png`, `04-backups-after-way-back.png` (Package P1 and the two "Before restore" copies), `05-library-upgrade-history-empty.png` (Project record upgrades: none yet).

## Expected-red runs (one deliberate one-line break per layer, the unchanged typed harness, both sizes)

Predictions are in `browser/b14-typed-restore.mjs` (committed in d972c6135 BEFORE any red run). Each break is applied in place, the harness is run at both sizes, and the file is restored byte for byte (blob hash and `git diff` recorded in each JSON; `source.changes` names the one file broken while it ran).

| Break | File | One-line change | Predicted failing checks | Observed (both sizes) | Restored |
|---|---|---|---|---|---|
| recovery-copy-without-design | `src/studio/workspaceRestoreStorage.ts` | the recovery copy is captured with `architecture: null` | recoveryOneHoldsEdits, reversalRestoresS2, recoveryTwoHoldsEditAfterRestore, recoveryThreeHoldsWhatWasThere | exactly those four, as predicted | yes |
| restore-skips-design | `src/studio/workspaceRestorePlan.ts` | the planner writes `null` for the design record | FIRST prediction: v3RestoreWritesPackageDesign, reversalRestoresS2, v2RestoreWritesPackageDesign | those three PLUS editAfterRestore and recoveryThreeHoldsWhatWasThere: the first prediction was MISSED (see below); corrected prediction (editAfterRestore, recoveryThreeHoldsWhatWasThere, reversalRestoresS2, v2RestoreWritesPackageDesign, v3RestoreWritesPackageDesign) matched in the second run | yes |
| journal-retention | `src/studio/workspaceRestoreStorage.ts` | finishing a restore also deletes its journal record | journalKeepsThreeOperations | exactly that one, as predicted | yes |

The missed prediction, said plainly: I read `null` as "not carried, leave what is there". The planner treats a null record as "remove it", so each restore also DELETED the design; that is why the edit typed after the restore (it needs the restored values underneath) and the recovery copy of the v2 restore (it needs a non-null design to compare with) failed as well. The first run is kept unedited as `browser/b14-typed-restore-red-restore-skips-design-FIRST-ATTEMPT-prediction-missed.json` (its result says UNEXPECTED); the corrected prediction was written in the harness after seeing it and the break was run again.

## Source edits and expiry (NOTHING edited)

`node scripts/proof-expiry.mjs --register` on my committed tip (source equals the wave tip's plus the B-08 and layout fixes of this branch, none in B-14's Code list): `25 verified rows: 25 current, 0 expired, 0 unpinned. 33 partial rows with a pinned proof: 2 fresh, 31 stale` and `75 ticked rows outside the pricing-rows package: 75 current, 0 expired ...` (full output `../2026-11-07-b08-recycle-bin/tests/expiry-after-fix.txt`, taken at `9f28a304d`, which adds only the B-08 assistant-tab module, three hook-ins in `projectRecycleBin.ts` and a CSS media query: no file of this row's Code list). B-14 is among the 31 stale partial rows, as before.

Rows each candidate change would expire (register method: ticked rows whose last `Code:` list names the file; none of the candidates is edited):

| Candidate change | Files | Ticked rows that would expire | Not ticked (go stale) |
|---|---|---|---|
| One sentence beside the disabled v1 restore button | `src/studio/BackupRestoreReview.tsx` | B-10 | B-14 |
| A "restore" entry in the upgrade history with Reverse (new module, hooks below) | new module; `src/studio/persistence/MigrationAuditPanel.tsx`, `src/studio/persistence/migrationAudit.ts` (rows listing them: none ticked); the hook where a restore finishes, `src/studio/workspaceRestoreStorage.ts` | B-10 (the hook only) | B-14, Z-10 |
| The 3D view record's audit | `src/studio/modelViewSnapshot.ts` (the exact change is in `2026-11-06-b14-migration-retention/README.md`) | R-07, R-08 | B-12, B-14, R-04 |
| A stated period for recovery copies and journal operations | `src/studio/persistence/retention.ts` (+ a hook in `workspaceRestoreStorage.ts`) | none for retention.ts; B-10 for the hook | B-14 |
| (DONE on the chief's GO, not a B-14 change) the phone layout of the Project library | `src/studio/projectLibrary.css` | none (no row lists it) | none |

## Look-only phone and small-tablet pass (not evidence)

The multi-view device frame cannot host this app headless (a blank framed page and a bootstrap error; see the Z-01 package), so these are plain headless viewports at 390x844 and 820x1180 (`browser/phone-look.mjs`, `browser/phone-look.json`, 0 browser errors, no horizontal overflow, nothing restored or written beyond the backup it makes). Opened: `runs-look/phone-390x844/01-v3-reviewed.png` (the v3 review at phone width: "Restore this snapshot and reload" enabled above Cancel import and Add to backup library), `02-library-upgrade-line.png` (the library: the upgrade-history line reads fully; the "Find a project" box is cut to "Name or pro" and Refresh drops below, as wk-b14 saw), and the same two at `small-tablet-820x1180/` (both fine). Phone result for this row: the screens it measures work at 390; the library rows and search box were cramped at 390; that CSS-only defect is now FIXED test first (`proof/growth/2026-11-07-library-layout/README.md`, ROAD 75). The captures named above are from BEFORE the fix.

## What I opened, what I relied on, what I could not verify

- Opened and read: all ten captures of the typed journey (both sizes), four captures of the unchanged re-runs (named above), the four look-only captures.
- Relied on without opening: the other captures of the unchanged re-runs (their JSON records the checks), `projectBackup.test.ts` and `workspaceRestore.test.ts` for the older-format validator rules (not re-run), the 2026-11-06 package's measurement of the v1 button and the 3D view record (re-measured here by its unchanged harness).
- Could not verify: a package written by an EARLIER BUILD of the app (the v3 and v2 files are constructed from a v4 package the app wrote, the way `projectBackup.test.ts` holds the validator to; no field-written v2 exists); restores of projects with plans, photos or price books (the typed project holds a design only); a failing restore (quota, tab closed mid-restore); production, native or installed-app behaviour.

## Owner questions (they go to the ROAD file; none is decided here)

1. Does restoring an older (v2 or v3) package count as the "upgrade" the acceptance means? If yes, the smallest build is an entry in the upgrade history per restore with "Reverse this restore" (staging the recovery copy through the reviewed flow). Safe default applied: no.
2. After a restore the design's Undo is disabled and the recovery copy is the only way back; is that the intended history for a restore?
3. (Chief: owner decision, NO-GO for now) Should a v1 package stay inspect-only, and may one sentence beside its disabled button say so (BackupRestoreReview.tsx expires B-10)?
4. Should recovery copies and journal operations have a stated period (kept originals 90 days, binned projects 30), and may a person delete a backup at all?
5. May the 3D view record's audit be built (modelViewSnapshot.ts, in one batch with the other changes that expire R-07 and R-08)?

Pin: Code commit `b281600165736e2e8656dc4bad900f0afbc1391e`. Code: `src/studio/projectBackup.ts`; `src/studio/projectBackupStorage.ts`; `src/studio/ProjectBackups.tsx`; `src/studio/BackupRestoreReview.tsx`; `src/studio/workspaceRestorePlan.ts`; `src/studio/workspaceRestoreStorage.ts`; `src/studio/workspaceRestore.ts`; `src/studio/persistence/migrationAudit.ts`; `src/studio/persistence/MigrationAuditPanel.tsx`; `src/studio/persistence/retention.ts`; `src/studio/persistence.ts`; `src/studio/ProjectLibrary.tsx`; `src/studio/modelViewSnapshot.ts`. Re-proof: proof/growth/2026-11-07-b14-migration-retention/README.md.
