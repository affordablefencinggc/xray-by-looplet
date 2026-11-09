#!/bin/bash
# F12 fix (2026-11-10): the size matrix on the committed fix tree and with the sheet cut out by route override (the tip's behaviour), uncalibrated and calibrated, real taps on Zoom in and Snap. One browser job at a time against MY dev server (port 8127).
set -u
BASE="${1:-http://127.0.0.1:8127/}"
export PATH="C:/repos/xray-engine-w-editor/node_modules/.bin:$PATH"
cd C:/repos/xray-engine-w-editor/proof/growth/2026-11-10-f12-fix/browser
echo "HEAD $(git rev-parse --short HEAD); src status: $(git status --porcelain -- ../../../../src | wc -l) uncommitted line(s)"
test -z "$(git status --porcelain -- ../../../../src)" || { echo "src has uncommitted changes; refusing"; echo "FINAL MATRIX CHAIN DONE"; exit 2; }
until [ "$(curl -s -o /dev/null -w '%{http_code}' "$BASE")" = "200" ]; do sleep 2; done
job() { local label="$1"; shift; t0=$(date +%s); timeout 1700 "$@"; echo "DONE $label exit $? in $(( $(date +%s) - t0 )) s"; }
job fix-uncal bash -c "node toolbar-reach.mjs '$BASE' --tag=fix-uncal --taps > toolbar-reach-fix-uncal.out.txt 2>&1"
job tip-uncal bash -c "node toolbar-reach.mjs '$BASE' --tag=tip-uncal --cut-sheet --taps > toolbar-reach-tip-uncal.out.txt 2>&1"
job fix-cal bash -c "node toolbar-reach.mjs '$BASE' --tag=fix-cal --calibrate --taps > toolbar-reach-fix-cal.out.txt 2>&1"
job tip-cal bash -c "node toolbar-reach.mjs '$BASE' --tag=tip-cal --cut-sheet --calibrate --taps > toolbar-reach-tip-cal.out.txt 2>&1"
echo "FINAL MATRIX CHAIN DONE"
