# B-10 re-run, 2026-10-29 (w-lifecycle): the ticked row this branch expired

Row: **B-10 Backup integrity preview** (verified, ticked).

Why: `node scripts/proof-expiry.mjs --register` marked B-10 expired on `feature/lifecycle-release`, because the row lists `src/studio/ProjectBackups.tsx`. This branch changed that file:
- `496dd3f4`: the backup contents list names industry drafts, and its labels are typed by record.
- `2cd5f5a2`: a file that is not a backup is refused in plain words on import.

The rule is that a branch which expires a ticked row carries its re-run, so this is it.

Result: **PASS** at desktop 1280x800 and tablet 834x1112, 0 browser errors.

## What was run

- Code commit `2cd5f5a2` (clean source tree, `srcChanges` empty in the JSON). Clone `C:\repos\xray-engine-w-lifecycle`, branch `feature/lifecycle-release`. Own dev server on 127.0.0.1:8126, started through `scripts/with-app-env.mjs`, the same way the earlier re-proofs ran.
- Harness: `browser/b10-corrupt-original.mjs`, a copy of w-reprove's `proof/growth/2026-10-29-reprove-B-10/browser/b10-corrupt-original.mjs`. Two changes, neither affecting what is checked:
  - the JSON is written as ASCII (characters outside it become `\u` escapes);
  - each throwaway Chrome profile is deleted after its run (the earlier copy left them in %TEMP%).
- Installed Chrome, headless, fresh profile per run, real pointer and keyboard input.
- Command: `node proof/growth/2026-10-29-reprove-B-10-lifecycle/browser/b10-corrupt-original.mjs http://127.0.0.1:8126/`, exit 0. Evidence: `browser/b10-corrupt-original.json`.
- A first attempt against a dev server started directly with Vite (sign-in on) failed only its zero-browser-errors check: `/api/auth/get-session` answered 404. That run's files were discarded and the server restarted through `with-app-env.mjs`. All functional checks had passed in it too.

## Results and hand checks (both sizes)

- The backup was saved (revision 2, 1 plan). The stored original is 274 bytes, first byte 60 (`<`, of `<svg`).
- A clean review says "Integrity review complete. Workspace unchanged.".
- The stored original's first byte was then set to 0, a fixture-only corruption. Restore is refused: "... Original plan "Synthetic-B10-Source.svg" has a reused identity, different metadata or corrupt bytes. Existing originals must not be overwritten. ...".
- There was no reload, and the active project record is byte-identical. The damaged bytes are kept (first byte 0, 274 bytes).

## Captures

All 4 were opened and read:
- 01-review-clean at both sizes: the review with "Integrity review complete. Workspace unchanged." and the per-record list;
- 02-restore-refused at both sizes: the refusal sentence under Review restore impact.

## Proposed register text (append to the B-10 row; the chief re-pins)

Re-run 2026-10-29 on `feature/lifecycle-release` (w-lifecycle) after `ProjectBackups.tsx` changed: PASS in headless Chrome at desktop 1280x800 and tablet 834x1112 with real pointer and keyboard events, zero browser errors, all four captures opened. Code commit `2cd5f5a2`. Code: `src/studio/backupRestorePreflight.ts`; `src/studio/workspaceRestoreStorage.ts`; `src/studio/BackupRestoreReview.tsx`; `src/studio/ProjectBackups.tsx`. Re-proof: `proof/growth/2026-10-29-reprove-B-10-lifecycle/README.md`.

## Limits

This is the corrupt-original-after-review journey only; missing or corrupt package assets rest on unit tests. Headless Chrome. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
