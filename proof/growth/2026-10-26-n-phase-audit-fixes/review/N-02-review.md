# N-02 row review: phase balance follow-up

## Requirement and current state

Acceptance: "Diversity and connected demand reconcile checked inputs." The register state is partial and unticked. Current evidence demonstrates the user-sourced threshold and an imbalance sentence at desktop 1280x800 and tablet 834x1112. It does not show all phase-balance columns in the narrow central worksheet without horizontal scrolling.

## Baseline examined

- Review baseline: integration tip 755321c43ab97066ba34bc6c67efeb4cb29aa269; electrical code is unchanged from merge 0c85c878.
- Code read: ElectricalDraftResult.tsx, loadSchedule.ts, electricalForm.ts, electricalIssueText.ts, industryDrafts.css, and the existing load-schedule and form tests.
- Executed baseline: node scripts/run-src-tests.mjs; 12 batches, 4127 tests, 4126 passed, 0 failed, 1 skipped. Output: review/N-07-N-02-baseline-tests.log.
- Independent browser re-walk: proof/growth/2026-10-24-chrome-checklist/RESULTS.md, Re-walk 25, desktop 1280x800 and tablet 834x1112. Screens elec-3-loadtable-left-desktop.png, elec-3-loadtable-right-desktop.png and elec-3-loadtable-left-tablet.png show the current scroller.

## Finding

ElectricalDraftResult renders one 1120 px phase table inside a 496 px desktop worksheet column and a 726 px tablet column. The initial view exposes only the first columns; imbalance and threshold fields are offscreen at desktop and the threshold heading is cut at the tablet edge. The caption is inside the scroller. The finding sentence appears after the table, so important context requires scrolling past the wide table.

## Review decision and boundary

Keep N-02 partial and unticked. Present per-board connected load, phase totals, imbalance, threshold source and threshold result in a responsive layout that exposes every value without sideways scrolling. Preserve the existing arithmetic, Unknown behavior and user-entered threshold source. This does not add a diversity rule, wiring standard, independent calculation or qualified electrical review.
