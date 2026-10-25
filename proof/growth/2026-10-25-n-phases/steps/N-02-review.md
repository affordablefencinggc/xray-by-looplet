# N-02 review - electrical load schedules

## Requirement

Acceptance: "Diversity and connected demand reconcile checked inputs."

## Review baseline

- Branch: `feature/electrical-phases`.
- Baseline commit: `ceefa8ad2e2aac772324a3aab9861e3401f82d6d` (N-07 H2 pin, on top of H0/H1).
- Checklist state at review: partial and unticked. No state movement is made in this review commit.

## Findings

- `src/studio/industries/electrical/loadSchedule.ts` sums connected load per board and across the schedule, checks optional declared board totals, and calculates demand only when every load on a board has a supplied diversity factor. A missing factor leaves that board demand and total demand unknown, never zero.
- Diversity factors and load values require a source reference, but the worksheet does not verify that the cited input is an independently checked calculation. The result stays `draft-unverified` and is not eligible for a verified quote.
- Circuit phase is now stored by N-07, but this baseline does not use phase to compute a phase-by-phase load balance. No diversity rule or wiring standard is encoded, and no schedule is read from a drawing.
- The existing `loadSchedule.test.ts`, `loadScheduleImport.test.ts`, `electricalForm.test.ts` and `circuitBoardJoin.test.ts` pass: 65 tests, 0 failures. The tests cover connected totals, supplied diversity factors, unknown demand when a factor is absent, declared total mismatches, duplicate circuits, invalid operands and imported source lines.
- This row remains partial. The next H0 may add a stated-phase balance for schedule inputs, but that cannot establish that the inputs are independently checked or that a standard-based diversity method was followed.

## Limits

This review uses synthetic unit fixtures and existing code only. No new browser run, production build, native test, hardware test or qualified electrical review is claimed. Jev review is pending.
