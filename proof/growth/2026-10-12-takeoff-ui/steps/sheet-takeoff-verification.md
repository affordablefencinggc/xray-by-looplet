# Sheet takeoff executed verification

## Scope and executed checks
Host: DANIELS; October 12, 2026. Isolated raw-CDP contexts, loopback preview; ordinary user browser profiles and stored projects untouched.

1. Targeted Node source tests: **15/15 passed**, comprising existing stock nesting tests and six new schedule presentation tests. Covers identity/quantity preservation, exact-key distinctions, filtering before grouping, unchanged totals, every-sheet ordering and pagination/clamping. New suite registered in the source manifest.
2. Full repository TypeScript `--noEmit --pretty false`: **exit 0**, repeated against final source.
3. Development browser campaign `takeoff-ui-r6`: **85/85 operations PASS**, zero unexpected browser errors. Covers eight grouped layouts / 51 sheets, all 40 assignments in first group, keyboard expand/collapse, six-page every-sheet view, search/page reset, empty filters, reusable filter, totals preserved, kerf changes, manual add/remove, error recovery, empty/disabled props, light/dark and tablet-width layout.
4. Desktop SPA browser-asset build: **exit 0**. Used existing app-env wrapper and SPA Vite config, external output directory. The independently hash-checked existing Job Object class established and queried a **20% aggregate CPU hard cap before spawning build children**. No package install, hosted SSR build, migration, native installer or deployment ran.
5. Built SPA browser campaign: **21/21 operations PASS**, zero unexpected browser errors. Navigated through the app UI without source-module imports; checked same totals/grouping, expanded assignments and contained narrow-table scrolling. Desktop and tablet screenshots inspected.
6. `git diff --check`: passed. Final source hashes, unrelated baseline comparisons and process checks are saved in the final evidence JSON.

## Exact source and executed evidence
Source patch: `C:\Users\danie\Documents\Codex\2026-10-03\qu\work\az-web-bundle-r2\xray-recovery-evidence\takeoff-ui-20261012\source.diff`.
Final checks: `C:\Users\danie\Documents\Codex\2026-10-03\qu\work\az-web-bundle-r2\xray-recovery-evidence\takeoff-ui-20261012\final-checks.json`.
Test output: `C:\Users\danie\Documents\Codex\2026-10-03\qu\work\az-web-bundle-r2\xray-recovery-evidence\takeoff-ui-20261012\final-source-tests.log`.
Typecheck output: `C:\Users\danie\Documents\Codex\2026-10-03\qu\work\az-web-bundle-r2\xray-recovery-evidence\takeoff-ui-20261012\final-typecheck.log` (empty output, explicit exit zero in final-checks).
Dev receipts: `C:\Users\danie\Documents\Codex\2026-10-03\qu\work\az-web-bundle-r2\xray-recovery-evidence\takeoff-ui-20261012\takeoff-ui-r6\browser-results.json`.
Build containment: `C:\Users\danie\Documents\Codex\2026-10-03\qu\work\az-web-bundle-r2\xray-recovery-evidence\takeoff-ui-20261012\build-r2\build-containment.json`.
Build completion: `C:\Users\danie\Documents\Codex\2026-10-03\qu\work\az-web-bundle-r2\xray-recovery-evidence\takeoff-ui-20261012\build-r2\build.exit.json`.
Built receipts: `C:\Users\danie\Documents\Codex\2026-10-03\qu\work\az-web-bundle-r2\xray-recovery-evidence\takeoff-ui-20261012\built-browser-r1\browser-results.json`.

## Screenshots and what they prove
- `C:\Users\danie\Documents\Codex\2026-10-03\qu\work\az-web-bundle-r2\xray-recovery-evidence\takeoff-ui-20261012\built-browser-r1\built-desktop.png`: real built SPA renders grouped schedule and reference-preset summary.
- `C:\Users\danie\Documents\Codex\2026-10-03\qu\work\az-web-bundle-r2\xray-recovery-evidence\takeoff-ui-20261012\built-browser-r1\built-tablet.png`: 1024px viewport with original side rail open; narrow schedule scroll is contained. Not a claim that every column fits simultaneously or that broader shell layout is repaired.
- `C:\Users\danie\Documents\Codex\2026-10-03\qu\work\az-web-bundle-r2\xray-recovery-evidence\takeoff-ui-20261012\takeoff-ui-r6\takeoff-error.png`: error display from actual 12m unfit manual input; numerical correctness comes from tests, not the screenshot alone.

## Preserved unsuccessful attempts and warnings
Earlier evidence remains intact: r1 encountered the existing development StrictMode pricing-status GET cancellation; r2 passed its initial 24-step visual pass; r3 used the wrong keyboard tuple; r4 hit a transient module fetch `ERR_NO_BUFFER_SPACE`; r5 passed the app interactions but its additional isolated props fixture used the wrong CommonJS interop. Final r6 corrected the harness and passed all 85 operations. Only one exact GET cancellation is permitted and recorded after reviewing PricingResearchPanel effect cleanup; no broad error suppression.

First build invocation lacked the npm binary path and failed before compilation. Retry used the existing local binary directory under verified containment and succeeded. Existing bundle-size and ineffective dynamic-import warnings remain in build stderr. No threshold was weakened. Temporary built server/CDP/browser processes were stopped; final port checks retained only user-facing preview PID 56196 on 8082. These results do not validate real Wardoo quantities, native platforms, hosted transport, installation or the earlier missing-pieces audit fixes.