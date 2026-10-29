# Measurements table: every column has its own width (2026-10-29, worker w-quality)

Branch `feature/quality-model-parts-width` in `C:\repos\xray-engine-w-quality`, from integration `c3f7cbc17`. Code commit `e9c5b14f0`; evidence after it.

- Rows: none of its own. Found while proving T-14; the chief asked for it on its own branch.
- It expires no ticked row (see `gates/gates.txt`). U-05, a partial row, lists `src/styles.css` and was already stale.
- New test file to register: `src/studio/takeoffMeasurementsLayout.test.ts`.
- Nothing here edits the register.
- Jev review is pending, and this was proved in the development browser only.

## The defect

The measurements table in Takeoff > Measure uses `table-layout: fixed`.
- `61df211cd` set six column widths (190, 56, 100, 160, 158 and 220 px) and a minimum table width equal to their sum, 884 px, for the six columns then shown: Measurement, Sheet, Quantity, Item, Source, Model parts.
- `e8c56f580` then added a Calibration column third. The six widths moved one column to the right, and the seventh column, Model parts, had no width and nothing left: 0 px.
- Model parts' text then wrapped one character per line, so every measurement row was about 525 px tall at both sizes. Calibration was squeezed to 100 px; its own `min-width: 170px` has no effect in a fixed table.

## The fix

`src/styles.css`:
- One width per column, in header order: Measurement 190, Sheet 56, Calibration 170, Quantity 100, Item 160, Source 158 and Model parts 220.
- The table's minimum width is their sum, 1054 px. It still scrolls sideways in a narrow pane, as before.
- A comment names the rule and the test.

## Evidence

### Unit test

`src/studio/takeoffMeasurementsLayout.test.ts` reads the header from `TakeoffItemsView.tsx` and the width rules from `styles.css`. It checks three things:
1. Every column has exactly one width rule, and no rule is left for a column that does not exist.
2. The widths add up to the minimum width and to the fluid width.
3. Each column is wide enough for what it holds: Calibration at least 170 px, Item and Source at least 158 px, and Model parts at least 220 px.

Before the fix the first and third failed. All 5 break-on-purpose mutations of `styles.css` turn it red (`gates/mutations.json`).

### Browser runs

`browser/model-parts-width.mjs` writes `browser/model-parts-width.json`: PASS, 2 runs, 10 checks, 4 captures, 0 browser errors, source `e9c5b14f0`. It runs in headless Chromium at desktop 1280x800 and tablet 834x1112, with a fresh profile each time.

**Setup:** the synthetic SC10 job (a calibrated 5 m run and a 4 m run).

**Checks** at both sizes:
- The table has seven columns, each with room: 190, 56, 170, 100, 160, 158 and 220 px.
- Both rows are 114 px tall (they were about 525 px).
- Model parts reads "No part linked / Link a model part" with no overflow.
- A real sideways mouse wheel over the table scrolls it until Model parts is wholly in view: 490 px at desktop and 276 px at tablet.

**Captures** (`runs/*`). I inspected all four:
- `01-measurements-table.png`: both runs on rows of normal height.
- `02-scrolled-to-model-parts.png`: Item, Source and Model parts after the wheel.

### Red runs

Both fail at both sizes. I inspected their failure captures.
- `browser/model-parts-width-red-old-widths.json`: `styles.css` as it is at `c3f7cbc17`. Model parts is 0 px wide, and the tablet capture shows each row about 525 px tall.
- `browser/model-parts-width-red-calibration-100.json`: only Calibration back at 100 px. The table spreads the spare width, but Calibration is 107 px and its text wraps onto about twice as many lines.

### Gates

See `gates/gates.txt`.

## Limits

- **Layout only.** Nothing the table shows changed.
- **The wider table.** At its minimum the table is 170 px wider than before, so in a narrow pane more of it scrolls sideways. Unlike the items table, the measurements table has no "More columns to the right" cue; that is unchanged here.
- **One table.** Only the measurements table was checked. The items table has no fixed column widths.
