# U-11 delivery 1: unit choice, metric default, imperial option, on Takeoff (w-services, 2026-10-29)

This follows Daniel's decision of 2026-10-29 (relayed by the chief): metric stays the default and imperial is an
option. It replaces the earlier "no imperial" decision.

Branch `feature/ux-units`, from 9c3887642.
- Code commits: e00609835 and 3dda57778 (the second only lists the new preference key in the storage census).
- Proof commits: 254ce45e9 (green), 03e492f57 (red).
- Re-proofs of the expired rows: da4680c4a.

## What changed

- `src/studio/units.ts` (new).
  - Exact conversions: 1 in = 0.0254 m, 1 ft = 0.3048 m, 1 sq ft = 0.09290304 m², 1 cu yd = 0.764554857984 m³.
  - Formats lengths as feet and inches to the nearest 1/16" with fractions reduced (13' 1 1/2"), areas as sq ft and
    volumes as cu yd, each to two decimals.
  - Reads typed lengths in the usual forms: 13' 1 1/2", 13'-1 1/2", 13' 1-1/2", 13 ft 1.5 in, 6", 1/2", 12.5'. An
    explicit m, cm or mm is always honoured. A bare number is in the chosen unit (metres, or feet when imperial).
    Zero, negatives, inches of 12 or more after feet, and malformed text are refused with a reason.
  - Reads typed areas the same way.
  - Reads imperial printed scales as a ratio, for example 1/4" = 1'-0" is 48. Calibration will use this in delivery 3.
  - The choice is kept per device in localStorage under `xray:unit-system:v1`. Metric is stored as no value, and a
    damaged value or blocked storage reads as metric.
- Settings > Measurement > Units (`src/studio/UnitChoice.tsx`). Two radio buttons, metric checked by default. The
  panel says saved figures and exports stay metric. If the browser cannot keep the choice, it says the choice holds for
  this visit only.
- Takeoff follows the choice:
  - the run list in Measure, with a perimeter's length
  - Trace details: gross, gate deduction and net
  - takeoff items: the by-sheet breakdown, totals, total with allowance, kind labels (Length (ft-in), Area (sq ft)) and
    the purchase line
  - the measurements table
  - the overlap review sentences

  In metric the markup is exactly as before.
- Typed entry on Takeoff: the stock length / pack field (when adding an item and on each item) reads feet-inches or
  sq ft when imperial is chosen, and stores metres or square metres. A bad entry is refused with its reason.
- Exports: CSV values stay metric. Each quantity column header now names its unit, for example
  "Quantity (m or m2 or ea per Unit)", in both the summary and evidence CSVs. The headers have no commas, so a naive
  comma split still works. When imperial is shown, the note under the download buttons begins "Downloads stay metric
  whatever the screen shows".
- Saved figures do not change meaning. Every stored run, area and pack size stays in metres and square metres. The
  browser journey checks the stored run and pack size directly.

Not yet done:
- Estimate (delivery 2)
- calibration, with imperial known distances and printed scales (delivery 3)
- Design, Visualise, Checks, industry worksheets and sheet PDFs, which still show metric
- volumes have a formatter but no screen uses it yet

## Tests (hand-checked figures; every expected value is worked in a comment)

- `src/studio/units.test.ts` (new; the chief registers it at merge), 10 tests:
  - exact factors
  - metric unchanged
  - feet-inches rounding, reduction and carry
  - sq ft and cu yd
  - every typed form, plus refusals
  - areas
  - imperial scales: 1/4", 1/8", 3/16", 1-1/2", 1" = 10', 1" = 20'-0"
  - the per-device choice, including damaged and blocked storage
  - the exports note
- Imperial render tests added to registered suites:
  - `TakeoffItemsView.test.ts`: 15 m, 10 m, 25 m, 27.5 m and 5 m shown in ft-in, sq ft and kind labels, and the
    typed pack size stored in metric
  - `traceEditorPanel.test.ts`: 12 m, 1.5 m and 10.5 m
  - `MarkupQuantity.test.ts`: 4 m and 20 m²
- Updated for the new CSV headers: `takeoffItems.test.ts` and `takeoffPurchase.test.ts`.
- `persistence/adversarialStores.test.ts`: `xray:unit-system` is listed as a display-preference key. Losing it
  changes what is shown, not any work.
