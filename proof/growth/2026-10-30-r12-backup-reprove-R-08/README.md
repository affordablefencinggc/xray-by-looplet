# R-08 re-run on the R-12 backup branch (w-services, 2026-10-30)

Row: **R-08**

Why: `node scripts/proof-expiry.mjs` on `feature/review3d-r12-backup` lists R-08 as expired: changed since ec7d79a6: src/studio/backupRestorePreflight.ts, backupRestorePreflight.test.ts, projectBackup.ts, projectBackup.test.ts, projectBackupStorage.ts, workspaceRestore.test.ts, workspaceRestorePlan.ts (the saved model alignment joins the project backup; commit `ee10d10b5`).

Result: PASS at desktop 1280x800 and tablet 834x1112, 0 browser errors, the same walks, checks and figures as the previous pin; 40 captures and 6 exports (Ruffles reconstruction 14, authored design with Show my design 14, components of demo-house.dxf 12); R-07 shares the package and is not expired, its journey is the same one.

## What was run

- Code commit `ee10d10b5` on `feature/review3d-r12-backup` (the wave 30 tip `b2ad468e9` plus the backup inclusion); clean source tree (the evidence's source changes are empty); my own dev server 127.0.0.1:8131; headless Chromium; real pointer and keyboard input; nothing installed.
- Harness: `browser/r07-r08-all-surfaces.mjs` with its three walks and `button-lib.mjs`, from `proof/growth/2026-10-25-r08-record-restore/browser`, copied unchanged from the row's pinned package (`git show HEAD:<path>`, checked with `cmp`).
- Command: `node proof/growth/2026-10-30-r12-backup-reprove-R-08/browser/r07-r08-all-surfaces.mjs http://127.0.0.1:8131/` (log `browser/r07-r08-all-surfaces.log`); exit 0.

## Captures opened

Not re-opened one by one here: the three walks are the ones opened in the R-12 re-run `proof/growth/2026-10-30-r12-reprove-R-07-R-08/README.md` at the previous code commit; their figures and counts are unchanged, and this run's merged JSON is PASS with 40 captures.

## Proposed register text (append to the row; the chief pins)

Re-run 2026-10-30 on the R-12 backup branch (w-services; changed since ec7d79a6: src/studio/backupRestorePreflight.ts, backupRestorePreflight.test.ts, projectBackup.ts, projectBackup.test.ts, projectBackupStorage.ts, workspaceRestore.test.ts, workspaceRestorePlan.ts): PASS in headless Chromium at desktop 1280x800 and tablet 834x1112, 0 browser errors, the same checks and figures as the previous pin. Code commit `ee10d10b5`. Re-proof: `proof/growth/2026-10-30-r12-backup-reprove-R-08/README.md`.

## Limits

As in the row. Headless Chromium on a development server. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
