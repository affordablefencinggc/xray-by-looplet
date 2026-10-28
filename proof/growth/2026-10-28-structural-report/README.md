# S-14 structural calculation record and check signature (w-services, 2026-10-28)

Branch `feature/services-structural-report` in `C:\repos\xray-engine-w-services`, branched from
integration 6bdf2f33 (independent of the other branches). Code commit: `6c69464d1`.

## What was missing (measured at 6bdf2f33)

S-14 "Inputs, equations, units, solver version and reviewer are retained": the structural
worksheet computed member and bar schedules, load combinations and model connectivity, but kept
no record of the equations or units behind a result, no version, and no reviewer.

## What changed

- `structuralReport.ts` (new): for each check that ran, a record of the inputs as entered with
  their sources, the equations and units that check uses, the worksheet version
  (`x-ray-structural-worksheet-1 (2026-10-28)`) and the check's own ruleset version (for example
  `structural-member-schedule-v1`), and the results. A check (typed name and date, not a sign-in)
  is recorded against a fingerprint (FNV-1a, 64 bit, a change detector, not a security seal) of
  every input; any later change puts it out of date and undoing the change restores it. The
  record downloads as a plain ASCII text report.
- `structuralForm.ts`: an optional `review` field (earlier drafts still open).
- `StructuralCalculationRecord.tsx` (new), `StructuralDraftPanel.tsx`: a Calculation record
  section under a calculated result (versions, equations, units, check status, Download
  calculation report) and a Check record box (Checked by, Check date, Record check).
- Tests: 3 new in `structuralForm.test.ts` (registered). No new test file.

## Evidence

- `tests/red-before-code.log`: the new tests red at 6bdf2f33 (the module did not exist).
- `tests/red-fix-broken.log`: at 6c69464d1, a fingerprint that ignores the inputs turns the
  review test red; restored.
- `browser/structural-report.mjs`, `.json`, `runs/`, `tests/browser-green.log`: green at 1280x800
  and 834x1112, 6 checks and 4 captures per viewport plus the downloaded report, 0 browser errors.
  UC 23.4 kg/m, M1 3.2 m, M2 4.8 m: the record shows the worksheet version, "Member schedule
  (ruleset structural-member-schedule-v1)", the three equations and the units, and "Not
  checked."; a typed check gives "Checked by QA Checker (typed, not verified) on 2026-10-28,
  against these exact inputs."; M2 at 4.9 m gives "Check out of date ... Check again."; back to
  4.8 m it is checked again; the downloaded report (`runs/*/structural-calculation-record.txt`)
  holds the inputs with sources, equations, units, versions, results and the checker; after a
  reload the check record is still there.
- `tests/browser-red.log`, `runs-red/`: with the fingerprint ignoring the inputs the journey goes
  red at both sizes; the capture shows M2 at 4.9 m (8.1 m, 189.54 kg) still "Checked by".
- `tests/gates.log`.

All 8 green captures, the desktop report file and the decisive red capture at each size were
opened and read.

## Limits (the row stays partial)

- The "solver" is the worksheet's own draft arithmetic (schedules, combinations, connectivity);
  there is no structural analysis solver, so the version recorded is the worksheet's and each
  check's ruleset, not an analysis engine's.
- The checker is a typed name, not a signed-in, qualified person (owner question 6 default).
- Remaining boundary: no analysis solver exists to record, and the check is not a signed
  identity.
- Wording seen, not changed: "1 results" in the record summary, and the downloaded report says
  "Reviewed by" where the screen says "Checked by".
- Files that rows S-02, S-03 and S-13 cite changed here (`structuralForm.ts`,
  `StructuralDraftPanel.tsx`), by adding the optional review field and the record below the
  result; those rows' journeys were not re-run in this package.
- No standard encoded, qualified review outstanding, not a compliance tool. Jev review pending.
