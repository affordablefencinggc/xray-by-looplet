#!/bin/bash
# N-01 fix, 2026-11-08: the browser replays after the fixes, one browser job at a time, against my own dev server (port 8127) started from this branch:
#   export PATH="$PWD/node_modules/.bin:$PATH"; node scripts/with-app-env.mjs vite dev --host 127.0.0.1 --port 8127
# 1. Walk 38 (label fit), the unchanged harness: the replay the chief asked for. 2. the label sweep probe (headless Chromium, no server needed), the same file as in the analysis, now on the fixed source.
# 3. the rename scenario, updated for the fix (derived copy, exact diff). 4. Walk 39 item B, the unchanged harness, as a ripple check on the supply-to-board path (its nodes are drawn by the same code).
set -u
BASE="${1:-http://127.0.0.1:8127/}"
cd "$(dirname "$0")/.."
echo "== Walk 38 replay"
( cd 2026-11-08-n01-fix-labels/walk-38 && timeout 900 node labels.mjs "$BASE" "$PWD/out" > labels.mjs.out.txt 2>&1; echo "DONE walk-38 exit $?" )
echo "== sweep"
( cd .. && cd .. && timeout 600 node --experimental-strip-types --no-warnings proof/growth/2026-11-08-n01-fix-labels/probe/label-overrun-sweep.ts > proof/growth/2026-11-08-n01-fix-labels/probe/label-overrun-sweep.console.txt 2>&1; echo "DONE sweep exit $?" )
echo "== rename scenario"
( cd 2026-11-08-n01-fix-rename/h1 && timeout 900 node n01-rename-scenario.mjs "$BASE" > n01-rename-scenario.mjs.out.txt 2>&1; echo "DONE rename-scenario exit $?" )
echo "== Walk 39 B ripple"
( cd 2026-11-08-n01-fix-labels/ripple-walk39-b/h1 && timeout 900 node walk39-b.mjs "$BASE" "$PWD/out" green > walk39-b.mjs.out.txt 2>&1; echo "DONE walk39-b exit $?" )
echo "CHAIN DONE"
