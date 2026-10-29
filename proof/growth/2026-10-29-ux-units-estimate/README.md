# U-11 delivery 2: Estimate in imperial, saved in metric (w-services, 2026-10-29)

Branch `feature/ux-units-estimate`. It is U-11 delivery 1 (`feature/ux-units`, 7e3823464) with integration 004329fa
merged in at d632584f8.
- Code commit: f247f3d24.
- Proof commits: 11bd5ad20 (green), af6659865 (red).
- Re-runs of the rows delivery 1 expires, on this combined code: f1782bafa.

The chief approved this approach on 2026-10-29. Rates are stored metric and are shown and typed per ft or sq ft when
imperial is chosen. They convert exactly: per m = per ft / 0.3048, and per m2 = per sq ft / 0.09290304. A round trip
leaves the stored metric rate unchanged.

## What changed

- `src/studio/units.ts`: exact decimal conversions, using BigInt arithmetic on the decimal strings with no floating
  point.
  - `rateToImperial`: per ft, sq ft or cu yd = per m, m2 or m3 x the factor, exactly.
  - `rateToMetric`: divides by the factor, exact when the division ends and otherwise rounded half-up to 6 decimals
    (the rate precision the price books keep).
  - `quantityToImperial` and `quantityToMetric`: to 6 decimals.
  - Unit pairing: m/ft, m2/sq ft, m3/cu yd. Common spellings are read (feet, LF, sqft, ft2, SF, yd3, CY ...). Units
    with no pair (each, hour, kg, lot) are never converted.
- `src/studio/pricing/typedRateUnits.ts` (new): turns a typed imperial line into the metric line to save, and
  formats saved lines for display.
