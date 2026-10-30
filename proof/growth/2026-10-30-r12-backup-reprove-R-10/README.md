# R-10 re-run on the R-12 backup branch (w-services, 2026-10-30)

Row: **R-10**

Why: `node scripts/proof-expiry.mjs` on `feature/review3d-r12-backup` lists R-10 as expired: changed since 1d8b7ab3: src/studio/projectBackup.test.ts, src/studio/projectBackup.ts, src/studio/workspaceRestorePlan.ts (the saved model alignment joins the project backup; commit `ee10d10b5`).

Result: PASS at desktop 1280x800 and tablet 834x1112, 0 browser errors, the same walks, checks and figures as the previous pin; after the issue store is cleared and the backup restored, the author, object reference, model revision, due date, status and comment author come back at both sizes.

## What was run

- Code commit `ee10d10b5` on `feature/review3d-r12-backup` (the wave 30 tip `b2ad468e9` plus the backup inclusion); clean source tree (the evidence's source changes are empty); my own dev server 127.0.0.1:8131; headless Chromium; real pointer and keyboard input; nothing installed.
- Harness: `browser/r10-issues.mjs`, from `proof/growth/2026-10-29-review3d-R-10/browser`, copied unchanged from the row's pinned package (`git show HEAD:<path>`, checked with `cmp`).
- Command: `node proof/growth/2026-10-30-r12-backup-reprove-R-10/browser/r10-issues.mjs http://127.0.0.1:8131/` (log `r10-green.log`, evidence `r10-green.json`); exit 0.

## Captures opened

`runs/desktop-1280x800-restored-issue.png`: the restored North wall review with author Alex Builder, due date 06/11/2026, Objects opening-1, Model revision 687e7f12..., saved view plan-trace, status In progress, and the comment by Sam Reviewer.

## Proposed register text (append to the row; the chief pins)

Re-run 2026-10-30 on the R-12 backup branch (w-services; changed since 1d8b7ab3: src/studio/projectBackup.test.ts, src/studio/projectBackup.ts, src/studio/workspaceRestorePlan.ts): PASS in headless Chromium at desktop 1280x800 and tablet 834x1112, 0 browser errors, the same checks and figures as the previous pin. Code commit `ee10d10b5`. Re-proof: `proof/growth/2026-10-30-r12-backup-reprove-R-10/README.md`.

## Limits

As in the row. Headless Chromium on a development server. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
