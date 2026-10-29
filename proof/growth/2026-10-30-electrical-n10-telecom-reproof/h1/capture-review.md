# Capture review

All captures listed below were opened and read. PNG dimensions and hashes are checked again by verify-captures.mjs.

## Expected red

runs-red-r2/desktop-1280x800/01-n10-absent-before.png (1280x800) shows the estimate worksheet with no N-10 telecommunications section.

runs-red-r2/tablet-834x1112/01-n10-absent-before.png (834x1112) shows the same expected absence in the required tablet viewport.

## Current-integration green, desktop 1280x800

runs-green-r4/desktop-1280x800/01-typed-telecom-records.png shows the typed synthetic fibre and splice records.

runs-green-r4/desktop-1280x800/02-telecom-csv-imported.png shows CSV-imported fibre records with their physical line references.

runs-green-r4/desktop-1280x800/03-calculated-loss-budgets.png shows the supplied 0.60 dB and 0.55 dB results.

runs-green-r4/desktop-1280x800/04-reloaded-telecom-draft.png shows the source-linked draft after reload.

runs-green-r4/desktop-1280x800/05-duplicate-splice-finding.png shows the duplicate S-01 finding, the withheld F-01 budget, and the unaffected F-02 budget.

runs-green-r4/desktop-1280x800/06-mva-phone.png shows the desktop and phone frame together. The phone frame displays Read-Only Mode with no session reference displayed.

runs-green-r4/desktop-1280x800/07-mva-tablet.png shows the desktop and tablet frame together. The tablet frame displays Read-Only Mode with no session reference displayed.

## Current-integration green, tablet 834x1112

runs-green-r4/tablet-834x1112/01-typed-telecom-records.png shows the typed records at 834x1112.

runs-green-r4/tablet-834x1112/02-telecom-csv-imported.png shows the imported rows and source lines at 834x1112.

runs-green-r4/tablet-834x1112/03-calculated-loss-budgets.png shows the sourced 0.60 dB and 0.55 dB budgets at 834x1112.

runs-green-r4/tablet-834x1112/04-reloaded-telecom-draft.png shows the persisted results after reload at 834x1112.

runs-green-r4/tablet-834x1112/05-duplicate-splice-finding.png shows the duplicate finding and budget withholding at 834x1112.

## Corrected failed MVA attempt

The first current-integration green browser attempt reached the feature journey, then timed out because the assertion expected the N-10 form inside the MVA iframe. The frame instead showed the existing Read-Only Mode lease screen. Its failure capture was read. The raw image contained a transient session reference, so it was copied to the user's local temporary review folder and the committed copy at runs-green-r3/desktop-1280x800/failure-op-87-default.png was redacted over that explanatory line. capture-redaction.json records the raw and redacted hashes. The successful r4 MVA captures also show the lease state with the reference redacted.

The other five r3 captures show intermediate feature states also captured in the successful r4 run. All six r3 captures were read; r3 was not counted as a passing browser run.
