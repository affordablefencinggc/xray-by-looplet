# R-12 backup inclusion: the saved model alignment travels in the project backup (w-services, 2026-10-30)

Remaining item 5 of R-12 ("the saved alignment is local to the device and not in the project backup"). Branch `feature/review3d-r12-backup`, from the
wave 30 tip `b2ad468e9` (clone `C:\repos\xray-engine-w-services`). Code commit `ee10d10b5`.

## What changed

- `src/studio/modelFederation.ts`: `storedFederationForBackup(projectId, storage)` returns the alignment exactly as stored, or null; unreadable
  or another project's bytes throw, so a backup is never taken that silently leaves an alignment out. `validateBackedUpFederation(raw, projectId)`
  applies the same checks a saved alignment passes (strict schema, 64 KB, same project).
- `src/studio/projectBackup.ts`: `records.modelFederation`, optional in v4 (a v4 package written before this stays valid), refused in v1 to v3,
  checked against the project when a package is validated; `emptyBackupRecords()` has it null.
- `src/studio/projectBackupStorage.ts`: the capture reads it.
- `src/studio/workspaceRestorePlan.ts`: restore plans the alignment's key. An explicit none clears it (the package says there was none); an
  omitted record (an older package) leaves the current alignment untouched.
- `src/studio/backupRestorePreflight.ts`: the restore impact review lists "Saved model alignment" at its exact project key (replace, remove,
  or unsupported for a package without the record) and warns when the package did not capture it.
- Hash and name only, as approved: the record holds hashes, names, versions, disciplines, units, origins and rotations. Never a model's bytes;
  the model is supplied again on restore (today the bundled Caroline, later a person's file). The package check asserts no geometry in it.
- Tests (all in already-registered suites, no new test file): `modelFederation.test.ts` (+2), `projectBackup.test.ts` (+1 and the three
  older-format fixtures), `workspaceRestore.test.ts` (+1), `backupRestorePreflight.test.ts` (+1 and its older-format fixtures).

## Unit evidence (`tests/`)

- Red before code (the helper does not exist; the planner and review do not carry the record): `red-before-code-*.log`.
- Four deliberate breaks, each turning the named suite red (the diff and the log for each): restore plan skips the alignment
  (`red-break-restore-skips-alignment`), validation skips the project check (`red-break-backup-skips-project-check`), the older-format gate
  removed (`red-break-older-format-gate-removed`), the review row removed (`red-break-preview-row-removed`).
- Green: 42 projectBackup, 24 workspaceRestore, 20 backupRestorePreflight, 11 modelFederation.

## Browser journey (`browser/r12-backup.mjs`)

Headless Playwright Chromium, a fresh context per profile, desktop 1280x800 and tablet 834x1112, my dev server 127.0.0.1:8131 started on this
branch, real clicks, typing, the real download and the real file chooser.

1. Profile A (sender): the demonstration design shown with Show my design; Federate model extents with Caroline as B; versions "Design rev A" and
   "Caroline issue 1", disciplines Architecture and Structure, origins (-6, 0, 4) and (30, 0.5, -8) m, Rotation Y 90 typed; Calculate alignment;
   Save alignment. Backups > Save project backup > Download.
2. The downloaded package: format v4; `records.modelFederation` is byte-for-byte the string A stored under its alignment key; its member keys
   are hashes, names, versions, disciplines, units, origin and rotation only, under 4 KB, no geometry; it holds Caroline's scene SHA-256.
3. Profile B (recipient, a fresh profile with no alignment): Backups > Import backup; the contents list and the restore impact review name the
   alignment; Restore and Open workspace. B's stored alignment equals A's byte for byte under the same project key.
4. In B: Show my design; Federate model extents. The saved alignment is listed with both models' versions, disciplines, origins, rotation and
   revisions; BOTH read "matches the model loaded now" (the design's scene digest survives the backup; Caroline is supplied again from the
   bundle and matches its saved hash). "Use saved alignment" fills B's Origin X 30 and Rotation Y 90; Calculate alignment; Check a point with
   Caroline's ground-slab corner lands at the hand-calculated (30, 0.246, -15.3152) m, 0.000 m from the drawn corner.

Runs: green `browser/r12-backup-green.json`, `r12-backup-green.log`, `runs/` (PASS at both sizes, 0 browser errors; run twice after the
harness fix below, both PASS). Expected red, each RED-AS-EXPECTED at both sizes:
- `capture-leaves-alignment-out` (the capture returns null; `red-break-browser-capture-leaves-alignment-out.diff`): "the package holds exactly the
  bytes the sender stored for the alignment" read null.
- `restore-skips-alignment` (`red-break-browser-restore-skips-alignment.diff`): "the recipient's stored alignment is byte-for-byte the sender's" read null.

Harness note: the first full green attempt failed on a race in the harness (the identity wait passed on the previously loaded model B before the
choice took effect); the wait now requires Caroline's own SHA-256. `proof/growth/2026-10-29-review3d-R-12/browser/r12-federation.mjs` has the same
wait (it passed in five runs); if it ever flakes, that is the cause and the same one-line fix applies.

Captures read (both sizes): `runs/*/02-recipient-review-names-the-alignment.png` (the imported package's contents list ending "modelFederation"
and the restore review; the review's alignment row is below the fold of this capture and is asserted from the review's text, in the evidence
JSON), `03-recipient-saved-alignment.png` (the saved alignment with both models' versions, disciplines, origins, rotation, revisions, both
"matches the model loaded now", "This saved alignment still describes both loaded models."), `04-recipient-known-point.png` (the ring on
Caroline, "nearest drawn vertex of B is 0.000 m"). The red desktop capture `runs-restore-skips-alignment/.../02-...png` is the same review
screen: the failure there is after the restore.

## Collision, and the one line that is not mine to edit

`src/studio/ProjectBackups.tsx` is claimed by w-assistant (on-screen redaction). Its contents list is built from `labels: Record<keyof
BackupRecords, string>`, so a new record key needs a label or `npx tsc --noEmit` fails there (the single error, in the gates). Until it has one
the list shows the raw key "modelFederation" (visible in capture 02). The line to add to that object for the chief to apply at merge:

    modelFederation: "Saved model alignment (models' hashes, names, versions, disciplines, origins and rotations)"

I did not edit the file. With it, tsc is clean; nothing else changes.

## Limits

- Only the saved alignment record: not the loaded second model (a person's own file needs the next delivery), not the point check's marker.
- A restored alignment that names a model that is not available reads "is not the model loaded in its place now"; it does not fetch it.
- The package is as private as any other backup; the alignment names (titles, versions) are in it in plain text.
- Jev review is pending; no production, native or hardware claim.
