# T-07 follow-up - wall junction overlap no longer depends on generated ids

This closes the open defect recorded on the T-07 register row and in
`proof/growth/2026-10-22-t07-assembly-breakdown/steps/T-07.md`: per-wall areas of the same
design differed between loads because wall junction overlap went to the wall that sorted
first by its generated id.

## H0: code and tests (`7a5907f5`)

`fix(t07): order wall junction overlap by plan position so per-wall areas do not depend on
generated ids`.

- `src/studio/architect/geometry.ts`: `wallSolids` now orders walls with `compareWallsByPlan`
  instead of by `id`. The key is the wall's end points (the lower end first, so a wall and
  its reverse sort alike), then thickness and height. Walls identical on all of these keep
  their authored order because the sort is stable. No generated id takes part.
- `src/studio/architect/assemblyBreakdown.test.ts`: a new test builds the demonstration 26
  times, each with fresh generated ids, and requires identical per-wall net areas to nine
  decimals and an unchanged total.

Guard check (`h0-ordering/mutation.log`): with the old ordering by id restored, the new test
fails (3 pass, 1 fail); with the fix it passes (`h0-ordering/after-fix.log`, 4/4). Gates:
`h0-ordering/typecheck.log` (`npx tsc --noEmit`, exit 0) and `h0-ordering/src-tests.log` (the
full `node scripts/run-src-tests.mjs`, exit 0), which covers every architect suite that
reads wall solids (drawing, alteration schedules, retained openings, revision delta, sheets).

## Browser re-take

`browser/t07-deterministic-walls.mjs` is the T-07 harness with one added assertion: the net
area of every breakdown line must equal fixed figures, exactly, on every load. Wall 1
21.075, Wall 2 16.335, Wall 3 20.115, Wall 4 16.335, Wall 5 13.941, slab 54.000, roof
covering 73.938, fascia 4.704 and gutter 10.343 m2. The figures are regression pins taken
from the fixed code, and the two viewport runs, which load the demonstration separately
with different generated ids, must also agree with each other. Result in
`browser/t07-deterministic-walls.json`: source commit `7a5907f5`, 2 runs of 3 checks and 3
captures, zero browser errors; the log ends "T-07 deterministic-walls acceptance passed at
desktop-1280x800 and tablet-834x1112." Before the fix the same two loads gave Wall 1 21.009
and 21.075 m2 and Wall 3 20.049 and 20.115 m2 (the earlier T-07 captures).

All 6 captures were inspected. Both viewports now show Wall 1 21.075 m2, Wall 3 20.115 m2,
the same 22.129 m2 to order after declaring 5% waste, the same 17 unresolved after
declaring, and the declaration after reload.

## Regression re-runs

The T-03 and T-04 harnesses quote source-plan areas, not architect wall solids, but were
re-run on `7a5907f5` as asked. Copies run from `proof/growth/2026-10-22-t07-regression-t03/`
and `proof/growth/2026-10-22-t07-regression-t04/` so the committed T-03 and T-04 proof is
not overwritten. Both pass at desktop-1280x800 and tablet-834x1112 with zero browser errors
(`browser/rerun.log` and the JSON in each folder). These re-runs are assertion-only: their
captures were not individually inspected. No other proof harness reads wall solids.

## Limits

- Walls identical in end points, thickness and height keep their authored order, so a
  design that stores two such walls in a different order could still attribute a shared
  corner differently; this is not a sort on generated ids.
- A design saved before this change may show different per-wall areas after it, because the
  corner owner can change; totals are unchanged.
- Development browser only; no production, native, mobile or hardware claim.
- Jev review pending; no Jev approval is claimed.
