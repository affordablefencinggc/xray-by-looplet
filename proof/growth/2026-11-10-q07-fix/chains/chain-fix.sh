#!/bin/bash
# Q-07 fix A (2026-11-10): the browser jobs on the committed fix tree, one at a time against MY dev server (port 8127):
# W4 harness at desktop and tablet (green), the phone look, six deliberate breaks (route-served, one per new check), then the ripple: the edit matrix re-run UNCHANGED (byte-identical copy), the three cited Q-07 journeys and the older consistency journey.
set -u
BASE="${1:-http://127.0.0.1:8127/}"
G="C:/repos/xray-engine-w-editor/proof/growth"
export PATH="C:/repos/xray-engine-w-editor/node_modules/.bin:$PATH"
cd C:/repos/xray-engine-w-editor
echo "HEAD $(git rev-parse --short HEAD); src status: $(git status --porcelain -- src | wc -l) uncommitted line(s)"
test -z "$(git status --porcelain -- src)" || { echo "src has uncommitted changes; refusing"; echo "FINAL FIX CHAIN DONE"; exit 2; }
until [ "$(curl -s -o /dev/null -w '%{http_code}' "$BASE")" = "200" ]; do sleep 2; done
job() { local label="$1" dir="$2"; shift 2; ( cd "$dir" && t0=$(date +%s); timeout 1700 "$@"; echo "DONE $label exit $? in $(( $(date +%s) - t0 )) s" ); }
W4="$G/2026-11-10-q07-fix/browser"; RP="$G/2026-11-10-q07-fix-ripple/browser"
job w4-fix "$W4" bash -c "node q07-fix-w4.mjs '$BASE' --tag=fix > q07-fix-w4-fix.out.txt 2>&1"
job w4-fix-phone "$W4" bash -c "node q07-fix-w4.mjs '$BASE' --tag=fix-phone --vp=phone > q07-fix-w4-fix-phone.out.txt 2>&1"
for b in b1 b2 b3 b4 b5 b6; do job break-$b "$W4" bash -c "node q07-fix-w4.mjs '$BASE' --tag=break-$b --vp=desktop --break=$b > q07-fix-w4-break-$b.out.txt 2>&1"; done
job matrix-desktop "$RP" bash -c "node q07-edit-matrix.mjs '$BASE' --tag=fix-desktop --vp=desktop > q07-edit-matrix-fix-desktop.out.txt 2>&1"
job matrix-tablet "$RP" bash -c "node q07-edit-matrix.mjs '$BASE' --tag=fix-tablet --vp=tablet > q07-edit-matrix-fix-tablet.out.txt 2>&1"
job cited-staleness "$RP" bash -c "node q07-export-staleness.mjs '$BASE' > q07-export-staleness.out.txt 2>&1"
job cited-cad "$RP" bash -c "node q07-cad-exports.mjs '$BASE' > q07-cad-exports.out.txt 2>&1"
job cited-heading "$RP" bash -c "node q07.mjs '$BASE' > q07.out.txt 2>&1"
job older-consistency "$RP" bash -c "node consistency.mjs '$BASE' > consistency.out.txt 2>&1"
echo "FINAL FIX CHAIN DONE"
