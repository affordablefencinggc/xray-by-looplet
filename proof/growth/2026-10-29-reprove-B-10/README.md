# B-10 re-proof, 2026-10-29 (w-reprove)

Row: **B-10 Backup integrity preview**

Why: Expired at b8bb1d4e (listed by the chief).

Result: **PASS.**

## What was run

- Code commit `b8bb1d4e` (the chief's merge/wave-1029c tip, integration b38cd18c plus wave 3). Clone
  `C:\repos\xray-engine-w-reprove`, branch `feature/reprove-unpinned` at 0fab19ec, a merge of b8bb1d4e whose src,
  scripts and planning trees are identical to b8bb1d4e (`git diff --quiet b8bb1d4e HEAD -- src scripts planning`).
  No product code changed. Own vite dev server on 127.0.0.1:8137; installed Chrome, headless, fresh profile per run;
  desktop 1280x800 and tablet 834x1112; real pointer and keyboard input.
- Harness: `browser/b10-corrupt-original.mjs`, a copy of the 2026-10-28 re-proof harness.
- Command: `node proof/growth/2026-10-29-reprove-B-10/browser/b10-corrupt-original.mjs http://127.0.0.1:8137/`
  exit 0; evidence `browser/b10-corrupt-original.json` (zero browser errors).

## Results and hand checks

Both sizes: backup saved (revision 2, 1 plan; stored original 274 bytes starting "<svg"); a clean review ("Integrity review complete. Workspace unchanged."); the stored original's first byte set to 0 (fixture-only); Restore refused ("...corrupt bytes. Existing originals must not be overwritten..."); no reload, the active record byte-identical, the damaged bytes kept.

## Captures

4 captures; opened desktop 02-restore-refused and tablet 01-review-clean.

## Proposed register text (append to the B-10 row)

Code commit `b8bb1d4e`. Code: `src/studio/backupRestorePreflight.ts`; `src/studio/workspaceRestoreStorage.ts`; `src/studio/BackupRestoreReview.tsx`; `src/studio/ProjectBackups.tsx`. Re-proof: `proof/growth/2026-10-29-reprove-B-10/README.md`.

## Limits

Corrupt original after review in the browser; missing or corrupt package assets rest on unit tests. Headless Chrome. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
