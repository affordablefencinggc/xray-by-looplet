# H-04 heating and sensible cooling loads from cited weather and zone inputs, against a benchmark (w-services, 2026-10-28)

Branch `feature/services-hvac-loads` in `C:\repos\xray-engine-w-services`, on top of
`feature/services-hvac-design-check` (55287603). Code commits: `e4d48c09` (engine, form, screen)
and `f277016c` (the load tables scroll instead of breaking figures mid-word at desktop).

## What was missing (measured at 55287603)

H-04 "Zone assumptions and weather input reproduce benchmark results": there was no load
calculation of any kind in the app.

## What changed

- `hvacLoads.ts` (new): per zone, UA = sum of area x U-value; heating = (UA + air heat capacity x
  ventilation) x (winter indoor - winter outdoor); sensible cooling = (UA + air heat capacity x
  ventilation) x (summer outdoor - summer indoor) + internal gains + solar gains. Every operand
  is typed and cited: the weather input (winter and summer outdoor design temperatures), the air
  heat capacity (J per litre per K), indoor design temperatures, element areas and U-values,
  ventilation and gains. A winter design temperature not below indoor gives no heating load and
  says so. Each zone can carry a cited benchmark heating and cooling load with a tolerance:
  matches, differs (reported with the percentage) or not comparable.
- `ductForm.ts`: the load inputs are an optional part of the HVAC draft (earlier drafts still open).
- `HvacLoadsPanel.tsx` (new), `HvacDraftPanel.tsx`: a Heating and cooling loads section on the HVAC
  worksheet with its own Calculate button; the result disappears on any edit.
- Tests: 4 new in `ductForm.test.ts` (registered). No new test file.

## Evidence

- `tests/red-before-code.log`: the new tests red at 55287603 (the module did not exist).
- `tests/red-fix-broken.log`: at e4d48c09, leaving ventilation out of the heating load turns 3
  tests red; restored.
- `browser/hvac-loads.mjs`, `.json`, `runs/`, `tests/browser-green.log`: green at 1280x800 and
  834x1112 on f277016c, 4 checks and 5 captures per viewport, 0 browser errors. Weather 1 C / 34 C,
  1.2 J/(L.K); Z1 21 C / 24 C, wall 50 m2 U 0.5, window 10 m2 U 3, roof 60 m2 U 0.25 (UA 70 W/K),
  30 L/s, 500 W internal, 400 W solar: heating 20 K, 1400 + 720 = 2120 W; cooling 10 K,
  700 + 360 + 900 = 1960 W. Against a cited 2100 W / 1800 W within 2%: heating Matches 0.95%,
  cooling Differs 8.89% with the sentence. A 22 C winter design temperature: heating None and
  "no heating load to work out", heating benchmark Not comparable. After a reload the inputs come
  back and give the same row.
- `tests/browser-red.log`, `runs-red/`: with ventilation left out of the heating load the journey
  goes red at both sizes; the capture shows ventilation 0, heating 1400 W, and the benchmark
  itself reporting heating 33.33% off.
- `tests/gates.log`.

All 10 green captures of the final run and the decisive red capture at each size were opened
and read. The first run's desktop capture showed the zone table breaking figures mid-word
("196 / 0"); fixed in f277016c and re-run.

## Limits (the row stays partial)

- Steady-state sensible only: no latent load, no solar geometry or shading (solar gain is a typed
  figure), no thermal mass or time lag, no infiltration model, no part-load or diversity.
- The weather input is two typed design temperatures, not a weather file or climate data set.
- The benchmark is a figure the designer cites; no published benchmark suite (for example a
  standard test method's cases) is encoded or run.
- Remaining boundary: no published benchmark suite is reproduced and the method is steady-state
  sensible only, so "reproduce benchmark results" holds only for benchmarks of that same method.
- No standard encoded, qualified review outstanding, not a compliance tool. Jev review pending.
