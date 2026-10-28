# D-04 re-proof, 2026-10-28 (w-reprove)

Row: **D-04 Remove with impact preview** - Review lists dependent takeoffs,
links and viewports before removal.

Why: listed as expired (`src/studio/SheetManager.tsx` changed after
dc4657b6). The chief asked for a re-run and a new Code commit line.

Result: **PASS** (after a harness fix).

## What was run

- Code commit `6bdf2f330`; run at branch commit a570ed16 (no change under
  src relative to 6bdf2f33). Own vite dev server on 127.0.0.1:8137.
- Harness: `browser/d04-impact-preview.mjs`, a copy of
  `proof/growth/2026-10-22-d04-remove-impact-preview/browser/d04-impact-preview.mjs`
  (fixture read from that package).
- HARNESS FIX (marked in the file): the first run failed at 834x1112 with
  "Finish trace" disabled: Lock scale now leaves the page scrolled to the
  calibration panel below the plan, so the run was drawn at a plan box
  measured before scrolling. The copy scrolls the plan back and measures it
  again before drawing the run (the same fix as the D-05 re-proof).
  Assertions unchanged.
- Command: `node proof/growth/2026-10-28-reprove-D-04/browser/d04-impact-preview.mjs http://127.0.0.1:8137/`
  exit 0 at 2026-10-28 14:56.

## Results (both sizes)

- With a mouse-made locked scale, one measured run (4.00 m) and one saved
  view on page 1, the archive review for Sheet 1 lists Calibrations 1,
  Measured traces 1, Located items 0, Annotations 0, Linked photos 0, Saved
  views 1, and changes nothing while open.
- Cancel leaves the sheet register byte-identical.
- Page 2 (no work) lists all zeros (the blank per-page calibration record is
  not counted, the dc4657b6 fix).
- Confirm archive removes page 1 from active navigation (Active (2),
  Archived (1)); the run and saved view are kept; both persist after a
  reload. Zero browser errors.

## Captures (12; 4 opened and inspected)

`runs/<size>/01-sheet-register.png` to `06-after-reload.png` (desktop 02 and
04, tablet 02 and 06 opened: the two reviews with the counts above, and the
register after reload with Sheet 2 and 3 active and 1 archived).

## Proposed register text (append to the D-04 row)

Code commit `6bdf2f33`. Code: `src/studio/sheetLifecycle.ts`; `src/studio/SheetManager.tsx`; `src/studio/sheetLifecycle.test.ts`. Re-proof: `proof/growth/2026-10-28-reprove-D-04/README.md`.

## Limits

As in the row: linked photos, located items and annotations are covered by
the unit test, not created in the browser. Headless Chrome. No production,
native or customer-data claim. Jev review pending; not an approval.
