# SC-04d — Takeoff evidence CSV

**Status:** T-13 acceptance verified; the broader SC-04 slice remains open.

## Implemented

- Preserved the existing **Download summary CSV** export and its row values.
- Added a separate **Download evidence CSV** action. It creates the export from the latest store snapshot at click time.
- The evidence CSV contains item-by-sheet and item-total summaries, unassigned summaries by unit, and one detail record for each current measurement. Detail rows carry the measurement label, entity type and ID, quantity, unit, sheet, counted state, and any review reason.
- A source page and region are included only when the current source resolver returns a matching entity type, entity ID and sheet for the current ready project/source. Missing or mismatched targets are reported as unavailable with no region.
- Detail values retain calculated precision. Summary rows state the 0.001 aggregate rounding rule and count-order ceiling after waste. CSV formula-leading values use the existing escaping rule.
- The evidence export always uses a neutral `Active drawing` label and fixed `takeoff-evidence.csv` filename; its API does not accept a source filename. It does not serialize source checksums or inferred model-part IDs, and explicitly reports that no verified model-part association is available.
- Updated AF-13's remaining crosswalk gap and T-13's evidence record. The model-part association stays unavailable and is tracked separately under AF-13.

## Executed evidence

- Focused takeoff and view tests: **42/42 passed** (`evidence-sc-04d-takeoff-csv/focused-tests.log`). The suite covers unchanged summary CSV rows; detail-to-rounded-total reconciliation; source link match/mismatch; uncounted and unassigned records; formula escaping; no checksum serialization; neutral export label and fixed filename; and presence of both UI actions.
- Full source suite: **2,381/2,381 passed**, six batches (`source-tests.log`).
- A–Z assessment, audit crosswalk, and reference-lock tests: **19/19 passed** (`crosswalk-tests.log`).
- TypeScript: exit code **0** (`typecheck.log`).
- Production build: exit code **0** (`build.log`). The build skipped optional database migration because `DATABASE_URL` is not set.
- `git diff --check`: exit code **0** (`diff-check.log`; Git reports the existing checklist line-ending conversion warning).
- Catalogue generation: 28 categories, 375 requirements, 68 profiles, 53 actionable findings, 5 strengths, 58 notes, 109 references (`catalogue-generation.log`).
- Served catalogue: HTTP 200; 375 unique requirement IDs and 68 unique profile IDs (`live-catalogue-check.json`).
- Live browser acceptance: the visible Download evidence CSV button saved the CSV; SheetJS reopened it and confirmed the 10 m item total matches the 10 m measurement detail, with matching units, no source filename/checksum, and no browser errors (`live-download/spreadsheet-reopen-report.json`).
- Browser proof status: `browser-proof-status.txt`; the earlier HTTP-only check is superseded by the live download/reopen journey.

## Still open

The live download/reopen acceptance now satisfies T-13's literal reconciliation criterion, and its row is checked. No model-part ID is invented: the missing verified takeoff-to-model-part association remains a separate uncovered AF-13 finding. This slice does not close SC-04 or the overall audit-to-A–Z goal.

All fixtures are synthetic. No customer drawing, source name, screenshot or derived model was used. The evidence CSV omits source filenames from its output label and download name. No engineering, code-compliance, deployment or native-build approval is claimed.

## Changed paths for this slice

- `src/studio/takeoffItems.ts`
- `src/studio/takeoffItems.test.ts`
- `src/studio/TakeoffItemsPanel.tsx`
- `src/studio/TakeoffItemsView.tsx`
- `src/studio/TakeoffItemsView.test.ts`
- `planning/professional-coverage/audit-crosswalk-relations.mjs`
- `PROFESSIONAL-A-Z-CHECKLIST.md`
- `public/industry-coverage/catalogue.json`
- `public/industry-coverage/requirements.csv`
- `public/industry-coverage/index.html`
- `proof/growth/2026-10-18-audit-to-az/LEDGER.md`
- `proof/growth/2026-10-18-audit-to-az/steps/SC-04d.md`
- `proof/growth/2026-10-18-audit-to-az/evidence-sc-04d-takeoff-csv/`

Checkpoint: `takeoff-evidence-export`.
