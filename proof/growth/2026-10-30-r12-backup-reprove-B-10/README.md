# B-10 re-run on the R-12 backup branch (w-services, 2026-10-30)

Row: **B-10**

Why: `node scripts/proof-expiry.mjs` on `feature/review3d-r12-backup` lists B-10 as expired: changed since ea5de14b: src/studio/backupRestorePreflight.ts (the saved model alignment joins the project backup; commit `ee10d10b5`).

Result: PASS at desktop 1280x800 and tablet 834x1112, 0 browser errors, the same walks, checks and figures as the previous pin; a corrupt original found after the restore review still refuses the real restore at both sizes.

## What was run

- Code commit `ee10d10b5` on `feature/review3d-r12-backup` (the wave 30 tip `b2ad468e9` plus the backup inclusion); clean source tree (the evidence's source changes are empty); my own dev server 127.0.0.1:8131; headless Chromium; real pointer and keyboard input; nothing installed.
- Harness: `browser/b10-corrupt-original.mjs`, from `proof/growth/2026-10-29-reprove-B-10/browser`, copied unchanged from the row's pinned package (`git show HEAD:<path>`, checked with `cmp`).
- Command: `node proof/growth/2026-10-30-r12-backup-reprove-B-10/browser/b10-corrupt-original.mjs http://127.0.0.1:8131/` (log `browser/b10-corrupt-original.log`); exit 0.

## Captures opened

`runs/tablet-834x1112/02-restore-refused.png`: the Backups dialog with the verified contents (job, BOM, component inventory), and below the review button the message that the earlier review is stale and original plan "Synthetic-B10-Source.svg" has a reused identity, different metadata or corrupt bytes, existing originals must not be overwritten, and a complete before-restore backup cannot yet be made. The restore is refused.

## Proposed register text (append to the row; the chief pins)

Re-run 2026-10-30 on the R-12 backup branch (w-services; changed since ea5de14b: src/studio/backupRestorePreflight.ts): PASS in headless Chromium at desktop 1280x800 and tablet 834x1112, 0 browser errors, the same checks and figures as the previous pin. Code commit `ee10d10b5`. Re-proof: `proof/growth/2026-10-30-r12-backup-reprove-B-10/README.md`.

## Limits

As in the row. Headless Chromium on a development server. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
