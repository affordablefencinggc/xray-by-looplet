# H-03 computed airflow velocity and pressure loss against a checked design calculation (w-services, 2026-10-28)

Branch `feature/services-hvac-design-check` in `C:\repos\xray-engine-w-services`, on top of
`feature/services-hvac-topology` (508e9b48). Code commit: `d25fb083`.

## What was missing (measured at 508e9b48)

H-03 "Known network matches checked design calculation": the HVAC worksheet computed each run's
velocity and its Darcy straight-run loss from cited density and friction factor, but nothing
compared those figures with a checked design calculation.

## What changed

- `hvacNetwork.ts`: each run may carry a checked calculation's velocity (m/s) and straight-run
  loss (Pa), the tolerance the designer allows (%) and the calculation's reference.
- `hvacPressureLoss.ts`: `designChecks` per checked run. Difference = |computed - checked| /
  checked; equal to the tolerance is within it (1e-9 per cent allowance for binary rounding).
  Each figure reads matches, differs (reported as `differs-from-checked-calculation` with the
  percentage) or not comparable (computed figure unknown, or no tolerance or reference); never a
  match by default. A run reads matches, differs or incomplete.
- `hvacSchedules.ts`: the comparison in the sealed package's CSV and PDF; the issues with the rest.
- `HvacPressureLossPanel.tsx`, `HvacCoordinationPanel.tsx`: the four inputs per run under Pressure
  loss inputs, and an "Against the checked design calculation" table.
- Tests: 4 new in `hvacPressureLoss.test.ts` (registered).

## Evidence

- `tests/red-before-code.log`: 4 new tests red at 508e9b48.
- `tests/red-fix-broken.log`: at d25fb083, treating every difference as within the tolerance turns
  2 tests red; restored.
- `browser/hvac-design-check.mjs`, `.json`, `runs/`, `tests/browser-green.log`: green at 1280x800
  and 834x1112, 4 checks and 5 captures per viewport, 0 browser errors. Sample network with S-2 at
  400x300; S-1 900 L/s, 400x300, 4 m, 1.2 kg/m3, Darcy f 0.02 computes 7.500 m/s and 7.875 Pa.
  Checked 7.5 m/s and 7.875 Pa within 1%: both Matches, 0%. Checked loss 7 Pa: Differs, 12.5%,
  with "computed straight-run loss 7.875 Pa differs from the checked 7 Pa by 12.5%, outside the 1%
  tolerance". Tolerance cleared: Not stated, Not comparable. Restored and reloaded: Matches.
- `tests/browser-red.log`, `runs-red/`: with every difference treated as within tolerance the
  journey goes red at both sizes; the capture shows "12.5%, Matches".
- `tests/gates.log`.

All 10 green captures and the decisive red capture at each size were opened and read.

## Limits (the row stays partial)

- The comparison is per run (velocity and straight-run loss). The worksheet still does not sum
  losses along an index path, balance branches or compare a fan or system total, so "the known
  network matches the checked calculation" is shown run by run, not for the system total.
- Computed losses rest on the designer's cited density and Darcy friction factor; no friction
  chart or roughness is encoded.
- Remaining boundary: no index-path or system total is computed or compared, only per-run figures.
- No standard encoded, qualified review outstanding, not a compliance tool. Jev review pending.
