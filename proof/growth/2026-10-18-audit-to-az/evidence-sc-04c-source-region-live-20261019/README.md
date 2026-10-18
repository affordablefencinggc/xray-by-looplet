# SC-04c live source-region acceptance

This evidence verifies T-10 with a newly generated three-page PDF and a fresh isolated browser project. It contains no customer file, screenshot, or previously persisted project data.

## Result

- Six of six source links opened the expected page: run (1), gate (2), area (2), perimeter (2), sketch (3), and marker (3).
- Every click selected the target entity, returned a fresh `focused` result, and displayed the current-revision status.
- Pixel sampling found an orange selection overlay in the drawing canvas for every target.
- Browser errors: 0.
- Desktop 1280×800 and tablet 1024×768: no horizontal overflow.
- Focused current tests: 22/22 passed.
- A–Z route: all 375 rows render; 7 are checked, including T-10, which is visibly marked verified and checked. Desktop 1280 px and mobile 390 px have no horizontal overflow; browser errors: 0.
- A–Z catalogue, assessment and reference-lock regression tests: 19/19 passed.

## Artifacts

- `live-navigation-check.mjs` — repeatable isolated browser scenario and generated synthetic PDF.
- `browser-results.json` — machine-readable route, click, revision, selection, overlay-pixel and layout results.
- `focused-*.png` — inspected screenshots for the six entity types.
- `tablet-last-region.png` — inspected tablet viewport capture.
- `focused-tests.log` — current source-link, takeoff-view and source-viewport test output.
- `coverage-route-check.mjs` and `coverage-route-results.json` — repeatable A–Z route and row-count verification.
- `coverage-t10-checked-desktop.png` and `coverage-t10-checked-mobile.png` — inspected A–Z captures with T-10 checked.
- `az-regression-tests.log` — generated-report and audit-crosswalk regression test output.

The fixture explicitly creates a new project and marks its generated geometry as source-page-v1. It does not draw from saved app state. The previous screenshot investigation is separate from this acceptance and did not change Project-register source code.
