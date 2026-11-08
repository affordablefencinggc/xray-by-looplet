#!/bin/bash
# N-14 analysis, 2026-11-08: the cited N-14 journeys on the tip, one browser job at a time, against my own dev server (port 8127):
#   export PATH="$PWD/node_modules/.bin:$PATH"; node scripts/with-app-env.mjs vite dev --host 127.0.0.1 --port 8127
# and, for the raw-CDP journey, my own headless Chrome on port 9341 (powershell -File proof/growth/2026-11-08-n14-analysis/cdp-chrome.ps1 -Action start).
# Two run as BYTE-IDENTICAL copies at the same depth as their originals (the import journey and the Walk 39 C raw-CDP journey); the equipment revisions journey runs as a DERIVED copy (one edit: where it writes
# its result file, which the original points into its own tracked package). Each run is bounded by `timeout` and keeps its console next to the harness as <harness>.out.txt.
set -u
BASE="${1:-http://127.0.0.1:8127/}"
cd "$(dirname "$0")/.."
echo "== import"
( cd 2026-11-08-n14-analysis-import/browser && timeout 900 node n14-test-result-import.mjs "$BASE" > n14-test-result-import.mjs.out.txt 2>&1; echo "DONE import exit $?" )
echo "== revisions desktop"
( cd 2026-11-08-n14-analysis-revisions/browser && timeout 900 node n14-summary-revisions.mjs "$BASE" "$PWD/../out/desktop-1280x800" desktop-1280x800 1280 800 > n14-summary-revisions.desktop.out.txt 2>&1; echo "DONE revisions-desktop exit $?" )
echo "== revisions tablet"
( cd 2026-11-08-n14-analysis-revisions/browser && timeout 900 node n14-summary-revisions.mjs "$BASE" "$PWD/../out/tablet-834x1112" tablet-834x1112 834 1112 > n14-summary-revisions.tablet.out.txt 2>&1; echo "DONE revisions-tablet exit $?" )
echo "== Walk 39 C raw-CDP"
( cd 2026-11-08-n14-analysis-summary-proof/h1 && timeout 900 node electrical-summary-proof.mjs --origin "$BASE" > electrical-summary-proof.mjs.out.txt 2>&1; echo "DONE summary-proof exit $?" )
echo "CHAIN DONE"
