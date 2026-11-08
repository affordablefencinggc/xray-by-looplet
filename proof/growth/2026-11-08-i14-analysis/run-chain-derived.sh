#!/bin/bash
# I-14 analysis, 2026-11-08, second pass: the DERIVED copies of the two cited journeys that failed unchanged (exact diffs in <folder>/browser/diffs/), run once each on the same tip and dev server, one browser job at a time.
set -u
BASE="${1:-http://127.0.0.1:8127/}"
cd "$(dirname "$0")/.."
runone() { local dir="$1" file="$2"; shift 2; ( cd "2026-11-08-i14-analysis-$dir/browser" && node "$file" "$@" > "$file.out.txt" 2>&1; echo "DONE $dir $file exit $?" ); }
runone conversion-reports-derived i14-conversion-reports.mjs --base="$BASE"
runone issued-reports-derived issued-reports.mjs --base="$BASE"
echo "CHAIN DONE"
