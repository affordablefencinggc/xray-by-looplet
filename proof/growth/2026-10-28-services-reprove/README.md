# Plumbing honesty pass: H-07 and H-08 unit fix, six-row re-run (w-services, 2026-10-28)

Branch `feature/services-reprove-plumbing` in `C:\repos\xray-engine-w-services`.
Code commit: `d79c0bca` (fix(plumbing): roof flow and reference head loss were 1000 times wrong).
Integration merged in: c4aec021 (da3e52c7) and 6bdf2f33 (0f511f61). No plumbing file differs
between d79c0bca and the branch tip.

## What was wrong (measured on 8f89bede)

- H-08: `roofCatchment.ts` and `outletCapacity.ts` computed flow as area (m2) x intensity
  (mm/h) / 3600 and labelled it m3/s. m2 x mm/h is litres per hour, so that figure is L/s.
  120 m2 at 45 mm/h showed "1.5 m3/s"; the true figure is 0.0015 m3/s (1.5 L/s). An outlet
  capacity stated in m3/s was compared against a flow 1000 times too large (the old browser
  showed 150000 per cent utilisation for a 0.001 m3/s outlet; see runs-red).
- H-07: `referenceCase.ts` turned a pressure drop in kPa into a head loss by dividing by
  density x gravity without turning kPa into Pa. 9.81 kPa of water showed 0.001 m; the true
  figure is 1 m. `referenceCase.test.ts` pinned the wrong value (58.86 kPa -> 0.006 m).
- The original browser harness asserted "1.5" anywhere in the tables and only the flow
  difference of the reference case, so it never saw either error.

## What changed

- Flow = area x intensity / 3,600,000 (m3/s), with the formula text saying why; outlet and
  total flows are taken from summed areas. Head loss = kPa x 1000 / (density x g).
- The stated unit stays m3/s. Saved drafts store only inputs and a "calculated" flag; the
  result is recomputed from the inputs on every render (PlumbingDraftPanel.tsx line 43). So an
  outlet capacity typed before the fix keeps its number and its m3/s meaning, and the flow
  compared with it is now the true one: a draft saved earlier shows the corrected flow and
  utilisation as soon as it is opened, with no migration. Anyone who typed a capacity in L/s
  to match the old wrong flow display will now see that outlet at a thousandth of the
  utilisation it showed; that cannot be told apart from a correct entry, so it is stated here.
- New physical-anchor tests: 100 m2 at 36 mm/h is 0.001 m3/s (roofCatchment, outletCapacity);
  9.81 kPa and 98.1 kPa of water are 1 m and 10 m of head (referenceCase). Old expectations
  that pinned the wrong figures corrected in roofCatchment, outletCapacity, referenceCase,
  plumbingForm, PlumbingDraftPanel and assistantTool tests. No new test file.

## Evidence

- `tests/red-before-fix.log`: the three anchor tests red on the old code.
- `tests/red-fix-broken.log`: the fix broken on purpose after d79c0bca (constants back to
  3600 and 1): roofCatchment 2 red, outletCapacity 8 red, referenceCase 8 red; restored.
- `browser/plumbing-worksheet.mjs`, `plumbing-services.mjs`, `plumbing-consistency.mjs`:
  copies of the 2026-10-22 harnesses with the pointer-lock guard, an --expect-red mode,
  corrected assertions (catchment row 0.0015; outlet row 0.0015 / 0.001 / 150; reference
  row computed head loss 1 m, within tolerance, no head-differs issue) and captures centred on
  each claimed cell. `browser/run-all.sh` runs green and both red variants.
- `tests/browser-green.log`, `browser/plumbing-*.json`, `runs/`: green on the committed tree
  at both 1280x800 and 834x1112, 0 browser errors, 14 captures per viewport.
- `tests/browser-red-old-arithmetic.log`, `runs-red/*-red-old-arithmetic.png`: the old
  arithmetic in the working tree turns both journeys red at both sizes ("the catchment flow
  must be 0.0015 m3/s"; outlet row 1.5 / 0.001 / 150000).
- `tests/browser-red-head-only.log`, `runs-red/*-red-head-only.png`: only the kPa factor
  removed; the services journey goes red at both sizes on "computed head loss ... must read
  1 m: '0.001' !== '1'".
- `tests/gates.log`: gate results on the branch tip.

Every capture was opened and read. What they show: pipe schedule Copper 22, 10.01 m total, 11
ordered, fittings and insulation Unknown; branch demand Unknown; DR-1 fall 0.5, 1 in 60,
within; RC-1 120 m2 at 0.0015 m3/s; AP-1 LPG on natural gas, Matches service No,
gas-type-mismatch; CN-1 chilled water on heating water, fluid-mismatch; reference RC-1
computed head loss 1, case 1, difference 0, within Yes, flow differs 16.67 per cent; OUT-2
0.0015 into 0.001, 150, not within, outlet-over-capacity; PR-2 bare 30, insulation 12, 10
supports against designed 11, support-count-disagrees; riser R1 cold water BR-1 N-R1 22 mm,
12 m insulation, F1, PR-1, run-diameter-disagrees 22 vs 15. After a reload the section
reopened on plumbing by itself and PR-1 and the result were restored.

## Harness drift found (not a product fault)

Since 96db0435 the industry worksheet section reopens on the last worksheet after a reload.
The 2026-10-22 harness clicked the summary unconditionally and so closed it, timing out. The
re-proof opens the section only if it is closed and records the reopened state.

## Limits

- Draft arithmetic over entered operands; no standard encoded, qualified review outstanding,
  not a compliance tool. No rainfall data, design storm, pump curve or friction table.
- The "inputs" captures (services-01, consistency-01) show only the top of the form; the
  entered values are in the harness source and the evidence JSON, not in those pictures.
- The H-13 pipe-length column is off to the right of the riser table at desktop (the "more
  columns" cue shows); it is read from the DOM and visible at tablet.
- Raw floating-point figures are shown unrounded (4.166666666666667 m3/h, 16.666666666666664
  per cent). Readability, not correctness; reported, not changed.
- Dev server on port 8131 (8126 was held by w-lifecycle's server).
