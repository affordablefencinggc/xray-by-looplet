#!/bin/bash
# C-11 analysis, 2026-11-08: the five cited C-11 journeys run UNCHANGED as byte-identical copies in their own folders
# (proof/growth/2026-11-08-c11-analysis-<name>/), once each on the tip, one browser job at a time (the owner's load rule) against my own dev server:
#   export PATH="$PWD/node_modules/.bin:$PATH"; node scripts/with-app-env.mjs vite dev --host 127.0.0.1 --port 8127
# The console of each run is kept next to its harness as <harness>.mjs.out.txt. A harness stops at its first failing check, so a failing run has no tablet run.
set -u
BASE="${1:-http://127.0.0.1:8127/}"
cd "$(dirname "$0")/.."
run() { ( cd "2026-11-08-c11-analysis-$1/browser" && node "$2" "$BASE" > "$2.out.txt" 2>&1; echo "DONE $1 exit $?" ); }
run parameters c11.mjs
run wall-length wall-length.mjs
run room-outlines room-outlines.mjs
run formulas formulas.mjs
run relations relations.mjs
echo "CHAIN DONE"
