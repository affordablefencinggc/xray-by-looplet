# T-13 re-proof, 2026-10-29 (w-reprove)

Row: **T-13 Reconciliation and audit exports**

Why: Expired at b8bb1d4e (listed by the chief).

Result: **PASS.**

## What was run

- Code commit `b8bb1d4e` (the chief's merge/wave-1029c tip, integration b38cd18c plus wave 3). Clone
  `C:\repos\xray-engine-w-reprove`, branch `feature/reprove-unpinned` at 0fab19ec, a merge of b8bb1d4e whose src,
  scripts and planning trees are identical to b8bb1d4e (`git diff --quiet b8bb1d4e HEAD -- src scripts planning`).
  No product code changed. Own vite dev server on 127.0.0.1:8137; installed Chrome, headless, fresh profile per run;
  desktop 1280x800 and tablet 834x1112; real pointer and keyboard input.
- Harness: `browser/live-download-and-reopen.mjs`, a copy of the 2026-10-28 re-proof harness.
- Command: `OUT=proof/growth/2026-10-29-reprove-T-13/runs/<size> VW=<w> VH=<h> BASE=http://127.0.0.1:8137/ node proof/growth/2026-10-29-reprove-T-13/browser/live-download-and-reopen.mjs`
  exit 0 at both sizes; `runs/<size>/spreadsheet-reopen-report.json` "result": "PASS", 0 browser errors.

## Results and hand checks

20 units x 0.5 m = 10 m; the downloaded CSV reopened with SheetJS has 3 rows: item-sheet 10, item-total 10 (waste 5%, order 10.5), measurement Run 01 10; unit m; the source file name and checksum are omitted.

## Captures

No screenshots (a CSV download); `runs/<size>/takeoff-evidence.csv` kept.

## Proposed register text (append to the T-13 row)

Code commit `b8bb1d4e`. Code: `src/studio/takeoffItems.ts`; `src/studio/TakeoffItemsPanel.tsx`; `src/studio/TakeoffItemsView.tsx`; `src/studio/takeoffItems.test.ts`; `src/studio/TakeoffItemsView.test.ts`. Re-proof: `proof/growth/2026-10-29-reprove-T-13/README.md`.

## Limits

One item and one measurement; setup by script, the download and reopen are user actions. Headless Chrome. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
