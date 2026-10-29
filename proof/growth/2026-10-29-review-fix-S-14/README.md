# S-14 review fix: the record shows a mass case's conversion into kN (w-services, 2026-10-29)

Codex A's independent review (C:\repos\xray-coordination\review-2026-10-29\codex-t2.md, finding 4, medium): the structural calculation
record said a mass case's value is mass x gravity "in N", while the worksheet converts it to kN (`loadCombinations.ts` divides by 1000 and
requires the unit kN for a mass case), so the record did not explain the kN value it reports.

Base: integration 0c23bdb0, branch `feature/services-review-fixes`.

## Code (commit ecacce736)

- `src/studio/industries/structural/structuralReport.ts`:
  - equation: "a mass case's value (kN) = mass (kg) x gravity (m/s2) / 1000 (mass x gravity is in N; 1 kN = 1000 N)";
  - units: "a mass case: kN (mass x gravity in N, divided by 1000)";
  - each mass case's input line shows the working, e.g. "Case M1 (Plant mass): mass 1000 kg x gravity 9.81 m/s2 = 9810 N = 9.81 kN". The
    N and kN figures are exact: mass and gravity are whole thousandths (the worksheet allows at most three decimals), so their product is an
    integer in millionths of a newton, written as a decimal without floating point; the same integers `loadCombinations.ts` sums.
- Test (in the registered `src/studio/industries/structural/structuralForm.test.ts`): the review's input (1000 kg, 9.81 m/s2, kN, factor 1)
  gives the equation, the unit line, "= 9810 N = 9.81 kN" and the result "C1: 9.81 kN"; no equation leaves a mass case "in N"; 0.001 kg x
  0.001 m/s2 reads "= 0.000001 N = 0.000000001 kN"; a magnitude case is unchanged ("Case DL (Dead load): 10 kN").
  - `tests/red-before-code.log`: red on today's code.
  - `tests/red-fix-broken.diff` / `.log`: the kN figure written in N (no division): red.
  - `tests/green.log`: 29 of 29.

## Browser re-run (browser/structural-report.mjs)

A copy of proof/growth/2026-10-28-structural-report/browser/structural-report.mjs with a mass load case added through the worksheet: case
M1 "Plant mass", unit kN, 1000 kg at a supplied 9.81 m/s2, in combination C1 at factor 1. The record on screen must state the division by
1000 into kN and no "in N" equation; the downloaded report must show "Case M1 (Plant mass): mass 1000 kg x gravity 9.81 m/s2 = 9810 N =
9.81 kN [QA synthetic plant schedule]", "Combination C1: case M1 x factor 1 [QA synthetic basis]" and "C1: 9.81 kN". Everything else is
unchanged (member schedule, check recorded, out of date on a change, back on undo, report download, reload).

- Green at code commit ecacce736, clean source tree: `browser/structural-report.json`, `tests/browser-green.log`. PASS at desktop 1280x800
  and tablet 834x1112, no browser errors. The downloaded reports are `runs/*/structural-calculation-record.txt` (read: lines 24 to 38 hold
  the load combinations record). Hand check: 1000 kg x 9.81 m/s2 = 9810 N = 9.81 kN; x 1 = 9.81 kN.
- Expected red with the fix broken (the kN figure written as the N figure): `browser/structural-report-red.json`, `tests/browser-red.log`,
  RED-AS-EXPECTED at both sizes; `runs-red/*/structural-calculation-record.txt` line 27 reads "= 9810 N = 9810 kN".
- Captures read: all ten in `runs/` (report-01b at both sizes shows the record's new equation and unit line) and both downloaded reports.
- Gates: `proof/growth/2026-10-29-review-fix-H-04/tests/gates.log` (shared).

## Proposed register wording (S-14)

Add to the S-14 row (state unchanged, partial): "Review fix 2026-10-29 (Codex A finding 4): the record states how a mass case becomes the kN
it reports (mass x gravity in N, divided by 1000) and each mass case's report line shows the working exactly (1000 kg x 9.81 m/s2 = 9810 N
= 9.81 kN). Re-run at desktop 1280x800 and tablet 834x1112 with a mass load case, red when the kN figure is written in N. Code commit
`ecacce736`. Proof: `proof/growth/2026-10-29-review-fix-S-14/README.md`."
