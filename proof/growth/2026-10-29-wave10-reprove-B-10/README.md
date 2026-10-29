# B-10 re-proof on wave 10 (2026-10-29, w-plan)

Row: **B-10 Backup integrity preview**

Why: the wave 10 tree changes a file this row lists since its last pin `b8bb1d4e`: src/studio/ProjectBackups.tsx, changed by both I-10 (`eddda7b0`: the referenced-files list in the Backups dialog, and a check of every referenced original before a backup is saved) and w-lifecycle (`496dd3f4` contents labels, `2cd5f5a2` a non-backup file refused on import); the two were joined in `e5f18a90`, keeping both.

Result: **PASS** at desktop 1280x800 and tablet 834x1112, 0 browser errors.

## What was run

- Code commit `ea5de14b` (the chief's merge/wave-1029l tip). Clone `C:\repos\xray-engine-w-plan`, branch `feature/reprove-wave10`, a `--no-ff` merge of integration 0c23bdb0 and ea5de14b whose tree is identical to ea5de14b outside the wave 10 proof packages. Nothing installed (no dependency list changed). No product code changed; the evidence records `srcChanges` empty. Own vite dev server on 127.0.0.1:8139, started through `scripts/with-app-env.mjs` (sign-in off, as in `.grok/app-env.json`) and warmed with two page loads; installed Chrome, headless, fresh profile per run; real pointer and keyboard input.
- Harness: `browser/b10-corrupt-original.mjs`, copied unchanged from proof/growth/2026-10-29-reprove-B-10-lifecycle/browser (the latest B-10 harness).
- Command: `node proof/growth/2026-10-29-wave10-reprove-B-10/browser/b10-corrupt-original.mjs http://127.0.0.1:8139/`; exit 0, first attempt; log `browser/b10-corrupt-original.log`; evidence `browser/b10-corrupt-original.json`.
- Unit tests: `unit-tests.log`, `node --experimental-strip-types --test` on backupRestorePreflight, workspaceRestoreStorage, projectBackup and referencedFiles tests: 68 of 68 pass.
- The harness's own profile clean-up ran; the process TEMP pointed at a scratch folder outside the repository, deleted afterwards.

## Results and hand checks (both sizes)

- The backup was saved (Library proof, revision 2, 1 plan). Saving it now passes through the I-10 referenced-file check, and did. The stored original is 274 bytes, first byte 60 (`<`, hex `3c737667` = `<svg`).
- A clean review says "Integrity review complete. Workspace unchanged.".
- After the fixture-only damage (first byte set to 0), restore is refused: "The backup, editing project or target storage changed since the previous review. The earlier review is stale. Original plan "Synthetic-B10-Source.svg" has a reused identity, different metadata or corrupt bytes. Existing originals must not be overwritten. ...".
- No reload; the active project record is byte-identical; the damaged bytes are kept (first byte 0, 274 bytes).

Against the previous evidence (`proof/growth/2026-10-29-reprove-B-10-lifecycle`): no difference once times, ids and hashes of captures are set aside; the refusal text is identical.

## Captures

All 4 opened:
- desktop and tablet 01-review-clean: "Integrity review complete. Workspace unchanged." with the per-record list. At tablet size the top of the dialog also shows the new Referenced files section: "The 1 referenced file is stored on this device and matches its recorded identity.", Synthetic-B10-Source.svg, Stored and verified, used by the open drawing.
- desktop and tablet 02-restore-refused: the refusal sentence under Review restore impact; the backup still listed (Library proof, revision 2, 3.3 KB).

## Proposed register text (append to the row)

Code commit `ea5de14b`. Code: `src/studio/backupRestorePreflight.ts`; `src/studio/workspaceRestoreStorage.ts`; `src/studio/BackupRestoreReview.tsx`; `src/studio/ProjectBackups.tsx`. Re-proof: `proof/growth/2026-10-29-wave10-reprove-B-10/README.md`.

## Limits

As in the row: the corrupt-original-after-review journey only; missing or corrupt package assets rest on unit tests. Headless Chrome on a development server. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
