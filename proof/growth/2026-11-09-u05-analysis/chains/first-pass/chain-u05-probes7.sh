#!/bin/bash
# U-05 analysis: the forced-colors pixel cue measurement, after the third keyboard-only run.
set -u
S="C:/Users/danie/AppData/Local/Temp/claude/5ee0d2b9570e4824/a9a3e1d6-025b-482e-9f2d-c7f299dc2fe4/scratchpad"
until grep -q "^PROBES6 DONE" "$S/chain-u05-probes6.log" 2>/dev/null; do sleep 5; done
cd "C:/repos/xray-engine-w-editor/proof/growth/2026-11-09-u05-analysis-looks/browser"
export PATH="/c/repos/xray-engine-w-editor/node_modules/.bin:$PATH"
t0=$(date +%s); timeout 1200 node forced-cues.mjs "${1:-http://127.0.0.1:8127/}" --tag=tip > forced-cues-tip.out.txt 2>&1; echo "DONE forced-cues exit $? in $(( $(date +%s) - t0 )) s"
echo "PROBES7 DONE"
