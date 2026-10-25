# N-07 row review: phases and equipment follow-up

## Requirement and current state

Acceptance: "Ways, phases and equipment reconcile connected circuits." The register state is partial and unticked. Existing H0/H1/H2 evidence covers phase and equipment import, used/spare ways, one stated-phase mismatch, persistence and horizontal scrolling. It does not demonstrate the new unknown-phase and repeated-paste cases from the latest independent walk.

## Baseline examined

- Review baseline: integration tip 755321c43ab97066ba34bc6c67efeb4cb29aa269; electrical code is unchanged from merge 0c85c878.
- The saved c7666e09 H0 is an earlier duplicate of the phase/equipment implementation; current integration already has H0 e70bbc0d and committed H1/H2 evidence. This follow-up starts from current integration and does not reuse the saved H0.
- Code read: circuitBoardJoin.ts, ElectricalDraftResult.tsx, LoadScheduleImportBox.tsx, loadScheduleImport.ts, csvTable.ts, and their existing tests.
- Executed baseline: node scripts/run-src-tests.mjs; 12 batches, 4127 tests, 4126 passed, 0 failed, 1 skipped. Output: review/N-07-N-02-baseline-tests.log.
- Independent browser re-walk: proof/growth/2026-10-24-chrome-checklist/RESULTS.md, Re-walk 25, captured on desktop 1280x800 and tablet 834x1112. I inspected the phase table and unknown-way screenshots listed there.

## Findings

1. joinCircuitsToBoards sets phaseReconciled to null when a circuit or assigned way phase is not stated. ElectricalDraftResult renders only the separate consistent flag, so the headline says the schedules name the same circuits on the same boards and issueList says no issues. A 3-phase circuit assigned to a way with phase not stated follows the same branch and produces no visible finding.
2. LoadScheduleImportBox sends the same fallback name "pasted CSV" every time. The importer stores that name in each file-and-line source key and refuses a second paste with the same name, even when the pasted contents describe different circuits.
3. The phase/equipment and board schedule tables have fixed minimum widths. In the independent walk the worksheet column was 496 px at desktop and 726 px on tablet. The phase table's 1120 px width puts imbalance and threshold details beyond the initial view; the way table scrolls and its caption leaves the viewport when scrolled. This is a readability problem inside the worksheet, not a page-width overflow.

## Review decision and boundary

Keep N-07 partial and unticked. The follow-up should make uncheckable phases explicit, assign distinct source names to separate pasted CSVs, and keep all phase/equipment values readable at the two supported viewports. It does not select equipment, extract a schedule from drawings, encode a wiring rule or standard, or provide a qualified review.
