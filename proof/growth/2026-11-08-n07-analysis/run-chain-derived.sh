#!/bin/bash
# N-07 analysis, 2026-11-08: the three derived copies (words moved, or the device frame step off), one browser job at a time, against my own dev server (port 8127), on the merged wave 117 tip.
set -u
BASE="${1:-http://127.0.0.1:8127/}"
cd "$(dirname "$0")/.."
runone() { local dir="$1" file="$2"; ( cd "2026-11-08-n07-analysis-$dir" && timeout 900 node "$file" "$BASE" > "$file.out.txt" 2>&1; echo "DONE $dir $file exit $?" ); }
runone wave1-derived/browser n07-wave1.mjs
runone audit-fixes-derived/h1/browser phase-audit-wave1.mjs
runone schedule-reproof-derived/h1/browser phase-schedule.mjs
echo "CHAIN DONE"
