#!/bin/bash
# Q-07 analysis (2026-11-10): the three cited Q-07 journeys, byte-identical copies, on the tip, one browser job at a time against MY dev server (port 8127).
set -u
BASE="${1:-http://127.0.0.1:8127/}"
export PATH="C:/repos/xray-engine-w-editor/node_modules/.bin:$PATH"
cd C:/repos/xray-engine-w-editor/proof/growth/2026-11-10-q07-analysis-cited/browser
echo "HEAD $(git rev-parse --short HEAD); src status: $(git status --porcelain -- ../../../../src | wc -l) uncommitted line(s)"
until [ "$(curl -s -o /dev/null -w '%{http_code}' "$BASE")" = "200" ]; do sleep 2; done
job() { local label="$1"; shift; t0=$(date +%s); timeout 1700 "$@"; echo "DONE $label exit $? in $(( $(date +%s) - t0 )) s"; }
job export-staleness bash -c "node q07-export-staleness.mjs '$BASE' > q07-export-staleness.out.txt 2>&1"
job cad-exports bash -c "node q07-cad-exports.mjs '$BASE' > q07-cad-exports.out.txt 2>&1"
job heading-consistency bash -c "node q07.mjs '$BASE' > q07.out.txt 2>&1"
echo "FINAL CITED CHAIN DONE"
