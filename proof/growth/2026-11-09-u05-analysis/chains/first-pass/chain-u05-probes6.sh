#!/bin/bash
# U-05 analysis: the keyboard-only journey, third run (field order and settle wait corrected), after the a11y scans.
set -u
S="C:/Users/danie/AppData/Local/Temp/claude/5ee0d2b9570e4824/a9a3e1d6-025b-482e-9f2d-c7f299dc2fe4/scratchpad"
until grep -q "^PROBES5 DONE" "$S/chain-u05-probes5.log" 2>/dev/null; do sleep 5; done
cd "C:/repos/xray-engine-w-editor/proof/growth/2026-11-08-u05-analysis-keyboard-only/browser"
export PATH="/c/repos/xray-engine-w-editor/node_modules/.bin:$PATH"
t0=$(date +%s); timeout 1500 node keyboard-only-journey.mjs "${1:-http://127.0.0.1:8127/}" --tag=tip3 --shots > keyboard-only-tip3.out.txt 2>&1; echo "DONE keyboard-only-3 exit $? in $(( $(date +%s) - t0 )) s"
echo "PROBES6 DONE"
