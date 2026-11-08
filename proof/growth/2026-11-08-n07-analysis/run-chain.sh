#!/bin/bash
# N-07 analysis, 2026-11-08: the cited N-07 journeys run on the tip as BYTE-IDENTICAL copies, one browser job at a time, against my own dev server (port 8127):
#   export PATH="$PWD/node_modules/.bin:$PATH"; node scripts/with-app-env.mjs vite dev --host 127.0.0.1 --port 8127
# Each copy sits at the same depth in its own folder as the original did in its package, so what it resolves from its own location is unchanged. Each run is bounded by `timeout`
# and keeps its console next to the harness as <harness>.out.txt.
set -u
BASE="${1:-http://127.0.0.1:8127/}"
cd "$(dirname "$0")/.."
runone() { local dir="$1" file="$2"; ( cd "2026-11-08-n07-analysis-$dir" && timeout 900 node "$file" "$BASE" > "$file.out.txt" 2>&1; echo "DONE $dir $file exit $?" ); }
runone wave1/browser n07-wave1.mjs
runone audit-fixes/h1/browser phase-audit-wave1.mjs
runone wording/h1 three-phase-wording.mjs
runone boards-import/browser n07-boards-import.mjs
runone schedule-reproof/h1/browser phase-schedule.mjs
runone schedule-reproof/h1 three-phase-wording.mjs
echo "CHAIN DONE"
