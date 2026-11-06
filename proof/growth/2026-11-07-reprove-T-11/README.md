# Re-proof: T-11 Stock lengths, packs and wastage (T-14 base)

Worker wk-rp-a, 2026-11-07, branch `feature/reprove-t14-takeoff-1107`, code commit (HEAD) `b05a3a5d3d0f3b880c7d049e4604845f35f1b866` ("chore(tests): register removeSelectionGate.test.ts and takeoffBulkCounted.test.ts (T-14 base)").

## What changed in the source and why this row is affected

Two T-14 source changes sit between the previous integration tip `929f73e10` and this base (`git diff 929f73e10 HEAD --stat -- src scripts package.json`: store.ts, TakeoffItemsPanel.tsx, new takeoffBulkCounted.ts and two new test files, plus the test manifest):

1. `src/studio/store.ts` `removeSelection` now recalculates runs through the gates that remain (a group Delete with a gate selected used to leave the whole run uncounted).
2. `src/studio/TakeoffItemsPanel.tsx` now passes the bulk-assign preview through the new `takeoffBulkCounted.ts`, whose item-total line is byte for byte the old one unless a measurement would be held for overlap, excluded or uncounted.

This row lists `src/studio/store.ts` in its Code list (the T-11 purchase lines themselves are in `takeoffItems.ts` and `TakeoffItemsView.tsx`, which these two changes did not touch), so its pin expired. Of the five files in its Code list, only `src/studio/store.ts` differs between its last pin `c6f26bfe` and this base (`git diff --name-only c6f26bfe2 HEAD -- <the five files>`); the other four are unchanged. Its expected behaviour is unchanged. No source was edited in this re-proof (the evidence records `srcChanges` empty).

## What was run

