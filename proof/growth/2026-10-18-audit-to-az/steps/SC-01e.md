# SC-01e — Direct, related, and uncovered audit mapping

**Status:** Verified; commit pending Jev review  
**Branch:** `codex/automatic-live-plan-trace-20261017`  
**Base HEAD:** `a3c9c0b6`  
**Checkpoint:** `az-audit-drawing-register` (selected by Codex under Daniel's updated rule; grouped with the current A–Z checkoffs they depend on)

## Result

The A–Z report previously treated every audit-to-checklist link as equal coverage. This slice now distinguishes the A–Z acceptance criteria that directly match an audit note, related criteria that cover adjacent scope, and acceptance that the A–Z does not yet require. Every entry is a scope relationship; a mapped row or its state does not prove implementation.

The generalized audit remains 53 actionable findings plus 5 positive observations and 109 section/item-position references. The crosswalk records 114 direct links, 298 related links, and 54 explicit uncovered acceptance gaps. The generated catalogue preserves all 375 A–Z rows and their reviewed states. No A–Z row was newly checked; 5 remain checked and 5 are assessed verified. The redacted D-01 relationship is excluded from the output.

## Verification

- `node planning/professional-coverage/generate.mjs` — 28 categories, 375 requirements, 68 profiles, 58 notes, 109 references.
- `node --test planning/professional-coverage/audit-crosswalk.test.mjs` — 8/8 passed.
- `git diff --check` — passed; Git reported existing CRLF-to-LF warnings for the checklist and walkthrough.
- Existing `8080` report route returns HTTP 200 and contains the new crosswalk totals; the X-Ray dev server remained running.
- Guarded raw-CDP report scenario — 9/9 operations passed; desktop 1280×800 and mobile 390×844; zero browser errors; no mobile page overflow. At mobile width the labelled crosswalk region scrolls horizontally to expose all five columns.
- Visual inspection: desktop and mobile screenshots below were inspected.

## Evidence

- [Browser result](../evidence-sc-01e-browser-r3/browser-results.json)
- [Launcher result](../evidence-sc-01e-browser-r3/launcher-results.json)
- [Desktop screenshot](../evidence-sc-01e-browser-r3/audit-crosswalk-desktop.png)
- [Mobile screenshot](../evidence-sc-01e-browser-r3/audit-crosswalk-mobile.png)
- [Focused test log](../evidence-sc-01e-browser-r3/focused-tests.log)
- [Catalogue generation log](../evidence-sc-01e-browser-r3/catalogue-regeneration.log)
- [Diff check log](../evidence-sc-01e-browser-r3/diff-check.log)
- [Final focused, build, typecheck, and route evidence](../evidence-sc-01e-final-r1/README.md)
- [Existing report route check](../evidence-sc-01e-browser-r3/port-8080-route-check.json)

## Boundaries

This is a mapping/report slice, not feature acceptance. It adds no new A–Z tick and does not mark the 54 gaps done. The crosswalk source has no stable IDs from the generalized audit, so the existing generated section/item-position labels remain. The mobile table uses a labelled horizontal scroll region. Browser evidence covers this local report only, not a deployed build or a physical phone.
