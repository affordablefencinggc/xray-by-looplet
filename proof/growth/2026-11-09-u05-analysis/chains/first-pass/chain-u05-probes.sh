#!/bin/bash
# U-05 analysis: the new probes, one browser job at a time, after the four cited journeys have finished (their chain log says CHAIN DONE).
set -u
S="C:/Users/danie/AppData/Local/Temp/claude/5ee0d2b9570e4824/a9a3e1d6-025b-482e-9f2d-c7f299dc2fe4/scratchpad"
until grep -q "^CHAIN DONE" "$S/chain-u05-cited-1109.log" 2>/dev/null; do sleep 5; done
cd "C:/repos/xray-engine-w-editor"
export PATH="$PWD/node_modules/.bin:$PATH"
BASE="${1:-http://127.0.0.1:8127/}"
G="proof/growth"
job() { local label="$1" dir="$2"; shift 2; ( cd "$dir" && t0=$(date +%s); timeout 1500 "$@"; echo "DONE $label exit $? in $(( $(date +%s) - t0 )) s" ); }
job a11y-scan "$G/2026-11-09-u05-analysis-a11y/browser" bash -c "node a11y-scan.mjs '$BASE' --tag=tip > a11y-scan-tip.out.txt 2>&1"
job looks "$G/2026-11-09-u05-analysis-looks/browser" bash -c "node looks.mjs '$BASE' --tag=tip > looks-tip.out.txt 2>&1"
job keyboard-only "$G/2026-11-08-u05-analysis-keyboard-only/browser" bash -c "node keyboard-only-journey.mjs '$BASE' --tag=tip --shots > keyboard-only-tip.out.txt 2>&1"
echo "PROBES DONE"
