# SC-01c — Show checked rows separately from verified assessments

**Status:** Content, production build, and current desktop/mobile rendering verified. No A–Z requirement row was newly checked in this display-only slice.

## Why

Daniel asked that the A–Z list be ticked as work is completed. The report showed the total number of rows and the number assessed as verified, but did not expose the actual checked-row count. The interface should make the in-progress acceptance count visible and distinguish it from an assessment state.

## Change

- Added an `Acceptance rows checked` counter sourced from actual checklist checkboxes.
- Renamed the verified-state counter to `Rows assessed as verified`.
- Added an explanation that a verified assessment can remain unchecked until current row-specific evidence is reviewed.
- Added assertions for both counters and the explanation to the generated-report regression test.
- Did not change any requirement state or checkbox.

## Evidence

- Generation: `evidence-sc-01c/catalogue-generation.log` — 28 categories, 375 requirements, 68 profiles, 58 audit notes and 109 positional references.
- Focused suite: `evidence-sc-01c/checkoff-count-tests.log` — 7 passed, 0 failed.
- Typecheck: `evidence-sc-01c/typecheck.log` — exit 0.
- Production build: `evidence-sc-01c/build.log` — build succeeded; database migration was skipped because `DATABASE_URL` was unset.
- Served report: `evidence-sc-01c/local-route-check.json` — HTTP 200, catalogue has 375 requirements, five checked rows and seven verified-state rows are separately present in the report, and the filter script uses the 375-row total.
- Current visual recheck: `evidence-sc-01c-browser-r1/launcher-results.json` and `browser-results.json` — 9/9 operations, zero browser errors; desktop and mobile captures show separate checked/verified counters at the current 5/5 tally and no mobile overflow. Screenshots: `az-progress-desktop.png` and `az-progress-mobile.png`.

## Limit

The original SC-01c run had no fresh screenshot. The later browser recheck above closes that visual gap against the current report after SC-01d's state corrections. This display-only slice does not satisfy a product-feature acceptance row and earns no new checklist tick.

**Commit checkpoint:** `az-audit-drawing-register`, selected by Codex under Daniel's updated rule. Jev approved the earlier progress answer on 2026-10-18 (accuracy, coverage and clarity); the combined checkpoint receives a fresh review.
