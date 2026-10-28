# D-05 re-proof, 2026-10-28 (w-reprove)

Row: **D-05 Restore removed sheets** - Restored sheet recovers annotations,
scale and original ordering.

Why: the ticked row named no code commit (`no-pin`). Daniel's decision of
2026-10-28: re-run on current code and pin, or send back to partial.

Result: **PASS** (after a harness fix, below).

## What was run

- Code commit `6bdf2f330` (integration tip), clone
  `C:\repos\xray-engine-w-reprove`, branch `feature/reprove-unpinned`; no
  product code changed. Own vite dev server on 127.0.0.1:8137.
- Harness: `browser/d05-restore.mjs`, a copy of
  `proof/growth/2026-10-22-d05-restore-removed-sheets/browser/d05-restore.mjs`;
  fixture read from that package unchanged
  (`Synthetic-D05-Plan.pdf`, sha256 `775fc67c...96045`).
- HARNESS FIX (marked "Harness fix" in the file): at 834x1112, Lock scale
  now leaves the page scrolled to the calibration panel below the plan, so
  the original harness drew its run at a plan box measured before scrolling
  (y = -838 px, off screen) and "Finish trace" stayed disabled. Before
  drawing the run, the copy scrolls the plan back into view and measures it
  again. No assertion changed. The two failing attempts at c4aec021 (06:33
  failed at tablet; 06:36 desktop passed, tablet failed at the same step)
  are described here; their logs were replaced by the passing run.
- Command: `node proof/growth/2026-10-28-reprove-D-05/browser/d05-restore.mjs http://127.0.0.1:8137/`
  exit 0 at 2026-10-28 14:05; log ends "D-05 acceptance passed at
  desktop-1280x800 and tablet-834x1112."
- Installed Chrome headless, fresh profile per run, real mouse clicks on
  the plan.

## Results (both sizes)

- Page 1 carries a locked scale (sheet 0), 1 run, 1 annotation and 1 saved
  view; the order is set to 1, 3, 2.
- Archive page 1: active list 3, 2; archived [page index 0].
- Recover: the list is 1, 3, 2 again (page 1 at the head, not appended),
  and calibrations, runs, annotations and page-1 saved views JSON are
  byte-identical to before removal.
- In Measure the recovered page shows its scale locked and the saved view
  "Check view" listed.
- Archive the middle sheet (page 3), reload, recover: it returns to the
  middle, 1, 3, 2; all work unchanged; unchanged again after a final reload.
- Zero browser errors.

## Captures (all 12 opened and inspected)

`runs/<size>/01-before-removal.png` (Sheet 1, Sheet 3, Sheet 2; 1 saved
view), `02-page-1-removed.png` (Active (2): Sheet 3, Sheet 2; "Sheet archived.
Its source and measurements are preserved."; rail "Sheet register - 1
archived"), `03-page-1-recovered.png` (Sheet 1 back at the head, "Sheet
recovered to the active list."), `04-recovered-page-measure.png` (page 1,
Check view card, Run 01 and Manual trace listed), `05-middle-recovered-after-reload.png`,
`06-final-reload.png` (order 1, 3, 2).
Note: the tablet run's Run 01 reads 3.78 m, not 4.00 m, because the
re-measured plan box after scrolling differs from the box the calibration
points were picked on, so the run's ends are not the calibration's ends.
The row does not claim a run length; what it claims (the run is restored
byte-identical) holds.

## Code the behaviour depends on

`src/studio/sheetLifecycle.ts`; `src/studio/SheetManager.tsx`;
`src/studio/sheetLifecycle.test.ts` (the row's own list).

## Proposed register text (append to the D-05 row)

Code commit `6bdf2f33`. Code: `src/studio/sheetLifecycle.ts`; `src/studio/SheetManager.tsx`; `src/studio/sheetLifecycle.test.ts`. Re-proof: `proof/growth/2026-10-28-reprove-D-05/README.md`.

## Limits

Linked photos and located items were not created in the browser (as in the
original row). Headless Chrome. No production, native, hardware or
customer-data claim. Jev review pending; not an approval.
