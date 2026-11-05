# R-10 re-proof after the B-12 review-store change (wk-repin-b, 2026-11-06)

Row: **R-10** (Markups and threaded issues). Jev review pending; nothing here is an approval.

Why: `node scripts/proof-expiry.mjs --register` lists R-10 as expired at the integration tip `c4e1208fc`: changed since ee10d10b: src/studio/ModelReviewControls.tsx. The change is commit `3460e1ac3` (B-12): a change to the 3D issue list or the revision history is now applied to the record as stored at that moment, so another window's saved work is kept; the presentation record is refused when it is built on an older copy. Its only visible additions are two sentences that appear only when another window wrote in between (test ids `model-issue-kept-others` and `model-revision-kept-others`). No application source was changed by this re-proof.

Result: PASS at desktop 1280x800 and tablet 834x1112, 0 browser errors, the same walks and the same figures as the previous pin (`proof/growth/2026-10-30-r12-backup-reprove-R-10`).

## What I ran

- Integration tip `c4e1208fc8ff3950f859fdafef98958d4e5fd400` on branch `feature/reprove-batch-b`, in my own clone `C:/repos/xray-engine-w-lifecycle`. The evidence records commit `19c02ce81`, which is that tip plus one proof-only commit for the R-07/R-08 package; `git diff c4e1208fc 19c02ce81 -- src` is empty and the evidence records no source changes (`srcChanges` is empty).
- My own dev server, `vite dev` on 127.0.0.1:8123 (headless Chromium, real pointer and keyboard input, nothing installed).
- Harness: `browser/r10-issues.mjs`, copied UNCHANGED from `proof/growth/2026-10-30-r12-backup-reprove-R-10/browser/r10-issues.mjs` (read with `git show HEAD:<path>` and checked with `cmp`: identical; that file is itself `cmp`-identical to `proof/growth/2026-10-29-review3d-R-10/browser/r10-issues.mjs`). SHA-256 130b516d90eac5097758adfd46c439f05e2da21d311d2b93d64f009721acee6f.
- Command: `node proof/growth/2026-11-06-reprove-R-10/browser/r10-issues.mjs http://127.0.0.1:8123/` (log `r10-green.log`, evidence `r10-green.json`); exit 0.
- The walk, at each size, on the synthetic printed-scale plan's automatic trace: two openings are selected with real pointer clicks; two issues are created (title, typed author, due date, object reference), each saving the camera and the exact model revision; a threaded comment is added; the status and the due date are changed after creation; filters and sort are used; JSON and CSV are exported; the page is reloaded; the issue store is cleared and a v4 project backup restored; each issue then comes back and its saved camera opens.

## What I read

I opened the four captures myself with the image reader.
- `runs/desktop-1280x800-restored-issue.png`: after the clear and the backup restore, the issue "North wall review" shows author Alex Builder, due date 06/11/2026 (the changed date, not the date it was created with), Objects opening-1, Model revision 687e7f128e9d47334446add109a7e2944f297d3a0aa07c9c5442fb2da7c10519, Saved view plan-trace with selected opening-1, status In progress, an "Open saved issue view" button, and Comments 1 by Sam Reviewer ("Check the opening junction against the saved view."). The page says "Exports are X-Ray JSON and CSV. They are not BCF packages."
- `runs/tablet-834x1112-restored-issue.png`: the same issue with the same fields at tablet width (author, due date 06/11/2026, opening-1, the same model revision, status In progress, comment by Sam Reviewer); the list above it holds the other issue with its own comment box; nothing overlaps or is cut off.
- `runs/desktop-1280x800.png` and `runs/tablet-834x1112.png`: the issue list at the end of the walk. The desktop capture shows the North wall review (In progress, 06/11/2026, Objects opening-1, one comment by Sam Reviewer). The tablet capture shows the second issue "Roof edge review" (Open, due 01/11/2026, Objects opening-2, Comments 0) above the North wall review (In progress, 06/11/2026, one comment).
- In none of the four is either B-12 sentence shown. That is expected: the harness uses one window, so nothing was written in between.

## What I relied on

- The harness asserts (32 assertions in the unchanged source: 17 `assert.equal`, 9 `assert.ok`, 6 `assert.match`, 2 `assert.deepEqual`) and writes `r10-green.json` only if every one held at both sizes. It has no per-check id list: its checks are assertions that stop the run on the first failure, so "all checks" means the run reached the end and wrote PASS at both sizes.
- `r10-green.json`: `result` PASS, `srcChanges` empty, `browserErrors` empty, four captures, four exports (JSON and CSV per size), and `restoredChecks` per size recording what came back after the clear and the restore: author, references, model revision, due date, status and comment author.
- The reload and the v4 backup restore are in the harness itself (the issue store is cleared and the backup package restored through the app's restore path).

## Limits

As in the row. Typed names, not accounts; JSON and CSV, not BCF; local to the device and its backups. Headless Chromium on a development server at 1280x800 and 834x1112 only. Synthetic plan only. One window: the new B-12 behaviour (a second window's issue or revision kept, the "kept" sentences) is NOT walked by this harness; that behaviour is proved by the B-12 package (`modelReviewConcurrency.test.ts` and the 24-check browser run) and R-10's acceptance sentence does not depend on it. No production, native, hardware or customer-data claim. Jev review is pending and is not an approval.

## Differences from the last pinned run

Compared with `proof/growth/2026-10-30-r12-backup-reprove-R-10/r10-green.json` (commit `ee10d10b5`):
- Result PASS in both; same four screenshot names; 0 browser errors in both; `srcChanges` empty in both.
- `restoredChecks` are byte-identical at both sizes: author Alex Builder, references ["opening-1"], model revision 687e7f12...c10519, due date 2026-11-06, status in-progress, comment author Sam Reviewer.
- No check about issues, revisions or comments differs. The B-12 change to `ModelReviewControls.tsx` does not alter any figure the harness reads.
- The four export SHA-256 values differ (desktop JSON 468826bba8..., CSV 6f834718b9...; tablet JSON bc6e1d16f3..., CSV 3b655c43ec...; the previous run had 9dc7e6ed4c..., b4ee32d6e3..., 1cdcbaf1a7..., e97a9a4872...). The exports carry a generated issue id and the created and updated timestamps of each run, so their hashes differ on every run; the earlier pin (2026-10-29, commit `1d8b7ab31`) differs from the 2026-10-30 one in the same way. The harness asserts on the content of each export (item count, saved view present, CSV header and row text), not on the hash.
- Code that this run exercises beyond the Pin's file list: the new module `src/studio/modelReviewConcurrency.ts` (called from `ModelReviewControls.tsx`). It is not added to the Pin list, to match the previous Pin line.

Pin: Code commit `c4e1208fc8ff3950f859fdafef98958d4e5fd400`. Code: `src/studio/modelIssues.ts`; `src/studio/ModelReviewControls.tsx`; `src/studio/projectBackup.ts`; `src/studio/workspaceRestorePlan.ts`; `src/studio/projectBackup.test.ts`. Re-proof: proof/growth/2026-11-06-reprove-R-10/README.md.
