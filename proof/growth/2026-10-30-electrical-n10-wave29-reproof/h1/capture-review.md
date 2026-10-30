# N-10 capture review

All 14 current-run PNG captures were opened and read. The two expected-red images show the pre-N-10 electrical estimate sections without a telecommunications schedule. The 12 green images show the current integration run. The PNG verifier checked file hashes and required dimensions.

## Expected red

- runs-red-r3/desktop-1280x800/01-n10-absent-before.png (1280x800): estimate screen shows supplied cable table and containment CSV; no telecommunications section.
- runs-red-r3/tablet-834x1112/01-n10-absent-before.png (834x1112): estimate screen shows manual route, cable table and containment import; no telecommunications section.

## Green desktop 1280x800

- runs-green-r1/desktop-1280x800/01-typed-telecom-records.png: synthetic F-01 fibre fields and 2.5 km route reference are visible.
- runs-green-r1/desktop-1280x800/02-telecom-csv-imported.png: imported F-02 record and CSV line references are visible.
- runs-green-r1/desktop-1280x800/03-calculated-loss-budgets.png: F-01 shows 0.60 dB and F-02 shows 0.55 dB; the central result table is very narrow and source text wraps heavily.
- runs-green-r1/desktop-1280x800/04-reloaded-telecom-draft.png: the same two budgets and source references remain visible after reload.
- runs-green-r1/desktop-1280x800/05-duplicate-splice-finding.png: duplicate S-01 is named; F-01 budget is withheld and F-02 remains 0.55 dB.
- runs-green-r1/desktop-1280x800/06-mva-phone.png: phone frame shows Read-Only Mode because the project is open in another window; no N-10 feature behavior verified in this frame.
- runs-green-r1/desktop-1280x800/07-mva-tablet.png: tablet frame also shows Read-Only Mode; no N-10 feature behavior verified in this frame.

## Green direct tablet 834x1112

- runs-green-r1/tablet-834x1112/01-typed-telecom-records.png: supplied port and fibre fields are visible in a single-column layout.
- runs-green-r1/tablet-834x1112/02-telecom-csv-imported.png: imported F-02 and its physical CSV line references are visible.
- runs-green-r1/tablet-834x1112/03-calculated-loss-budgets.png: supplied ports and both loss calculations are visible with sources.
- runs-green-r1/tablet-834x1112/04-reloaded-telecom-draft.png: the result remains present after reload.
- runs-green-r1/tablet-834x1112/05-duplicate-splice-finding.png: duplicate S-01 is identified, F-01 is withheld and F-02 remains calculated.

The headless browser journey used real pointer and keyboard events in an isolated local test profile. Browser error count was zero in both direct viewports. No save action was used in the MVA frames; no Read-Only Mode takeover was attempted.