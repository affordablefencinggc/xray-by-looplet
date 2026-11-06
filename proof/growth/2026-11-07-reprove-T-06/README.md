# Re-proof: T-06 Trade and work-package classification (T-14 base)

Worker wk-rp-a, 2026-11-07, branch `feature/reprove-t14-takeoff-1107`, code commit (HEAD) `b05a3a5d3d0f3b880c7d049e4604845f35f1b866` ("chore(tests): register removeSelectionGate.test.ts and takeoffBulkCounted.test.ts (T-14 base)").

## What changed in the source and why this row is affected

Two T-14 source changes sit between the previous integration tip `929f73e10` and this base (`git diff 929f73e10 HEAD --stat -- src scripts package.json`: store.ts, TakeoffItemsPanel.tsx, new takeoffBulkCounted.ts and two new test files, plus the test manifest):

1. `src/studio/store.ts` `removeSelection` now recalculates runs through the gates that remain (a group Delete with a gate selected used to leave the whole run uncounted).
2. `src/studio/TakeoffItemsPanel.tsx` now passes the bulk-assign preview through the new `takeoffBulkCounted.ts`, whose item-total line is byte for byte the old one unless a measurement would be held for overlap, excluded or uncounted.

This row lists `src/studio/store.ts` and `src/studio/TakeoffItemsPanel.tsx` in its Code list, so its pin expired. Of the seven files in its Code list, exactly these two differ between its last pin `c6f26bfe` and this base (`git diff --name-only c6f26bfe2 HEAD -- <the seven files>`: `src/studio/TakeoffItemsPanel.tsx`, `src/studio/store.ts`); the other five are unchanged. Its expected behaviour is unchanged. No source was edited in this re-proof.

## What was run

Harness: the latest accepted package's harness, `proof/growth/2026-10-30-codex1-reprove-T-06/browser/t06-trade-packages-rfc4180.mjs`, copied to `browser/t06-trade-packages-rfc4180.mjs` here and compared with `cmp`: **identical**.

NOTE on lineage: that harness is itself the RFC 4180 copy recorded in the register ("the harness's CSV reader replaced by an RFC 4180 reader, the only change"; the original harness fails only at the CSV assertion: `proof/growth/2026-10-30-codex1-reprove-T-06-unchanged/README.md`). This package copies the accepted copy unchanged and does not re-derive it. Its shared libraries are imported in place by relative path from tracked files and were not copied: `proof/growth/2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs` and `proof/growth/2026-10-22-e08-e09-build-up/browser/seed-source.mjs`.

Command (one run, both sizes inside the harness, fresh context each: desktop 1280x800 and tablet 834x1112, headless Chromium, real pointer and keyboard events), own Vite dev server from this clone on port 8126:

    node proof/growth/2026-11-07-reprove-T-06/browser/t06-trade-packages-rfc4180.mjs http://127.0.0.1:8126/

Output: `T-06 PASS: 2 runs, 46 checks, 18 captures`. Result file: `browser/t06.json`.

## Results versus the last run (`proof/growth/2026-10-30-codex1-reprove-T-06/browser/t06.json`)

| Item | Last run (c6f26bfe, port 8136) | This run (b05a3a5d3, port 8126) |
|---|---|---|
| result | PASS | PASS |
| desktop 1280x800 checks | 23 of 23 | 23 of 23 |
| tablet 834x1112 checks | 23 of 23 | 23 of 23 |
| browser errors | 0 | 0 |
| captures | 18 | 18 |
| source.commit | c6f26bfe... | b05a3a5d3d0f3b880c7d049e4604845f35f1b866 (equals HEAD) |
| source.changes | empty | empty |
| CSV downloads | 4 (913 and 2588 bytes) | 4, same names, same sizes, same sha256 prefixes (3d5123a3556f, 91a67dfe3cfd) |

Every check id, pass flag and check text in both walks is equal to the last run (compared programmatically: 0 differences at desktop, 0 at tablet). No difference found. One run, no retry needed.

## What was read

Captures opened and described (each under `runs/`):

- `runs/desktop-1280x800/03-move-preview.png`: the Takeoff tab, "Change their Work package to WP-3 Walls" preview reads "Move 2 items to work package WP-3 Walls: 2 changes", External wall (5.00 m) WP-1 Envelope to WP-3 Walls, Partition (4.00 m) WP-2 Fit-out to WP-3 Walls; WP-1 5.00 m to nothing, WP-2 4.00 m to nothing, WP-3 nothing to 9.00 m; "All work packages together: 9.00 m -> 9.00 m"; "Measurements counted: 2 -> 2. Moving items adds no measurement and removes none."; an "Apply 2 changes" button. Nothing is applied yet.
- `runs/desktop-1280x800/07-measurement-moved.png`: trades table Carpentry (External wall) 2 measurements 9.00 m, Plasterboard (Partition) 0 and 0.00 m, All trades 2 trades 2 and 9.00 m, green check line "the trade rows add up to the item totals (9.00 m), and each of the 2 counted measurements is in one row only"; work package table WP-3 Walls 2 and 9.00 m; left rail Measurements 2, Takeoff evidence 2.
- `runs/tablet-834x1112/03-move-preview.png`: the same preview at tablet width, the same numbers and wording, the bar and table stacked in one column, no horizontal overflow seen; the trades table below shows Carpentry 5.00 m (1) and Plasterboard 4.00 m (1), All trades 9.00 m (2).
- `runs/tablet-834x1112/08-after-reload.png`: after reload, Carpentry 2 and 9.00 m, Plasterboard 0 and 0.00 m, All trades 9.00 m (2), WP-3 Walls 9.00 m (2), both check lines green; the Classification section below also renders (unclassified residue line, A and B rows reading "nothing yet").

The other 14 captures were produced by the same passing run and were not opened by me; they are not cited.

## Limits

- Dev server (Vite) and headless Chromium only; synthetic SC10 fixture only; no customer data.
- This row's flow (reclassify trade and work package) does not touch the Delete-with-gate path or the bulk-assign preview that the two source changes altered; the run shows the neighbouring flows unchanged, it does not exercise those two changes (T-14 covers them).
- No production, native or hardware claim. Jev review is pending. Nothing here is an approval; the chief owns register pinning.

Pin: Code commit `b05a3a5d3d0f3b880c7d049e4604845f35f1b866`. Code: `src/studio/takeoffTrades.ts`; `src/studio/domain.ts`; `src/studio/store.ts`; `src/studio/takeoffItems.ts`; `src/studio/TakeoffItemsView.tsx`; `src/studio/TakeoffItemsPanel.tsx`; `src/studio/takeoffBulk.test.ts`. Re-proof: proof/growth/2026-11-07-reprove-T-06/README.md.
