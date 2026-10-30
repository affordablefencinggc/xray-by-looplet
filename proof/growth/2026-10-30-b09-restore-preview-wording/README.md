# B-09 restore preview wording for absent records (Codex A finding 9) (w-lifecycle, 2026-10-30)

Row: **B-09 Portable complete backup**. Open review finding (Codex A finding 9, Low, `C:/repos/xray-coordination/review-2026-10-29/codex-t2.md`
section 9): "the restore preview says an absent current-project record will be preserved and does not show each row's project."

## What was wrong (measured in the browser, `runs-red/`)

The finding's own input, through the screen: profile A makes a design (Design, Architectural workspace, Load demonstration) and
downloads a project backup; profile B is a fresh browser profile whose open project has no saved design; it imports the file
(Backups, Import backup) and reviews the restore impact. With the screen as it was (`BackupRestoreReview.tsx` and
`backupRestorePreflight.ts` from `ca3ee455`, put back byte for byte), at both sizes:
- 23 rows in one list under no heading; "Architectural design" appears twice and nothing says which project each belongs to;
- the open project's records with nothing saved (Architectural design, Saved recipes, takeoff, connection review, price books,
  industry drafts, model review issues, project materials) each said "preserve" and "Existing value remains untouched.";
- the snapshot project's records that neither this browser nor the package holds said "unchanged" and "Saved value matches the
  package exactly." (the same fault, found in this run).

## What changed

- `src/studio/backupRestorePreflight.ts`: a kept address with nothing saved says "Nothing is saved here, and a restore writes nothing
  here."; an address with nothing saved and nothing in the package says "Nothing is saved here and the package has none; a restore
  writes nothing here." Actions, fingerprints and what a restore writes are unchanged.
- `src/studio/restoreImpactWords.ts` (new): the rows grouped under the project they belong to, in the order Snapshot project
  ("Snapshot project: <name> (what this backup restores)"), Open project ("Open project: <name> (open now; it stays in the library)"),
  "This browser's workspace", "Every project on this device"; when the snapshot is the open project itself, one group "This project:
  <name> (open now, and what this backup restores)". Names as the review's own "Current: / Snapshot:" line and the dialog title give
  them. The action reads "nothing saved" for those two cases, otherwise as before.
- `src/studio/BackupRestoreReview.tsx` renders the groups with their headings; `src/studio/backupRestoreReview.css` (semibold
  headings).
- Code commits: `d38bd746` (wording, groups), `eb7ec41f` (heading weight), `c6df78bc` (nothing saved on either side), `fa20f165`
  (names as the review's own line; the harness capture fix rode in the same commit).
- Tests: `src/studio/backupRestorePreflight.test.ts`, describe "B-09 restore preview words (Codex A finding 9)", 4 tests: the
  finding's input (open project without a design, snapshot with one), every absent kept row, the neither-side row, a saved row keeping
  its sentence; grouping and headings; the same-project and blank-name cases; the screen renders the groups and the words. Each was
  written first and red, green after, and red again with each part put back (message, words, screen). 23 of 23 in that file pass.

## Evidence

- Green, `browser/b09-restore-preview.json` at `fa20f165`, headless Chromium 151, fresh profiles, desktop 1280x800 and tablet
  834x1112, real clicks, the real download and file chooser; nothing restored. At both sizes: "Integrity review complete. Workspace
  unchanged."; three groups: "Snapshot project: New project (what this backup restores)" (11 rows), "Open project: New project (open
  now; it stays in the library)" (10 rows), "This browser's workspace" (2 rows); no row outside a group; the snapshot's Architectural
  design "add"; the open project's Architectural design "nothing saved" / "Nothing is saved here, and a restore writes nothing here.";
  8 open-project rows "nothing saved"; the open project's BOM and component inventory, which a fresh project writes at start, still
  "preserve" / "Existing value remains untouched."; no label twice in one group; 0 browser errors.
- Red, `browser/b09-restore-preview-red-desktop.json`, `-red-tablet.json` at `4c330c55` with the two files put back: fails at "every
  row is under a group heading" (23 rows ungrouped) at both sizes.
- Captures, all opened: `runs/desktop-1280x800/01-snapshot-project-group.png` (the Current/Snapshot line, then the "Snapshot project"
  heading with Architectural design add, BOM add, component inventory add, then nothing-saved rows), `02-open-project-group.png` (the
  end of the snapshot group, then the "Open project" heading with Architectural design nothing saved, BOM and component inventory
  preserve), the same two at `runs/tablet-834x1112/`, and `runs-red/<size>/01-snapshot-project-group.png` (the old list: absent records
  saying preserve / Existing value remains untouched, no headings).
- B-10 lists `backupRestorePreflight.ts` and `BackupRestoreReview.tsx`, so this change expires it; its harness was re-run unchanged on
  this branch: `proof/growth/2026-10-30-reprove-B-10-lifecycle/README.md` (PASS both sizes at `97bc8929`).

## Limits

The restore itself was not run here (the review only; B-09's restore journey is `proof/growth/2026-10-29-b09-complete-restore/`).
Headless Chromium on a development server. No production, native or customer-data claim. Jev review pending; not an approval.

## Proposed register wording

B-09: stays partial (clean-machine and installed/native acceptance remain). Replace the "Open review finding 2026-10-29 (Codex A
finding 9, Low)" sentence with: "Codex A finding 9 fixed 2026-10-30 (w-lifecycle): the restore preview groups its rows under the
project they belong to (Snapshot project, Open project, this browser's workspace) and an address with nothing saved says 'Nothing is
saved here, and a restore writes nothing here.' (or that the package has none either) with the action 'nothing saved', instead of
'Existing value remains untouched.' or 'Saved value matches the package exactly.'. Browser at desktop 1280x800 and tablet 834x1112 on
the finding's own input; red with the earlier screen. Code commits `d38bd746`, `eb7ec41f`, `c6df78bc`, `fa20f165`. Proof:
`proof/growth/2026-10-30-b09-restore-preview-wording/README.md`."
