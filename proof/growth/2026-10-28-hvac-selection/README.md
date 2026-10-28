# H-05 equipment selection reconciled with the specified duty (w-services, 2026-10-28)

Branch `feature/services-hvac-selection` in `C:\repos\xray-engine-w-services`, branched from
`feature/services-hvac-clearance-commissioning` (a6d599b7), because it edits the same HVAC files.
Code commits: `d5fa9f84` (engine, tests, screen) and `59d5bcb2` (layout: the group spans the
full row at desktop).

## What was missing (measured at a6d599b7)

H-05 "Selected duty reconciles specified performance and source data": equipment carried a
design flow and nothing else. No selected unit, no rating and no source document could be
recorded, so nothing could be reconciled.

## What changed

- `hvacNetwork.ts`: each node may state a specified pressure, cooling and heating, and a
  selected unit: manufacturer, model, selection source reference, rated flow, pressure,
  cooling and heating. All optional; blank means not stated.
- `hvacSchedules.ts`: `selections` for every equipment item and pump. Each specified duty (the
  design flow, and pressure, cooling, heating where specified) is reconciled with the rating:
  meets (with its margin), short (with the shortfall, and a `selection-short` issue) or rating
  not stated. A unit is reconciled only if every specified duty is met; short if any is short;
  incomplete if any rating is missing. Ratings with no source reference are not used and are
  reported (`selection-unsourced`). Equipment with no unit selected reads "No selection". The
  selection is in the sealed package (tamper-checked), its CSV and its PDF.
- The HVAC CSV formula guard no longer prefixes a finite number, so a negative margin stays a
  number; text starting with = + - @ is still guarded.
- `HvacCoordinationPanel.tsx`: a "Specified duty and selected unit" group on each equipment
  item and pump, and an "Equipment selection against the specified duty" table.
- Tests: 5 new in `hvacSchedules.test.ts` (registered file).

## Evidence

- `tests/red-before-code.log`: 5 new tests red at a6d599b7.
- `tests/red-fix-broken.log`: at d5fa9f84, treating a low rating as meeting the duty turns 2
  tests red; restored.
- `browser/hvac-selection.mjs`, `browser/hvac-selection.json`, `runs/`: green at 1280x800 and
  834x1112 on 59d5bcb2, 4 checks and 4 captures per viewport, 0 browser errors. AHU-1 (design
  900 L/s) reads No selection; with 10 kW cooling specified and QA Synthetic Air AHU-100 from
  "QA synthetic selection sheet, revision A" rated 950 L/s and 8 kW: flow Meets +5.6%, cooling
  Short -20% with "selection-short ... 8 kW cooling against 10 kW specified (20% short)"; rated
  12 kW: cooling Meets +20%, AHU-1 reconciled; source cleared: both ratings Not stated, Rating
  not stated, No source, "selection-unsourced".
- `tests/browser-red.log`, `runs-red/`: with the shortfall check broken the journey goes red at
  both sizes; the capture shows cooling "-20%, Meets".
- `tests/gates.log`.

All 8 green captures and both red result captures were opened and read. The first desktop run
showed the selection fields cramped in one grid column; fixed in 59d5bcb2 and re-run.

## Limits (the row stays partial)

- Ratings are typed from a cited document; no manufacturer data, catalogue or selection
  software is read, and no rating is checked against the source document itself.
- Ratings are compared at face value: no correction for the conditions they were rated at
  (entering air, altitude, fan speed) and no part-load or duty-point curve.
- Remaining boundary: the rated performance is not read from or checked against the source
  data, only cited, and rating conditions are not reconciled.
- No standard encoded, qualified review outstanding, not a compliance tool. Jev review pending.
