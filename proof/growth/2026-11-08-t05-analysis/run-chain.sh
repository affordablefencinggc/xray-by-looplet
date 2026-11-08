#!/bin/bash
# T-05 analysis, 2026-11-08: the journeys of the newest T-05 package (proof/growth/2026-11-06-t05-t08-basis) run UNCHANGED as byte-identical copies in their own folders
# (proof/growth/2026-11-08-t05-analysis-<name>/), once each on the tip, one browser job at a time (the owner's load rule) against my own dev server:
#   export PATH="$PWD/node_modules/.bin:$PATH"; node scripts/with-app-env.mjs vite dev --host 127.0.0.1 --port 8127
# The console of each run is kept next to its harness as <harness>.mjs.out.txt.
set -u
BASE="${1:-http://127.0.0.1:8127/}"
cd "$(dirname "$0")/.."
run() { ( cd "2026-11-08-t05-analysis-$1/browser" && node "$2" "$BASE" > "$2.out.txt" 2>&1; echo "DONE $1 exit $?" ); }
run roof-sentence roof-sentence.mjs
run basis-on-screen t05-basis-on-screen.mjs
run markup-basis t05-markup-basis.mjs
run roof-basis t05-roof-basis.mjs
run design-export-basis t05-design-export-basis.mjs
run tabular tabular.mjs
echo "CHAIN DONE"
