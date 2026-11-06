# B-14 Migration and retention (worker wk-b14, 2026-11-06)

Row: **B-14 Migration and retention** - "Older supported backups upgrade with a reversible audit record."
Branch `feature/proof-b14-z01-1106`, started from integration tip `77b3fc60c`. Synthetic fixtures only. Headless Chromium on a development server at desktop
1280x800 and tablet 834x1112, real clicks, typing and the real file chooser. Jev review is pending and no approval is claimed. No register row is edited
or ticked here, and no application source was changed (only the temporary deliberate breaks of the expected-red runs, each restored byte for byte).

## Step 1: the decision, written before anything was built

**Decision: NOT met.** Reasoning, from the acceptance sentence alone, checked against the code:

1. "Older supported backups". The app says which older backups it supports: `ProjectBackups.tsx` ("What this package includes") says v2 and v3 packages "can
   still be reviewed and restored" and that v1 packages "can be inspected and imported but not restored"; `isRestorableBackupFormat` in
   `src/studio/projectBackup.ts` is true for v4, v3 and v2 only. So the older supported backups are the v2 and v3 packages (v1 is inspect-only).
2. "upgrade". Nothing upgrades a backup. A package is stored byte for byte as imported (`storeProjectBackup`), and a restore writes the records the package
   carries verbatim (`planRestoreMutations`); the record families an older package did not carry are preserved, never inferred deleted. There is no
   conversion of an older package to the current one and no step that says "this package was older". (A backup can never hold a schema 1 project: the job
   schema was already 2 when backups were introduced, 2026-09-07, so the schema 1 to 2 upgrade the register audits is about the stored project record, not a backup.)
3. "reversible audit record". The upgrade history (`MigrationAuditPanel`, "Project record upgrades") lists only two things: the project record's schema 1 to 2
   upgrade and the source takeoff's v1 to v2 upgrade. A restore of an older package leaves two things behind: a recovery copy stored in the backup library
   ("Before restore - <project>") and a retained restore journal in IndexedDB (`xray-workspace-restore-v1`). Neither is shown in the upgrade history, the
   journal is not shown anywhere, and the only way back is the person finding the recovery copy and running a second restore of it. That is a recovery path, not
   an audit record with a reverse action.
4. The row also still has the third stored-record upgrade unaudited: the saved 3D view record (`xray:model-view-record:v1:<project>` is re-written under the
   per-drawing v2 key and the v1 bytes are removed when the Render page opens, `loadRecordedModelView` in `src/studio/modelViewSnapshot.ts`). No original is
   kept, nothing is recorded and nothing can be reversed.

What IS met (re-run below at the current tip, unchanged harness): the project record's schema 1 to 2 upgrade and the source takeoff's v1 to v2 upgrade each write
an audit entry before the write, keep the original, can be reversed (later edits archived on confirmation) and have a 90 day retention line; a failed audit
refuses the upgrading save.

**Why nothing was built.** The addendum says to stop after the analysis when the row needs an owner decision or a feature bigger than a small build, and never
to edit `src/studio/modelViewSnapshot.ts`. Both apply: the 3D view record's audit has to live in that file (the move and the removal of the v1 bytes are inside
`loadRecordedModelView`, and its only caller is `RenderStudio.tsx`; both are listed by the ticked rows R-07 and R-08), and "upgrade an older backup with a
reversible audit record" has no obvious meaning until the owner decides what a reversed restore should do (see "Owner questions"). The exact change and the
questions are written down below. This package measures the present behaviour in the real app, so the decision is made on facts and not on my reading of code.

## What I ran

