#!/bin/bash
# U-05 analysis: the a11y scan, final version (controls-only label-in-name, skip link), after the cue probe.
set -u
S="C:/Users/danie/AppData/Local/Temp/claude/5ee0d2b9570e4824/a9a3e1d6-025b-482e-9f2d-c7f299dc2fe4/scratchpad"
until grep -q "^PROBES7 DONE" "$S/chain-u05-probes7.log" 2>/dev/null; do sleep 5; done
cd "C:/repos/xray-engine-w-editor/proof/growth/2026-11-09-u05-analysis-a11y/browser"
export PATH="/c/repos/xray-engine-w-editor/node_modules/.bin:$PATH"
BASE="${1:-http://127.0.0.1:8127/}"
mv a11y-scan-tip.json a11y-scan-tip-before-label-fix.json; mv a11y-scan-tip.out.txt a11y-scan-tip-before-label-fix.out.txt
t0=$(date +%s); timeout 1200 node a11y-scan.mjs "$BASE" --tag=tip > a11y-scan-tip.out.txt 2>&1; echo "DONE a11y-scan-4 exit $? in $(( $(date +%s) - t0 )) s"
echo "PROBES8 DONE"
