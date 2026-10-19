# SC-01n — A–Z status truth and revision freshness

**State:** complete for this report-integrity slice. No product-feature acceptance row was changed.

## User concern

The visible A–Z page shows many `gap`, `partial`, and `dependency-blocked` states, which can read like most existing screens are broken. The supplied screenshot also showed an older 375-row edition and the old “Unchecked items remain open” summary.

## Current assessment

The current register is **376 targets**: the supplied 375-row baseline plus one user-requested target, F-15, across the same 68 profiles. Its current row counts are 11 verified and checked, 98 partial, 234 gap, 19 dependency-blocked, 1 failed, 13 not-assessed, and 0 in-progress. That means 365 rows do not yet meet the full acceptance standard. A gap means the target capability is not implemented to acceptance; partial means some behavior exists but its full acceptance remains open; dependency-blocked and not-assessed do not represent failed tests. The 11 verified rows are not evidence that the rest of the product is ready.

## Change

- The generated catalogue now carries a stable SHA-256-derived revision, which is also published in the report HTML.
- The Proof pane waits for that catalogue revision before creating its iframe, then opens the matching revisioned report. This prevents the previous unversioned iframe load from being cancelled and replaced after the catalogue fetch.
- The report explains the 375 + F-15 = 376 scope change, and its filter no longer emits the obsolete “Unchecked items remain open” phrase.
- The existing roadmap language remains explicit: status badges describe capability acceptance, not a claim that each visible screen has failed.

## Verification

- Focused source/report checks: **18 passed, 0 failed, 0 skipped**.
- `npm run typecheck`: exit 0.
- `git diff --check`: exit 0; Git emitted only the existing CRLF-to-LF working-copy warning for the Markdown checklist.
- Fast CDP final run: **33/33 operations passed**, with zero browser errors and zero cleanup errors. It verified all 376 rows and the exact seven state counts; exercised the dependency-blocked and gap filters; checked desktop, tablet, and 390 × 844 no-overflow conditions; and confirmed the embedded iframe revision equals the loaded catalogue revision.
- Inspected captures: [status breakdown at 1280 × 800](../browser-run-5/screenshots/az-status-breakdown-1280x800.png), [dependency filter](../browser-run-5/screenshots/dependency-blocked-filter-1280x800.png), [gap filter](../browser-run-5/screenshots/gap-filter-1280x800.png), [narrow 390 × 844](../browser-run-5/screenshots/az-report-narrow-390x844.png), [in-app freshness at 1280 × 800](../browser-run-5/screenshots/in-app-az-freshness-1280x800.png), and [in-app tablet at 1024 × 768](../browser-run-5/screenshots/in-app-az-tablet-1024x768.png). The status capture visibly matches the reported breakdown; the rows retain their IDs and titles.
- The regression evidence [browser-run-3 results](../browser-run-3/browser-results.json) recorded the cancelled unversioned iframe request before the fix. The final run has no such browser error.

## Limits

This fixes the report's current-scope explanation and stale embedded-view race; it implements none of the 365 still-open A–Z acceptance rows. It does not turn gaps into failures or verified work. No production/native build, deployment, or customer document was used for this slice. The larger A–Z implementation remains open.

**Recovery:** commit 0adaaa4d5470df27cc896a4795f4c134d09369e7 (az-report-revision-refresh) on codex/automatic-live-plan-trace-20261017; not pushed. [Exact source diff](../code.diff). Jev approved the delivery report at 2026-10-19T11:39:53.729729+00:00 UTC (request SHA-256: 84b4763bf25256e5bc617a494a39ed687c718cbe72e1e436b2343755dea8867d); see [review receipt](../jev-review-receipt-r1.json).