- Price a line with your own rate (`TypedRateForm.tsx`), when imperial is chosen:
  - Choosing a takeoff item in "Start from the takeoff" fills the quantity in feet. Boundary fence 4 m is offered as
    "Boundary fence: 13.12 ft" and fills 13.12336 ft.
  - The unit list starts ft, sq ft, cu yd.
  - The quantity takes a plain number or feet and inches (13' 1 1/2").
  - A line typed per ft, sq ft or cu yd is saved per m, m2 or m3, and the form says so in one line.
  - The takeoff link compares the metric quantity, so a line from the takeoff still "matches".
- Using a price book rate (the review before adding, in `PriceBookPanel.tsx`): a rate per m, m2 or m3 shows per ft,
  sq ft or cu yd, together with the saved figure. Its quantity is typed in that unit and saved metric, and the amount
  is priced from the metric quantity.
- Worksheet lines show "13.12 ft x 13.716 = AUD 180.00" in imperial (the screen uses the multiplication sign; written x here to keep this file ASCII). In metric they show exactly what they showed
  before, "4 m x 45.00 = AUD 180.00".
- A line from the takeoff that has gone out of date ("The takeoff now says ...", "Update to ...") shows the takeoff's
  figures in the chosen unit.
- Draft quote: when imperial is chosen, the section says "The quote lists quantities and rates as saved, in metric
  (m, m2, m3)." The PDF itself is unchanged and stays metric.

Not changed, and not covered by this delivery:
- the price book library tables, which show a supplier's own units as written in its sheet
- the material register / BOM pricing
- the "Added 4 m of Boundary fence at AUD 45 ..." status message, which reads in metric
- the quote PDF and the priced worksheet CSV, which stay metric
- calibration (delivery 3)

## Tests (each figure worked by hand in the test comments)

`src/studio/units.test.ts` (new, registered by the chief at merge) gains 5 tests:
- exact products: 45 per m = 13.716 per ft; 12.34 per m = 3.761232; 100 per m2 = 9.290304 per sq ft; 50 per m3 =
  38.2277428992 per cu yd
- divisions:
  - 13.716 per ft = 45 per m
  - 13 per ft = 42.650919 (13 / 0.3048 = 42.6509186...)
  - 1 per sq ft = 10.76391
  - 1 per cu yd = 1.307951
- round trips over grids of rates:
  - metric -> imperial -> metric gives back the stored rate digit for digit
  - typed imperial -> stored metric -> shown imperial gives back the typed rate at its own precision
- quantities: 4 m = 13.12336 ft -> 4 m; 20 m2 = 215.278208 sq ft -> 20 m2
- unit spellings

`src/studio/pricing/typedRate.test.ts` (registered) gains 4 tests:
- typed lines saved metric with the same amount:
  - 13.12336 ft at 13.716 = 4 m at 45 = AUD 180.00, saved book "Typed rate: Boundary fence (m)"
  - 13' 1 1/2" = 4.0005 m
  - 100 sq ft at 2.5 = 9.290304 m2 at 26.909776
- other units pass through, metric units are honoured, and a bad quantity says to type feet
- worksheet display in both systems
- a source check that the screens save and price the converted figures

Red runs:
- Red before the code: `tests/red-before-code.log`.
- Break A, `tests/red-break-float-rates.log`: rates converted in floating point. 45 x 0.3048 gives
  13.716000000000001, and 2 tests in units.test.ts go red.
- Break B, `tests/red-break-unconverted-line.log`: the form saves the line as typed, per ft. The wiring test goes red.

Gates, `tests/gates.log`, at af6659865:
- run-src-tests: 5099 tests, 5098 pass, 0 fail, 1 skipped. units.test.ts was added to the manifest in the working tree
  only for this run, then restored.
- tsc: clean
- build: passes
- planning suites: 34 of 34

## Browser journey

`browser/units-estimate.mjs` runs headless installed Chrome at 1280x800 and 834x1112 with a fresh profile, the real
file chooser, mouse picks on the drawing, and real clicks and typing.

1. Measure the 4 m line as Run 01, add "Boundary fence" and assign the run.
2. Settings > Units > Imperial.
3. Price a line with your own rate: the takeoff offers "Boundary fence: 13.12 ft". Choosing it fills 13.12336 ft.
   Type 13.716 per ft, tax extra, then Add.
   - The worksheet shows "13.12 ft x 13.716 = AUD 180.00" and still matches the takeoff.
   - Saved: 4, m, 45, 180.00.
4. A second line: Slab, 100 sq ft at 2.50.
   - Shown: "100.00 sq ft x 2.50 = AUD 250.00".
   - Saved: 9.290304 m2 at 26.909776, AUD 250.00.
5. The draft quote section says the quote stays metric. The downloaded PDF, read back with pdfjs, has
   "Boundary fence 4 m 45.00 AUD 180.00" and "Slab 9.290304 m2 26.909776 AUD 250.00".
6. Back to Metric: "4 m x 45.00 = AUD 180.00".

Runs:
- Green: `browser/units-estimate.json`, PASS at both sizes, no browser errors. 6 captures per size and both PDFs. I
  read every capture.
- Red with break B: `browser/units-estimate-red-unconverted-line.json`, RED-AS-EXPECTED at both sizes. The line was
  saved as "Boundary fence (ft)" at 13.12336 x 13.716 and lost its takeoff link. I read the failing capture
  (02-fence-line-imperial) at both sizes.

## Rows this expires (proof-expiry --register)

- PriceBookPanel.tsx expires 10 E rows: E-01, E-02, E-03, E-04, E-05, E-07, E-10, E-11, E-12, E-13. The chief
  re-pins these.
- The 8 rows delivery 1 expires (T-01, T-03, T-09, T-10, T-11, T-13, Z-13, D-02) were re-run on this combined code.
  All PASS at both sizes, in `proof/growth/2026-10-29-ux-units-estimate-reprove-<row>/`. T-09 tablet logged the
  intermittent ERR_FILE_NOT_FOUND once; that attempt is kept.

## Proposed register wording (U-11, append to delivery 1)

"Estimate 2026-10-29 (w-services): with imperial chosen, typed lines take quantities and rates per ft, sq ft or cu yd
(feet-inches too), and takeoff items are offered in feet. A price book rate per m, m2 or m3 is shown per the imperial
unit and its quantity typed in it. Worksheet lines read per the imperial unit. Everything saved stays metric:
- quantities in m, m2 or m3
- rates per m, m2 or m3, converted with exact decimal arithmetic (per m = per ft / 0.3048, rounded to 6 decimals only
  when the division does not end)
- the takeoff link and the amount unchanged
A stored rate shown in imperial and read back is the same digit for digit. The quote stays metric and says so. Green at
both sizes; red when the form saves unconverted. Code commit f247f3d24. Proof:
proof/growth/2026-10-29-ux-units-estimate/README.md.
Remaining: calibration (delivery 3); library tables keep supplier units; BOM pricing; the quote and CSV stay metric."
