#!/bin/bash
# N-01 analysis, 2026-11-08: the cited N-01 journeys run on the tip, one browser job at a time, against my own dev server (port 8127):
#   export PATH="$PWD/node_modules/.bin:$PATH"; node scripts/with-app-env.mjs vite dev --host 127.0.0.1 --port 8127
# Eight run as BYTE-IDENTICAL copies in their own folders (proof/growth/2026-11-08-n01-analysis-<name>/, the same place in the folder as the original had in its package, so what they resolve from their own
# location is unchanged); the alias journey runs as a DERIVED copy (exact diff in its folder) because it hard-codes its output folder, asserts HEAD is a commit from 2026-10-31 and drives the multi-view-audit
# frame. Each run is bounded by `timeout` and keeps its console next to the harness as <harness>.out.txt.
set -u
BASE="${1:-http://127.0.0.1:8127/}"
cd "$(dirname "$0")/.."
runone() { local dir="$1" sub="$2" file="$3"; shift 3; ( cd "2026-11-08-n01-analysis-$dir/$sub" && timeout 900 node "$file" "$@" > "$file.out.txt" 2>&1; echo "DONE $dir $file exit $?" ); }
runone mentions-import browser n01-mentions-import.mjs "$BASE"
runone edge-cases browser n01-edge-cases.mjs --url="$BASE"
runone label-fit . n01-label-fit.mjs "$BASE"
runone label-fit-2 walk-38 labels.mjs "$BASE" "$PWD/2026-11-08-n01-analysis-label-fit-2/walk-38/out"
runone register-edges h1 n01-register-edges.mjs "$BASE"
runone register-adoption h3 n01-register-adoption.mjs "$BASE"
runone walk39-a h1 item-a-proof.mjs "$BASE" "$PWD/2026-11-08-n01-analysis-walk39-a/h1/out" --green
runone walk39-b h1 walk39-b.mjs "$BASE" "$PWD/2026-11-08-n01-analysis-walk39-b/h1/out" green
runone alias-derived h1/browser n01-alias-proof.mjs "$BASE"
echo "CHAIN DONE"
