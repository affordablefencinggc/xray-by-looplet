#!/bin/bash
# U-05 analysis: the collecting copy of the focus walk, after the other probes.
set -u
S="C:/Users/danie/AppData/Local/Temp/claude/5ee0d2b9570e4824/a9a3e1d6-025b-482e-9f2d-c7f299dc2fe4/scratchpad"
until grep -q "^PROBES DONE" "$S/chain-u05-probes.log" 2>/dev/null; do sleep 5; done
cd "C:/repos/xray-engine-w-editor/proof/growth/2026-11-09-u05-analysis-focus-collect/browser"
export PATH="/c/repos/xray-engine-w-editor/node_modules/.bin:$PATH"
t0=$(date +%s); timeout 1500 node focus-walk.mjs "${1:-http://127.0.0.1:8127/}" > focus-walk-collect.out.txt 2>&1; echo "DONE focus-collect exit $? in $(( $(date +%s) - t0 )) s"
echo "PROBES2 DONE"
