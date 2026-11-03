# Wave 31 capture review

All 14 successful wave 31 captures were opened and read. Their local paths, SHA-256 values, byte sizes and PNG dimensions are in browser/capture-manifest.json. The image files remain in the ignored clone-local node_modules/.cache tree; none was copied into the branch.

## Expected-red, 1280x800 and 834x1112

- runs-red-wave31-r2/desktop-1280x800/01-n10-absent-before.png: the existing Estimate workspace is present; the telecommunications and fibre worksheet is absent, as expected. 17/17 checks.
- runs-red-wave31-r2/tablet-834x1112/01-n10-absent-before.png: the direct tablet view also has no telecommunications and fibre worksheet. 17/17 checks.

## Green, desktop 1280x800

- runs-green-wave31-r1/desktop-1280x800/01-typed-telecom-records.png: sourced synthetic fibre F-01, ports P-01/P-02 and route data are visible.
- .../02-telecom-csv-imported.png: imported F-02 retains the physical CSV line reference.
- .../03-calculated-loss-budgets.png: calculated outputs show 0.60 dB and 0.55 dB from supplied operands. The central results pane is narrow and the long source text wraps heavily.
- .../04-reloaded-telecom-draft.png: both results and records remain after local draft reload.
- .../05-duplicate-splice-finding.png: the duplicate S-01 finding is visible; F-01 is withheld and F-02 remains at 0.55 dB.
- .../06-mva-phone.png: the 390x844 phone frame shows Read-Only Mode; N-10 behavior in that frame is unverified.
- .../07-mva-tablet.png: the embedded 820x1180 tablet frame shows Read-Only Mode; N-10 behavior in that frame is unverified.

## Green, direct tablet 834x1112

- runs-green-wave31-r1/tablet-834x1112/01-typed-telecom-records.png: typed fibre, port and source fields remain readable.
- .../02-telecom-csv-imported.png: F-02 retains its imported source line 3 reference.
- .../03-calculated-loss-budgets.png: the 0.60 dB and 0.55 dB results, formula and sources are visible; the table fits more comfortably than desktop.
- .../04-reloaded-telecom-draft.png: calculated rows persist after reload.
- .../05-duplicate-splice-finding.png: duplicate S-01 is named; F-01 is not calculated and F-02 remains 0.55 dB.

The tablet is easier to read than desktop, but the sources column is still dense. The multi-view frames remained read-only and were not taken over. No production, native or hardware condition is represented by these synthetic screenshots.