Harness: `proof/growth/2026-10-30-codex1-reprove-T-11/browser/t11-stock-lengths-packs.mjs` (the latest accepted package), copied to `browser/t11-stock-lengths-packs.mjs` here and compared with `cmp`: **identical**. It is also byte-identical to the copy in `2026-10-30-t05-reprove-T-11`. Its fixture is imported in place by relative path from tracked files and was not copied: `proof/growth/2026-10-22-t11-stock-lengths-packs/fixture/geometry.mjs` and `.../fixture/Synthetic-T11-Room.pdf` (sha256 equal to the last run's).

Command (one run, both sizes inside the harness: desktop 1280x800 then tablet 834x1112, each in a fresh isolated on-disk Chrome profile under the OS temp folder, headless installed Chrome via Playwright, real mouse and keyboard input, own Vite dev server from this clone on port 8126):

    node proof/growth/2026-11-07-reprove-T-11/browser/t11-stock-lengths-packs.mjs http://127.0.0.1:8126/

Output: `T-11 acceptance passed at desktop-1280x800 and tablet-834x1112.` Exit 0 at the first attempt, no retry. Log `browser/run.log`; evidence `browser/t11-stock-lengths-packs.json`.

## Results versus the last run (`proof/growth/2026-10-30-codex1-reprove-T-11/browser/t11-stock-lengths-packs.json`)

| Item | Last run (c6f26bfe, port 8136) | This run (b05a3a5d3, port 8126) |
|---|---|---|
| desktop 1280x800 | 4 checks pass, 3 captures | 4 checks pass, 3 captures |
| tablet 834x1112 | 4 checks pass, 3 captures | 4 checks pass, 3 captures |
| browser errors | 0 | 0 |
| source.commit / srcChanges | c6f26bfe... / empty | b05a3a5d3d0f3b880c7d049e4604845f35f1b866 (equals HEAD) / empty |

The four checks per size are `purchase-lines-on-screen`, `csv-exports`, `repack-clear-refuse` and `reload`. Every check record (including all figures and strings) is string-identical to the last run at both sizes.

Hand check, from the fixture's own rules: Floor 75 m2 net in 10 m2 packs gives 8 packs = 80 m2, 5 m2 left over; Skirting 35 m with 10% waste is 38.5 m, in 6 m lengths gives 7 = 42 m, 3.5 m left over; Brackets 3 ea in packs of 2 gives 2 packs = 4 ea, 1 left over. After re-packing Skirting to 5 m lengths: 8 x 5 m = 40 m, 1.5 m left over. Brackets cleared; a pack size of 0 refused ("A stock length or pack size must be greater than 0"); after a reload the pack sizes (10, 5, none) are kept.

Downloaded CSVs (`runs/<size>/takeoff-items-summary.csv`, `runs/<size>/takeoff-evidence.csv`), parsed as RFC 4180 and compared cell by cell with the last run: the summary CSV is identical at both sizes; the evidence CSV (12 rows) differs only in the random Entity ID column (5 cells per size), which is regenerated per run. The raw bytes differ because the freshly downloaded files have CRLF line endings and the committed copies of the last run are LF (the repository normalises text on commit); not a product difference.

## What was read

Captures opened and described (each under `runs/`):

- `runs/desktop-1280x800/01-purchase-lines.png`: Takeoff tab scrolled to the items table. Skirting 35.00 m, 38.50 m with 10 percent waste, "Buy 7 x 6.00 m = 42.00 m"; Brackets 3 ea, "Buy 2 x 2 ea = 4" (clipped at the table's right edge, under the note "More columns to the right. Scroll sideways to see them."). Left rail: Measurements 4, Takeoff evidence 4. The app fills only the top 632 px of the 800 px frame with empty beige below, exactly as in the last run's capture of the same name (opened for comparison: same layout; the only visible difference is the footer now reading "Report a problem" and "Diagnostics").
- `runs/desktop-1280x800/02-repacked-cleared-refused.png`: Quantity origins chips, the add-item form, the Floor row "Buy 8 x 10.00 m2 = 80.00 m2 (5.00 m2 l..." clipped at the right. Limit: this capture does not show the refusal message that the harness asserts from the DOM, and the last run's capture of the same name (opened) does not either.
- `runs/tablet-834x1112/01-purchase-lines.png`: Skirting 38.50 m, 10 percent, 6 m, "Buy 7 x 6.00 m = 42.00 m (3.50 m left over)"; Brackets 3 ea, 0 percent, 2 ea, "Buy 2 x 2 ea = 4 ea (1 ea left over)"; Trades and Work packages tables below with the green check lines.
- `runs/tablet-834x1112/02-repacked-cleared-refused.png`: "Last change: Updated takeoff item."; Floor 10 m2 pack with "Buy 8 x 10.00 m2 = 80.00 m2 (5.00 m2 left over)", Skirting re-packed to 5 m with "Buy 8 x 5.00 m = 40.00 m (1.50 m left over)", Brackets pack field cleared (placeholder "pack") with no purchase line. The refusal message is not visible in this capture either.
- `runs/tablet-834x1112/03-after-reload.png`: after reload, Skirting 38.50 m, 10 percent, 5 m, "Buy 8 x 5.00 m = 40.00 m (1.50 m left over)", Brackets pack field empty, the trades and work package tables with green check lines (5 counted measurements, 35.00 m + 75.00 m2 + 3 ea).

The remaining captures (desktop 03) were produced by the same passing run and were not opened by me; not cited.

## Limits

- Dev server (Vite) and headless Chrome only; synthetic fixture only; no customer data.
- The refusal of a zero pack size is evidenced by the harness's DOM assertion and the check record, not by a capture I could read.
- The two T-14 source changes concern Delete with a gate selected and the bulk-assign preview; this row's flow does not use them, so this run shows the purchase lines unchanged, not those changes (T-14 covers them).
- No production, native or hardware claim. Jev review is pending. Nothing here is an approval; the chief owns register pinning.

Pin: Code commit `b05a3a5d3d0f3b880c7d049e4604845f35f1b866`. Code: `src/studio/takeoffItems.ts`; `src/studio/domain.ts`; `src/studio/TakeoffItemsView.tsx`; `src/studio/store.ts`; `src/studio/takeoffPurchase.test.ts`. Re-proof: proof/growth/2026-11-07-reprove-T-11/README.md.
