#!/bin/bash
# Stale-harness sweep, second pass: the DERIVED copies (the original with only the stale lines replaced, exact diffs in <folder>/browser/diffs/) of the journeys that failed unchanged,
# run once each on the same tip and the same dev server, one browser job at a time. See run-chain.sh for how the dev server was started.
set -u
BASE="${1:-http://127.0.0.1:8127/}"
cd "$(dirname "$0")/.."
run() { ( cd "2026-11-08-stale-sweep-$1-derived/browser" && node "$2" "$BASE" > "$2.out.txt" 2>&1; echo "DONE $1-derived exit $?" ); }
run t08-area t08-area-duplicates.mjs
run t08-marker t08-marker-duplicates.mjs
run t05-area-basis t05-area-basis.mjs
run t03 t03-sheet-set-totals.mjs
run t04 t04-area-deductions.mjs
run t11 t11-stock-lengths-packs.mjs
echo "CHAIN DONE"