All with the dev server started from this clone on port 8123 (a clean committed tree, `6e08fe0b99514140687e7d5e5c65f0caa412cd3f`, whose source code for this
row equals the integration tip's), one fresh browser context per size.

- `browser/b14-older-backups.mjs` (new): the journey below, 12 soft checks per size. Green: `browser/b14-older-backups.json` (PASS, 2 viewports, 24 checks,
  10 captures in `runs/`, 0 browser errors, `source.changes` empty). Expected red, each at both sizes: `browser/b14-older-backups-red-format-gate.json` and
  `browser/b14-older-backups-red-journal-retention.json` (the JSON's `source.changes` names the one file broken while it ran, and `restored` says it was put back
  byte for byte: blob hash equal to the commit's, `git diff` empty).
- `browser/b14-upgrade-audit.mjs`: the 2026-10-27 harness copied UNCHANGED (cmp identical) and run at the tip: green `browser/b14-upgrade-audit.json` (PASS, 2 viewports,
  10 captures). Red, one run per size, with the takeoff audit in `persistTakeoff` switched off by `if (false && ...)` in `src/studio/construction/altitudeTakeoff.ts`
  (restored; blob equal to HEAD): `browser/b14-upgrade-audit-red-no-audit-desktop.json` and `-tablet.json`, each FAIL at the first check that the takeoff entry is
  listed (`0 !== 1`), exactly as in 2026-10-27.

The journey in `b14-older-backups.mjs`, per size: name the project "Garden wall A" through the Project name dialog; Backups > Save project backup ("Package P1") >
Download (the app wrote a v4 package; the harness asserts that); make the older packages from it (v3: without `modelIssues` and `modelFederation`; v2: also without
`modelViews`; v1: also without `sheetMetadata`, `priceBooks` and `industryDrafts`; the shape `projectBackup.test.ts` holds the validator to); rename the project
"Garden wall B"; create a 3D model issue through the module's own functions (so there is a record the older packages know nothing about); then, in the real Backups
screen, Import backup with the v1 file and Review restore impact (Cancel import), Import backup with the v3 file, Review restore impact, Restore this snapshot and
reload, Open workspace; read the stored state; open Backups and Inspect the recovery copy, Review restore impact, Restore (the way back), Open workspace; read the stored
state again; finally, from the page, give the 3D view record its legacy v1 key and load it through `loadRecordedModelView`. Said exactly: the model issue and the
legacy view record are made by calling the modules' own functions from the page (no screen creates them without a drawing); everything else is the real screen.

What the checks found (all at both sizes, every one `ok` in the green run):

| Check | Found |
|---|---|
| `v1opens` | the v1 package imports and reviews ("Integrity review complete. Workspace unchanged."), listing what it holds |
| `v1blocked` | the "Restore this snapshot and reload" button is disabled, with no sentence beside it saying why |
| `v3opens`, `v3enabled` | the v3 package imports, reviews, and the restore button is enabled |
| `restoredJob` | after Restore and Open workspace the open project is "Garden wall A" again and its stored record equals the package's job |
| `preserved` | the 3D model issue made after the backup (the v3 package carries no issues) is still there, byte for byte |
| `recoveryCopy` | the backup library now holds "Before restore - Garden wall B" (revision 3), saved by the restore before it wrote anything |
| `journal` | IndexedDB `xray-workspace-restore-v1` holds one operation: phase `verified`, package format `xray.workspace-backup/v3`, 12 planned writes, naming that recovery copy |
| `noUpgradeEntry` | the Project library says "Project record upgrades: none yet. If an older project record is upgraded it is listed here, with a way to reverse it."; no entry, no `xray:migration-audit:v1:<id>` record |
| `reversal` | the only way back: Inspect the recovery copy, Review restore impact, Restore: the project is "Garden wall B" again |
| `secondRestore` | that second restore saved a second recovery copy ("Before restore - Garden wall A"), added a second journal operation (format v4, 14 writes) and still left no upgrade-history entry |
| `viewRecordUnaudited` | `loadRecordedModelView` copied the v1 record to the per-drawing key and removed the v1 key; the audit record has no entry and no copy of the original bytes exists under any key |

Expected red (the break, the checks it must fail, and exactly those failed at both sizes):

- `format-gate` (`isRestorableBackupFormat` no longer accepts v3, `src/studio/projectBackup.ts`): `v3enabled`, `restoredJob`, `preserved`, `recoveryCopy`, `journal`,
  `noUpgradeEntry`, `reversal`, `secondRestore` fail (nothing can be restored, so nothing is left behind); `v1opens`, `v1blocked`, `v3opens`, `viewRecordUnaudited` hold.
- `journal-retention` (`finishPendingRestore` also deletes the operation record, `src/studio/workspaceRestoreStorage.ts`): `journal`, `noUpgradeEntry` (it requires the
  retained operation, so it only means something after a real restore) and `secondRestore` fail; the restore itself, the recovery copy, the preserved record and the
  reversal all still hold.
- The claims "no upgrade-history entry" and "the 3D view original is removed unaudited" are statements about something that does not exist, so no break can make them red;
  they go red only if the missing feature is built. Said plainly, not hidden.

## What I read myself

Every capture below was opened and read. The ten of `b14-older-backups` were read in full from the green run two re-runs before the final one (the harness was re-run twice
afterwards only to make its evidence ASCII: the em dash in the recovery copy's name is now written as a hyphen); `runs/desktop-1280x800/05-recovery-copy-in-backups.png` and
`runs/tablet-834x1112/04-library-no-upgrade-entry.png` of the final run were opened again and are the same screens (only clock times differ).

`runs/<size>/01-v1-reviewed-restore-disabled.png` (both sizes): the Project backups dialog with an imported v1 package reviewed; "Restore this snapshot and reload" is greyed out
(disabled) above Cancel import and Add to backup library; nothing explains why. `02-v3-reviewed-before-restore.png` (both): the same screen for the v3 package with the restore
button enabled. `03-after-restore-start-screen.png` (both): the start screen, "Restore project - Restored project and original files verified. Open the workspace to continue.",
with Open workspace, Retry, Download requested backup, Download recovery copy. `04-library-no-upgrade-entry.png` (both): the Project library after the restore, project
"Garden wall A", with the line "Project record upgrades: none yet. If an older project record is upgraded it is listed here, with a way to reverse it." `05-recovery-copy-in-backups.png`
(both): Backups with "Before restore - Garden wall B, revision 3, 3.8 KB" listed above "Package P1". The five captures of `b14-upgrade-audit` at each size
(`01-two-upgrades-with-retention`, `02-takeoff-upgrade-reversed`, `03-reverse-needs-confirmation`, `04-original-discarded`, `05-retention-passed`) show the Project record upgrades panel as
described in the 2026-10-27 package: both entries with their original SHA-256 and "Kept until 4 Feb 2027: 90 days left.", the takeoff Reversed, the refusal sentence ("The record
was edited since it was upgraded. Reversing would discard those edits; confirm that to continue, and they will be archived.") with the "Reverse and archive my later edits"
button, "Original discarded", and "Its retention period has passed (it ended 27 Oct 2026). Nothing is deleted until you choose to delete it." Layout at 834x1112 is intact
(no clipped buttons, no sideways scroll).

Phone width (the user's multi-view rule). The multi-view device frame does not boot X-Ray (blank framed page and a bootstrap error; see the Z-01 package, `mva/`), so I looked at the same
screens in their own headless context at 390x844 (`browser/b14-phone-look.mjs`, look-only: it imports the v1 and v3 files into the review, reads the buttons, cancels the import, opens the
Project library; nothing is restored or added; `browser/b14-phone-look.json`, 0 browser errors). `runs/phone-390x844/01-v1-reviewed-phone.png`: the v1 review at phone width, the restore button
greyed out above Cancel import and Add to backup library, no sentence saying why, no sideways scroll; `01-v3-reviewed-phone.png`: the same with the button enabled;
`02-library-upgrades-line-phone.png`: "Project record upgrades: none yet. If an older project record is upgraded it is listed here, with a way to reverse it." One defect seen there and not
fixed (not this row's code): in the Project library at 390 wide the project row's name is squeezed into a one-letter-wide column ("N e w p r o j e c t" down the page, beside the buttons) and the
"Find a project" box is cut ("Name or pro"). Phone result for this row: the screens it measures work at 390 (button state, review, the none-yet line); the library list has that layout defect.

## What I relied on

- `projectBackup.test.ts` and `workspaceRestore.test.ts` for the older-format validator rules and the planner's "preserve what the package omits" rule (this package measures the
  result in the real app for v3; it did not re-run the unit suite).
- The 2026-10-27 B-14 package for the project-record and takeoff upgrades (re-run unchanged, above) and the Q-12 package for import refusals.
- Harness mechanics from `2026-10-27-lifecycle-lib/lib.mjs`.

## Limits

- Development server and headless Chromium only; one machine; no installed-app, native or hardware claim.
- The older packages are constructed from a package the app wrote (as above); no package written by an earlier build of the app was available, so a real v2 package from the
  field was not opened. The v2 file was constructed and stored (`b14-older-backups.json` records its size and SHA-256) but the journey drives v1 and v3 only.
- Reverse is measured as "a second restore of the recovery copy", the only way the app offers; the journey does not make edits between the two restores.
- Not measured: a project with plans, photos, price books or a design (the package here carries only the BOM and component inventory records), and the Render page's own opening
  of the 3D view record (the legacy upgrade is exercised by calling `loadRecordedModelView` from the page, which is the one function `RenderStudio.tsx` calls).
- No automatic purge exists: the 90 day period for a kept original and the 30 day period for a binned project say when removal is due; nothing is ever removed by itself.
  Recovery copies and journal operations have no stated period at all (the app has no delete for a backup, only Archive).

## Self-walk (empty, duplicate, huge, reload)

- Empty: the project holds almost nothing (BOM and component inventory records, no plans or photos); the restore of such a package is the case measured. An empty library says
  "none yet" (measured before and after).
- Duplicate: the recovery copy of the second restore is a new record next to the first (3 backups in the library after two restores: P1 and two "Before restore" copies); importing
  the same older package twice was not exercised.
- Huge: not exercised (no large original files); the 200 MB package limit and the quota refusal are other rows' proof (Q-12, B-13, B-14's own quota check in the unchanged harness).
- Reload: the restore itself is a reload (the start screen is the post-reload state) and the harness reads the stored state after it; the journal and library were read after the reload.

## Proposed register wording

B-14: stays **partial**. "Update 2026-11-06 (wk-b14, analysis and measurement, no source change): the acceptance's 'older supported backups' are the v2 and v3 packages (v1 is
inspect-only). In the real app at desktop 1280x800 and tablet 834x1112 an older v3 package imports, reviews and restores: the restore saves a recovery copy ('Before restore -
<project>') first, keeps what the package did not carry, and leaves a verified journal operation; but it adds nothing to the Project record upgrades history and its only way back is
a second restore of the recovery copy; a v1 package's restore button is disabled with no reason beside it; and the saved 3D view record's v1 to v2 upgrade still removes the v1 bytes
with no kept original and no audit entry. Proof: proof/growth/2026-11-06-b14-migration-retention/README.md. Still open: the audit and reverse for an older-package restore (needs the
owner's answer below), the 3D view record's audit (needs the change below, in a file that expires R-07 and R-08), and no stated retention for recovery copies and journal entries."

## Exact change the 3D view record needs (not made: `src/studio/modelViewSnapshot.ts` is off limits)

In `loadRecordedModelView` (the branch "A record saved under the earlier per-project key"), today:

```
if (legacy && writeStoredModelView(storage, legacy)) { try { storage.removeItem(LEGACY_RECORD_KEY + projectId); } catch { /* the copy is already safe */ } stored = legacy; }
```

The smallest honest version keeps the v1 bytes where they are and records the move first: remove the `removeItem` call, and before `writeStoredModelView` write an audit entry (a third
entry kind `view-record` in `src/studio/persistence/migrationAudit.ts`: original key = the v1 key, SHA-256 and size of the v1 text, the new per-drawing key and the SHA-256 of
what was written, time; refuse the move and keep reading the legacy copy if the entry cannot be stored, as the takeoff does). Reverse = remove the per-drawing record only while its
bytes are still the ones written (the loader then adopts the kept v1 bytes again); discard needs the typed phrase and removes the v1 key; the existing 90 day period applies. Tests
(new file): the entry is written before the per-drawing record, a refused audit leaves the v1 key and writes nothing, reverse and discard. Rows it expires: R-07 and R-08 (both list
`modelViewSnapshot.ts`); R-04 and B-12 also list it but are not ticked. `RenderStudio.tsx` need not change.

## Owner questions

1. Does restoring an older (v2 or v3) package count as the "upgrade" the acceptance means? If yes, the smallest build is an entry in the Project record upgrades history for each restore
   (time, package format, recovery copy name) with one "Reverse this restore" action that stages a restore of that recovery copy through the existing reviewed, journalled, reloading flow
   (it archives the state it replaces as a new recovery copy, as measured). Safe default applied: no, restores stay as they are.
2. Should a v1 package stay inspect-only (the 2026-10-27 question, still open)? If yes, one sentence beside the disabled button ("This is a v1 package: it can be inspected but not
   restored.") is a one-line change in `BackupRestoreReview.tsx` (listed by ticked rows, so it expires them until re-proved).
3. Should recovery copies and kept journal operations have a stated period, as kept originals (90 days) and binned projects (30 days) do, and should the person be able to delete a
   backup at all?

Pin: Code commit `6e08fe0b99514140687e7d5e5c65f0caa412cd3f`. Code: `src/studio/projectBackup.ts`; `src/studio/projectBackupStorage.ts`; `src/studio/ProjectBackups.tsx`; `src/studio/BackupRestoreReview.tsx`; `src/studio/workspaceRestorePlan.ts`; `src/studio/workspaceRestoreStorage.ts`; `src/studio/workspaceRestore.ts`; `src/studio/persistence/migrationAudit.ts`; `src/studio/persistence/MigrationAuditPanel.tsx`; `src/studio/persistence/retention.ts`; `src/studio/persistence.ts`; `src/studio/ProjectLibrary.tsx`; `src/studio/modelViewSnapshot.ts`. Re-proof: proof/growth/2026-11-06-b14-migration-retention/README.md.
