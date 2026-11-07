#!/bin/bash
# Stale-harness sweep, 2026-11-08: each ORIGINAL journey is a byte-identical copy in its own folder (proof/growth/2026-11-08-stale-sweep-<name>/), run once on the tip,
# one browser job at a time (the owner's load rule) against my own dev server:
#   export PATH="$PWD/node_modules/.bin:$PATH"; node scripts/with-app-env.mjs vite dev --host 127.0.0.1 --port 8127
# The console of each run is kept next to its harness as <harness>.mjs.out.txt. A harness stops at its first failing check at the first viewport, so a failing run has no tablet run.
set -u
BASE="${1:-http://127.0.0.1:8127/}"
cd "$(dirname "$0")/.."
run() { ( cd "2026-11-08-stale-sweep-$1/browser" && node "$2" "$BASE" > "$2.out.txt" 2>&1; echo "DONE $1 exit $?" ); }
run t08-area t08-area-duplicates.mjs
run t08-marker t08-marker-duplicates.mjs
run t05-area-basis t05-area-basis.mjs
run e05-units e05-unit-pack-normalization.mjs
run t03 t03-sheet-set-totals.mjs
run t04 t04-area-deductions.mjs
run t11 t11-stock-lengths-packs.mjs
echo "CHAIN DONE"
