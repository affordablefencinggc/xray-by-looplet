# SC-01r — Filter-aware audit crosswalk references

**State:** Complete for this bounded navigation slice. The wider audit-to-A–Z program remains open. No A–Z requirement state or checkbox changed.

## Change

Audit crosswalk links now use the same filter-aware navigation handler as industry workflow links. When a category or assessment-state filter hides a referenced row, following the crosswalk link clears that conflicting filter, opens the exact A–Z row, updates the URL fragment, and records `industryCoverageReference` in history state. The selected industry profile remains selected. The generator and generated report are both updated, and a source test guards the handler selector.

This is navigation behavior only. It does not change the crosswalk mapping, implement any mapped feature, or certify its implementation.

## Verification

- Source checkpoint: `1784418370579bbb95f312b07d05e65b84d3d7c3` (`checkpoint: audit-crosswalk-reference-navigation-20261020`).
- Focused report/crosswalk checks: 21 passed, 0 failed, 0 skipped. Output: `sc-01r-current-head-r6-postcommit/focused-checks.log`.
- Audit reference lock: 110 checked, 0 mismatches. The local verifier's result is in the same log; the audit document itself is not copied here or sent for review.
- Fast CDP post-commit browser journey: 34/34 operations passed against the source commit above, with 0 browser errors and 0 cleanup errors. Machine report and run binding: `sc-01r-current-head-r6-postcommit/browser-results.json` and `sc-01r-current-head-r6-postcommit/run-binding.json`.
- The journey hides D-09 with category A while IND-39 is selected, follows AF-06's reference, and verifies the category clears while the industry profile remains selected and the exact target appears. It separately hides D-09 with the not-assessed filter, follows the same link, and verifies the state filter clears. It also checks default totals, all 59 crosswalk rows, crosswalk expansion, search, profile category scoping, reset, and a 390×844 mobile viewport.
- Visually inspected captures: `sc-01r-current-head-r6-postcommit/screenshots/desktop-crosswalk-open.png`, `desktop-residential-profile.png`, `desktop-direct-reference.png`, and `mobile-default.png`. SHA-256 values are in `sc-01r-current-head-r6-postcommit/sha256-manifest.json` and the browser report.
- The run reports `sourceTreeClean: false` because unrelated pre-existing tracked changes and untracked files remain in the shared checkout. Only the three source paths named in the source checkpoint were committed there; no broader staging was used.

## Current register boundary

The public report still contains 375 requirements across 68 industry profiles. The audit crosswalk remains at 54 actionable findings, 5 observed strengths, 110 references, 72 direct A–Z links, 360 related A–Z links, and 66 uncovered acceptance gaps. These figures describe scope mapping, not working product behavior. The register still shows 10 checked rows; this change did not alter any checkmark.

No customer plan or project source was used for this browser proof. No production build, deployment, construction-code compliance, engineering review, or full A–Z feature completion is claimed.

## QA correction

An early browser assertion incorrectly expected the report reference to leave exactly one row visible. The actual navigation contract preserves the wider register after clearing a conflicting filter; the final scenario verifies that the hidden target returns while the selected industry scope stays intact. The earlier assertion failure was a test expectation error, not a browser error or a product failure.
