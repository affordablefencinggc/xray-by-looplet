# SC-01m — A–Z status clarity

## Result

Updated the generated A–Z register to explain its states as product roadmap assessments, not as a report that every unchecked row is a broken screen. Added state counts and plain-language meanings, a filter for each state, visible Post-V1 labels for rows whose assessment notes explicitly defer them, and counts that recalculate for the visible selection. The source catalogue, requirement IDs, states, checked flags, and acceptance text were not edited by this slice.

Current reviewed source counts are 375 requirements across 28 categories and 68 industry profiles:

| State | Rows |
| --- | ---: |
| Verified and checked | 8 |
| Partial | 98 |
| Gap | 249 |
| Dependency-blocked | 19 |
| Failed | 1 |
| In progress | 0 |
| Not assessed | 0 |

187 rows are explicitly marked `POST-V1-BACKLOG` in their assessment notes. They remain in the register for planning but are identified as deferred. These counts are derived from the repository's reviewed `PROFESSIONAL-A-Z-CHECKLIST.md`, which is the input used by the generator.

The supplied catalogue copy is a stale snapshot of the same 375-row scope: it has 6 verified, 251 gaps, and 3 checked rows. It differs from the current generated register on 11 rows: B-04, B-09, D-09, Q-03, Q-14, T-01, T-08, T-10, T-13, U-13, and Z-12. The application continues to use the reviewed in-repository checklist; the supplied copy was read for comparison and not modified. The discrepancy is not hidden by the UI change.

## Verification

- `node planning/professional-coverage/generate.mjs` completed successfully and produced 375 requirements, 28 categories, and 68 profiles.
- `node --test planning/professional-coverage/public-assets.test.mjs planning/professional-coverage/audit-crosswalk.test.mjs`: 15 passed, 0 failed, 0 skipped. Output: `focused-tests-r2.log`.
- Guarded browser run: `browser-run-r2/browser-results.json` reports PASS, 13/13 operations, 0 browser errors, and successful cleanup. It verified exact counts for all seven filters, Reset returning to 375 rows, and the partial-state filter.
- Browser viewports: 1440×900 and 390×844. Mobile document width was 375 px, the status control height was 44 px, and no horizontal overflow was detected. Screenshots: `browser-run-r2/status-guide-desktop.png`, `browser-run-r2/blocked-filter-desktop.png`, and `browser-run-r2/status-guide-mobile.png`; all three were visually inspected.
- The normal preview on port 8080 serves `/industry-coverage/index.html` with HTTP 200 and remains running.
- `git diff --check` passed. The source-driven JSON catalogue, CSV exports, and validation JSON are unchanged.

The first exploratory mobile check measured a 40px filter control and failed the 44px target; the CSS was corrected before the final guarded run. Runner log note: the temporary preview's stderr also captured aborted `ECONNRESET` requests (HTTP 500) and a Node `EPIPE` during the run/cleanup window. The cause was not established. The guarded runner returned PASS with exit code 0, all 13 assertions completed, browser errors were zero, screenshots were saved, and its temporary preview/browser cleanup succeeded. This result is scoped to the browser assertions; it is not a claim that the preview process emitted no stderr.

## Limits

This is an assessment-display and filtering improvement. It does not implement the 249 gap capabilities or complete the 98 partial ones, and it does not promote any row to verified. No A–Z assessment or checkbox changed. The browser run used a 390×844 viewport but did not claim physical-device or touch-emulation testing. No production build, deployment, customer drawing, or engineering/compliance acceptance is claimed. An initial exploratory browser attempt caught and led to correction of the filter-script boundary and mobile target height; the corrected guarded run is the cited acceptance evidence.

## Files

- `planning/professional-coverage/generate.mjs`
- `planning/professional-coverage/public-assets.test.mjs`
- `public/industry-coverage/index.html`
- `browser-scenario.json`
- `browser-run-r2/`
- `focused-tests-r2.log`
