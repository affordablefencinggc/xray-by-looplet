# SC-01f — Correct audit crosswalk scope and uncovered requirements

**Status:** Verified
**Branch:** `codex/automatic-live-plan-trace-20261017`
**Base HEAD:** `01d892df`
**Checkpoint:** `az-crosswalk-accuracy`

## Result

Corrected crosswalk entries that grouped distinct acceptance criteria or overstated direct A–Z coverage:

- The executive site/civil priority now maps to active-project site information; it no longer sits under whole-building takeoff quantity coverage.
- The exact-page-and-region quantity requirement now sits with takeoff reconciliation rather than export fields.
- Site report and hold-point needs, live tracing for unrecognized drawings, deterministic estimate totals and subtotal explanations, and project-scoped missing-document checks are explicit in the corresponding notes and uncovered acceptance.
- Roadmap-only construction-order findings no longer claim direct matches from nearby survey, services, model-picking, roof-integrity, or measurement-link requirements. Rate-library scope is marked related where the roadmap combines pricing structure and rate provenance.

The generated crosswalk retains 53 actionable findings, 5 positive observations, 58 notes, and all 109 positional references. Its corrected summary is 96 direct links, 328 related links, and 59 uncovered acceptance gaps. All 375 A–Z requirements and their assessed states remain unchanged. The checked rows remain B-01, B-07, B-10, D-09, and Q-03; no feature row was newly checked.

## Verification

- `node planning/professional-coverage/generate.mjs` — 28 categories, 375 requirements, 68 profiles, 33 sources, 53 actionable findings, 5 strengths, 58 notes, and 109 references.
- `node --test planning/professional-coverage/audit-crosswalk.test.mjs` — 9/9 passed, including new regression assertions for the corrected groupings and link classifications.
- `git diff --check` — passed.
- The existing app at `http://127.0.0.1:8080/industry-coverage/index.html` returns HTTP 200 and serves the corrected 96/328/59 summary; route evidence is [port-8080-route-check.json](../evidence-sc-01f-browser-r2/port-8080-route-check.json). Its Vite server remained running.
- Raw-CDP browser scenario — 9/9 operations passed at 1280×800 and 390×844. It asserted the new 96/328/59 summary and the 58 note rows, found no browser errors, and found no page-level horizontal overflow at mobile width. The labelled table remains horizontally scrollable within its own region.
- Both screenshots were visually inspected. The browser used an isolated short-lived preview; the user's existing app server remained untouched.

## Evidence

- Scenario: [sc-01f-crosswalk-correction.json](../scenarios/sc-01f-crosswalk-correction.json)
- Browser result: [browser-results.json](../evidence-sc-01f-browser-r2/browser-results.json)
- Desktop: [audit-crosswalk-desktop.png](../evidence-sc-01f-browser-r2/audit-crosswalk-desktop.png)
- Mobile: [audit-crosswalk-mobile.png](../evidence-sc-01f-browser-r2/audit-crosswalk-mobile.png)
- Source-register styling follow-up (synthetic input): [desktop screenshot](../evidence-sc-03d-ui-repair/register-light-desktop.png), [mobile screenshot](../evidence-sc-03d-ui-repair/register-light-mobile.png), and [browser result](../evidence-sc-03d-ui-repair/browser-results.json)

## Boundaries

This is an audit-to-checklist mapping correction, not product feature acceptance. The 59 uncovered criteria remain open, the 5 checked rows are unchanged, and direct/related links do not prove implementation. No customer plan, project name, or customer-derived geometry was used in this slice. No production deployment or physical-device qualification is claimed.

The dark register shown in the user's screenshot does not match the current source-register rendering: the current synthetic browser proof shows the theme-matched light dialog with 18px aligned radios. That visual fix is already committed as `01d892df` (`source-register-theme-fix`).
