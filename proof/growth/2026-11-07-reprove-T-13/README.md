# Re-proof: T-13 Reconciliation and audit exports (T-14 base)

Worker wk-rp-a, 2026-11-07, branch `feature/reprove-t14-takeoff-1107`, code commit (HEAD) `b05a3a5d3d0f3b880c7d049e4604845f35f1b866` ("chore(tests): register removeSelectionGate.test.ts and takeoffBulkCounted.test.ts (T-14 base)").

## What changed in the source and why this row is affected

Two T-14 source changes sit between the previous integration tip `929f73e10` and this base (`git diff 929f73e10 HEAD --stat -- src scripts package.json`: store.ts, TakeoffItemsPanel.tsx, new takeoffBulkCounted.ts and two new test files, plus the test manifest):

1. `src/studio/store.ts` `removeSelection` now recalculates runs through the gates that remain (a group Delete with a gate selected used to leave the whole run uncounted).
2. `src/studio/TakeoffItemsPanel.tsx` now passes the bulk-assign preview through the new `takeoffBulkCounted.ts`, whose item-total line is byte for byte the old one unless a measurement would be held for overlap, excluded or uncounted.

This row lists `src/studio/TakeoffItemsPanel.tsx` in its Code list, so its pin expired. Of the five files in its Code list, only `src/studio/TakeoffItemsPanel.tsx` differs between its last pin `c6f26bfe` and this base (`git diff --name-only c6f26bfe2 HEAD -- <the five files>`); the other four are unchanged. Its expected behaviour is unchanged. No source was edited in this re-proof (`git status --porcelain -- src` was empty after the runs).

## What was run

Harness: `proof/growth/2026-10-30-codex1-reprove-T-13/browser/live-download-and-reopen.mjs` (the latest accepted package), copied to `browser/live-download-and-reopen.mjs` here and compared with `cmp`: **identical**. It is also byte-identical to the copy in `2026-10-30-t05-reprove-T-13`. It is self-contained and reads the commit from `git` in the current directory, so it was run from the clone root. It seeds a synthetic SVG project with a locked 0.5 m/unit scale, one 10 m run assigned to the item "Synthetic boundary" (5% waste), clicks the visible "Download evidence CSV" button, saves the download and reopens it with the SheetJS parser.

Commands (headless installed Chrome via Playwright, own Vite dev server from this clone on port 8126), once per size; both exit 0 at the first attempt, no retry:

    OUT=proof/growth/2026-11-07-reprove-T-13/runs/desktop-1280x800 VW=1280 VH=800 BASE=http://127.0.0.1:8126/ node proof/growth/2026-11-07-reprove-T-13/browser/live-download-and-reopen.mjs
    OUT=proof/growth/2026-11-07-reprove-T-13/runs/tablet-834x1112 VW=834 VH=1112 BASE=http://127.0.0.1:8126/ node proof/growth/2026-11-07-reprove-T-13/browser/live-download-and-reopen.mjs

Evidence: `runs/<size>/spreadsheet-reopen-report.json`, `runs/<size>/takeoff-evidence.csv`, `runs/<size>/run.log`.

## Results versus the last run (`proof/growth/2026-10-30-codex1-reprove-T-13/runs/<size>/`)

| Item | Last run (c6f26bfe, port 8136) | This run (b05a3a5d3, port 8126) |
|---|---|---|
| desktop 1280x800 | PASS | PASS |
| tablet 834x1112 | PASS | PASS |
| browser errors | 0 | 0 |
| checkout.head | c6f26bfe... | b05a3a5d3d0f3b880c7d049e4604845f35f1b866 (equals HEAD) |
| download | takeoff-evidence.csv, 1704 bytes | takeoff-evidence.csv, 1704 bytes at both sizes |
| reopened rows | 3 rows, item total 10 m, detail 10 m, unit m, source filename and checksum omitted, model-part association "explicitly unavailable" | the same values at both sizes |

The harness has no pass counter; its PASS is the completion of its 20 `assert` calls (CSV reopens as one sheet, required columns present, item total and measurement detail equal 10 m in unit m, source filename and checksum absent, related-part status "not applicable" for the total and "no verified model-part association" for the measurement, zero browser errors). The report's `rows` object is equal to the last run's at both sizes. The CSV files' sha256 differ from the last run because a random run id is written to the Entity ID column; compared cell by cell as RFC 4180 (4 rows x 36 columns), each size differs from the last run in exactly one cell, `Entity ID` of the measurement row, and nowhere else.

## What was read

This harness takes no screenshots (its own report says: "Not applicable to a CSV download"), so there are no captures to open and none are cited. What I read instead is the parsed `runs/desktop-1280x800/takeoff-evidence.csv`: header of 36 columns beginning "Record type | Drawing | Item | Measurement | Entity type | Entity ID | Unit | Sheet | Measurement count | Quantity (m or m2 or ea per Unit) ..." and ending "... Pack size, Packs to buy, Purchased quantity, Surplus quantity, Area basis, Plan (projected) area m2, Roof pitch degrees, Area formula"; three records, all with Drawing "Active drawing": item-sheet "Synthetic boundary" 10 m, item-total "Synthetic boundary" 10 m (related part status "not applicable"), measurement "Run 01" 10 m (related part status "no verified model-part association"). The text contains neither the source filename nor the source checksum. I also read both `spreadsheet-reopen-report.json` files (PASS, values as in the table).

## Limits

- Dev server (Vite) and headless Chrome only; synthetic fixture only; no customer data.
- No visual capture exists for this row's harness; the evidence is the downloaded file, its independent reopen with SheetJS, and the report. No external spreadsheet application was used.
- The two T-14 source changes concern Delete with a gate selected and the bulk-assign preview; the export path does not use them, so this run shows the export unchanged, not those changes (T-14 covers them).
- No production, native or hardware claim. Jev review is pending. Nothing here is an approval; the chief owns register pinning.

Pin: Code commit `b05a3a5d3d0f3b880c7d049e4604845f35f1b866`. Code: `src/studio/takeoffItems.ts`; `src/studio/TakeoffItemsPanel.tsx`; `src/studio/TakeoffItemsView.tsx`; `src/studio/takeoffItems.test.ts`; `src/studio/TakeoffItemsView.test.ts`. Re-proof: proof/growth/2026-11-07-reprove-T-13/README.md.