- Red before code: `tests/red-before-code.log` (no units.ts).
- Break 1, `tests/red-break-imperial-lengths.log`: lengths ignore the choice. Red in units, TakeoffItemsView,
  traceEditorPanel and MarkupQuantity.
- Break 2, `tests/red-break-bare-number.log`: a bare number is read as metres when imperial is chosen. Red in units
  and TakeoffItemsView.

Gates, `tests/gates.log`, at 3dda57778:
- run-src-tests: 5067 tests, 5066 pass, 0 fail, 1 skipped. units.test.ts was added to the manifest in the working
  tree only for this run, then restored.
- tsc: clean
- build: passes
- planning suites: 34 of 34

## Browser journey

`browser/units-takeoff.mjs` runs headless installed Chrome at 1280x800 and 834x1112 with a fresh profile, the real
file chooser, mouse picks on the drawing, and real clicks and typing.

1. Metric by default: calibrate on the 4 m line, measure Run 01, and add "Boundary fence" with a 10% allowance. It
   reads 4.00 m and 4.40 m.
2. Settings > Measurement > Units: Metric is checked; choose Imperial. The run list, Trace details, the measurements
   table and the item read 13' 1 1/2", and the allowance reads 14' 5 1/4". The stored run is still 4 m.
3. Type 20' as the pack size. It is stored as 6.096 m, and the line reads `Buy 1 x 20' 0" = 20' 0" (5' 6 3/4" left over)`.
4. Reload: still imperial. The summary CSV downloads metric (4, 4.4, pack 6.096) with unit-named headers, and the
   note says downloads stay metric.
5. Back to Metric: 4.00 m.

Hand checks:
- 4 m = 157.480 in, which is 13' 1 1/2"
- 4.4 m = 173.228 in, which is 14' 5 1/4"
- 6.096 - 4.4 = 1.696 m = 66.772 in, which is 5' 6 3/4"

Runs:
- Green: `browser/units-takeoff.json`, PASS at both sizes, no browser errors. 7 captures per size plus the downloaded
  CSV, all read.
- Red with break 1: `browser/units-takeoff-red-imperial-lengths.json`, RED-AS-EXPECTED at both sizes. Every figure
  stays in metres after choosing Imperial (`runs-red-imperial-lengths/`).

## Rows this expires, re-run (proof-expiry --register)

All re-runs are in metric, the default, and all PASS at both sizes:
- T-01: Studio.tsx
- T-03: MarkupQuantity, TakeoffItemsView, takeoffItems
- T-09: Studio.tsx, takeoffItems
- T-10: TakeoffItemsView
- T-11: TakeoffItemsView, takeoffItems, takeoffPurchase.test
- T-13: TakeoffItemsView and the test, takeoffItems and the test
- Z-13: SettingsRail.tsx
- D-02: Studio.tsx

The packages are `proof/growth/2026-10-29-ux-units-reprove-<row>/`. T-03, T-11 and T-13 harnesses changed only in
looking up CSV columns by their new unit-named headers. T-09 tablet logged the intermittent
`net::ERR_FILE_NOT_FOUND` once; that attempt is kept, and the recorded attempt is clean.

## Seen, not changed

- In metric, the per-item pack field shows the stored number in a narrow box (6.096 shows as "6.09") while the
  purchase line rounds to 6.10 m. This is existing behaviour.
- Imperial lengths round to the nearest 1/16 inch for display. Quantities for ordering are unchanged because they
  stay metric. Rounding up for ordering in imperial would belong with Estimate (delivery 2).

## Proposed register wording (U-11)

partial. Metric is the default and imperial is a per-device choice in Settings > Measurement > Units; there are no
accounts yet. With imperial chosen, Takeoff shows lengths in feet and inches to the nearest 1/16" and areas in sq ft:
the run list, Trace details, takeoff items with allowance and purchase line, and the measurements table. Pack sizes
are typed in feet-inches or sq ft. Stored values stay metric, so nothing saved changes meaning. CSV exports stay
metric and each quantity header names its unit. Conversions use the exact definitions and every test figure is
hand-checked. A headless Chrome journey at 1280x800 and 834x1112 is green, with an expected-red run when imperial
formatting is disconnected. Proof: proof/growth/2026-10-29-ux-units.
Remaining:
- Estimate (delivery 2)
- calibration with imperial known distances and printed scales (delivery 3)
- Design, Visualise, Checks, worksheets and sheet PDFs
- a per-user setting once accounts exist
