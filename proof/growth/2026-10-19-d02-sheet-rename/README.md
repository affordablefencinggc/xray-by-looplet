# D-02 — Sheet names and numbers

**Acceptance:** “Rename changes labels without breaking evidence references.”

## Result

D-02 passes for the current web workspace. The Sheets manager changed a synthetic source page from “Sheet 1” to “Ground floor plan” and set its discipline to Architecture. The current page heading and left sheet rail showed the new label, while the record continued to identify original page 1. After a browser reload, the name, discipline, source/project identity, original page number, and saved viewport bookmark were unchanged.

## Evidence

- Synthetic-only browser journey, isolated browser profile, local preview at `http://127.0.0.1:8080/`:
  - [Before rename](01-before-rename.png)
  - [Renamed in the workspace](02-renamed-before-reload.png)
  - [Persisted after reload](03-after-reload.png)
  - [Machine-readable assertions](browser-results.json)
- Focused source tests: [27 passed, 0 failed](focused-tests.log). The D-02 test asserts that page indices, document identity, calibration/run/item/photo/annotation evidence, saved views, and evidence-impact counts do not change; exported register data retains original page 2.
- `npm run typecheck`: exit 0 ([log](typecheck.log)).
- `npm run build:dev`: exit 0 ([log](build-dev.log)).
- The browser assertions completed with no console or page errors. The three passing runner reports and their input scenarios are retained under `browser-run/`.

## A–Z report reconciliation

The generated report on the running preview now reflects the checked D-02 row and reconciled current totals: 375 requirements, 10 verified/checked, 98 partial, 234 gaps, 19 dependency-blocked, 13 not-assessed, and 1 failed. The report-level checks passed all 19 tests; the browser confirmed the 10/13/375 totals and D-02's checked verified state. The 390×844 capture has no horizontal overflow, and the browser reported no errors.

- [A–Z totals at desktop](a-z-live-desktop.png)
- [D-02 checked row at desktop](d02-row-live-desktop.png)
- [A–Z report at 390×844](a-z-live-mobile.png)
- [A–Z test output](az-crosswalk-tests.log)
- [Browser assertions and run report](browser-run/az-report-render-runner-report.json)

## Fixture and boundary

The browser flow imported a one-page synthetic SVG; its generated SHA-256 was `2768958bfef2955d0aea86d7dcc34d98afaf2f52c8246df364e6e116a58802ca`. The unit fixture uses a synthetic four-page PDF identity and verifies all page-keyed evidence categories. No customer drawing was used. This verifies the literal rename-and-reference criterion only; title-block extraction, automatic sheet naming, drawing-set creation, archival, and full industry workflows remain separate requirements.
