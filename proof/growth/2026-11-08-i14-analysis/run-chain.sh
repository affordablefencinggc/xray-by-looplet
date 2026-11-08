#!/bin/bash
# I-14 analysis, 2026-11-08: the cited I-14 journeys run UNCHANGED as byte-identical copies in their own folders
# (proof/growth/2026-11-08-i14-analysis-<name>/), once each on the tip, one browser job at a time (the owner's load rule) against my own dev server:
#   export PATH="$PWD/node_modules/.bin:$PATH"; node scripts/with-app-env.mjs vite dev --host 127.0.0.1 --port 8127
# The first two harnesses would start a dev server of their own on a fixed port unless told which one to use: they are given --base.
# The console of each run is kept next to its harness as <harness>.mjs.out.txt.
set -u
BASE="${1:-http://127.0.0.1:8127/}"
cd "$(dirname "$0")/.."
runone() { local dir="$1" file="$2"; shift 2; ( cd "2026-11-08-i14-analysis-$dir/browser" && node "$file" "$@" > "$file.out.txt" 2>&1; echo "DONE $dir $file exit $?" ); }
runone conversion-reports i14-conversion-reports.mjs --base="$BASE"
runone issued-reports issued-reports.mjs --base="$BASE"
runone geojson-bcf i14-reports.mjs "$BASE"
runone geojson-bcf i14-phone-look.mjs "$BASE"
echo "CHAIN DONE"
