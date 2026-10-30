# B-10 re-proof after the B-09 restore preview wording (w-lifecycle, 2026-10-30)

Row: **B-10 Backup integrity preview** (ticked).

Why: this branch changes two files the row lists, `src/studio/backupRestorePreflight.ts` (a kept or unchanged address with nothing
saved has its own sentence) and `src/studio/BackupRestoreReview.tsx` (rows grouped under their project), for Codex A finding 9
(`proof/growth/2026-10-30-b09-restore-preview-wording/README.md`; code commits `d38bd746`, `eb7ec41f`, `c6df78bc`). Actions,
fingerprints, blocking issues and what a restore writes are unchanged.

Result: **PASS** at desktop 1280x800 and tablet 834x1112, first attempt, 0 browser errors.

## What was run

- Commit `97bc8929` (branch feature/lifecycle-save-status, clone `C:\repos\xray-engine-w-lifecycle`), a clean tree for the files the
  evidence watches (`srcChanges` empty). Own vite dev server on 127.0.0.1:8126 through `scripts/with-app-env.mjs`, restarted after the
  code commits. Headless Chromium, fresh profile per run, real pointer and keyboard input. Nothing installed.
- Harness `browser/b10-corrupt-original.mjs`, copied unchanged from `proof/growth/2026-10-29-wave10-reprove-B-10/browser` (SHA-256
  identical, CB3B1F13...F957).
- Command: `node proof/growth/2026-10-30-reprove-B-10-lifecycle/browser/b10-corrupt-original.mjs http://127.0.0.1:8126/`; exit 0;
  log `browser/b10-corrupt-original.log`; evidence `browser/b10-corrupt-original.json`.
- An earlier run at `34e4bed8` (before `c6df78bc`) also passed; it was discarded so the pin is on the last change to the row's files.
- Unit tests on the same files: `node --experimental-strip-types --test` on backupRestorePreflight, workspaceRestoreStorage,
  projectBackup and workspaceRestore tests: 88 of 88 pass.

## Results (both sizes, hand-checked against the previous evidence)

- Backup saved ("Library proof", revision 2, 1 plan, 3.3 KB); the stored original 274 bytes, first byte 60 (`<svg`).
- Clean review: "Integrity review complete. Workspace unchanged."
- After the fixture-only damage (first byte set to 0) restore is refused: "The backup, editing project or target storage changed
  since the previous review. The earlier review is stale. Original plan "Synthetic-B10-Source.svg" has a reused identity, different
  metadata or corrupt bytes. Existing originals must not be overwritten. Current original plan "Synthetic-B10-Source.svg" does not match
  the open project's metadata; a complete before-restore backup cannot yet be made." (the screen's curly quotes written straight
  here) - the same text as `proof/growth/2026-10-29-wave10-reprove-B-10`.
- No reload; the active project record unchanged; the damaged bytes kept (first byte 0, 274 bytes).

## Captures (all 4 opened)

- desktop and tablet `01-review-clean.png`: the clean review. At desktop the list now starts with the group heading "This project:
  Library proof (open now, and what this backup restores)" (the snapshot is the open project), then Architectural design, BOM and
  review, Component inventory "unchanged" / "Saved value matches the package exactly.". At tablet the capture shows the Referenced files
  section and the result line above the list.
- desktop and tablet `02-restore-refused.png`: the refusal sentence under Review restore impact; the backup still listed.

## Proposed register text (append to the row)

Re-run 2026-10-30 after the restore preview wording (w-lifecycle): the row's own harness unchanged, PASS at desktop 1280x800 and
tablet 834x1112, refusal text the same. Code commit `97bc8929`. Code: `src/studio/backupRestorePreflight.ts`;
`src/studio/workspaceRestoreStorage.ts`; `src/studio/BackupRestoreReview.tsx`; `src/studio/ProjectBackups.tsx`. Re-proof:
`proof/growth/2026-10-30-reprove-B-10-lifecycle/README.md`.

## Limits

As in the row: the corrupt-original-after-review journey only; missing or corrupt package assets rest on unit tests. Headless Chrome on a
development server. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
