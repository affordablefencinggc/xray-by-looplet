#!/bin/bash
# F12 analysis (2026-11-10): the toolbar reach probe on the merged tip (ddad18713 + this proof), then the pre-pin state, one browser job at a time against MY dev server (port 8127).
set -u
BASE="${1:-http://127.0.0.1:8127/}"
export PATH="C:/repos/xray-engine-w-editor/node_modules/.bin:$PATH"
cd C:/repos/xray-engine-w-editor/proof/growth/2026-11-10-f12-analysis/probe
echo "HEAD $(git rev-parse --short HEAD); src status: $(git status --porcelain -- ../../../../src | wc -l) uncommitted line(s)"
until [ "$(curl -s -o /dev/null -w '%{http_code}' "$BASE")" = "200" ]; do sleep 2; done
job() { local label="$1"; shift; t0=$(date +%s); timeout 1700 "$@"; echo "DONE $label exit $? in $(( $(date +%s) - t0 )) s"; }
job tip-sizes bash -c "node toolbar-reach.mjs '$BASE' --tag=tip > toolbar-reach-tip.out.txt 2>&1"
job tip-screens bash -c "node toolbar-reach.mjs '$BASE' --tag=tip-screens --sizes=834x1112,1280x800 --screens --shots > toolbar-reach-tip-screens.out.txt 2>&1"
job pre-pin bash -c "node toolbar-reach.mjs '$BASE' --tag=pre-pin --pre-pin --sizes=768x1024,820x1180,834x1112,912x1368,1280x800 > toolbar-reach-pre-pin.out.txt 2>&1"
echo "FINAL REACH CHAIN DONE"
