#!/bin/bash
# Q-07 analysis (2026-11-10): FINAL runs with the unmodified shared SC-10 seed and the harness UUID supplier id: the edit matrix (project and design exports) at both sizes, the worksheet link journey at both sizes, then the phone look (390x844). One browser job at a time against MY dev server (port 8127).
set -u
BASE="${1:-http://127.0.0.1:8127/}"
export PATH="C:/repos/xray-engine-w-editor/node_modules/.bin:$PATH"
cd C:/repos/xray-engine-w-editor/proof/growth/2026-11-10-q07-analysis/browser
echo "HEAD $(git rev-parse --short HEAD); src status: $(git status --porcelain -- ../../../../src | wc -l) uncommitted line(s)"
until [ "$(curl -s -o /dev/null -w '%{http_code}' "$BASE")" = "200" ]; do sleep 2; done
job() { local label="$1"; shift; t0=$(date +%s); timeout 1700 "$@"; echo "DONE $label exit $? in $(( $(date +%s) - t0 )) s"; }
job edit-matrix-desktop bash -c "node q07-edit-matrix.mjs '$BASE' --tag=desktop --vp=desktop > q07-edit-matrix-desktop.out.txt 2>&1"
job edit-matrix-tablet bash -c "node q07-edit-matrix.mjs '$BASE' --tag=tablet --vp=tablet > q07-edit-matrix-tablet.out.txt 2>&1"
job worksheet-link bash -c "node q07-worksheet-link.mjs '$BASE' --tag=both > q07-worksheet-link-both.out.txt 2>&1"
job worksheet-link-phone bash -c "node q07-worksheet-link.mjs '$BASE' --tag=phone --vp=phone > q07-worksheet-link-phone.out.txt 2>&1"
echo "FINAL Q07 MATRIX CHAIN DONE"
