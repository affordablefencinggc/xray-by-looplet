#!/bin/bash
# F12 fix (2026-11-10): the ripple browser jobs on the committed fix tree, one at a time against MY dev server (port 8127), after the matrix and breaks chains: the cited D-02 journey (it presses Design > Source annotations at 1280x800 and 834x1112),
# the cited T-14 Choose-box journey at both sizes, the U-05 keyboard-only journey (it opens Design), then the captures to open (fix and tip-state, 390x844 look included).
set -u
BASE="${1:-http://127.0.0.1:8127/}"
G="C:/repos/xray-engine-w-editor/proof/growth"
export PATH="C:/repos/xray-engine-w-editor/node_modules/.bin:$PATH"
cd C:/repos/xray-engine-w-editor
until grep -q "FINAL BREAKS CHAIN DONE" "$G/2026-11-10-f12-fix/chains/chain-breaks.log"; do sleep 5; done
echo "HEAD $(git rev-parse --short HEAD); src status: $(git status --porcelain -- src | wc -l) uncommitted line(s)"
test -z "$(git status --porcelain -- src)" || { echo "src has uncommitted changes; refusing"; echo "FINAL F12FIX RIPPLE DONE"; exit 2; }
job() { local label="$1" dir="$2"; shift 2; ( cd "$dir" && t0=$(date +%s); timeout 1700 "$@"; echo "DONE $label exit $? in $(( $(date +%s) - t0 )) s" ); }
job d02 "$G/2026-11-10-f12-fix-ripple/browser" bash -c "node d02-rename.mjs '$BASE' > d02-rename.out.txt 2>&1"
job t14-desktop "$G/2026-11-10-f12-fix-ripple/browser" bash -c "node t14-batch.mjs '$BASE' --vp=desktop > t14-batch-desktop.out.txt 2>&1"
job t14-tablet "$G/2026-11-10-f12-fix-ripple/browser" bash -c "node t14-batch.mjs '$BASE' --vp=tablet > t14-batch-tablet.out.txt 2>&1"
job keyboard-only "$G/2026-11-10-f12-fix-ripple/browser" bash -c "node keyboard-only-journey.mjs '$BASE' --tag=final > keyboard-only-final.out.txt 2>&1"
S=834x1112,768x1024,800x850,820x1180,1280x800,390x844
job shots-fix-uncal "$G/2026-11-10-f12-fix/browser" bash -c "node toolbar-reach.mjs '$BASE' --tag=shots-fix-uncal --sizes=$S --shots > toolbar-reach-shots-fix-uncal.out.txt 2>&1"
job shots-fix-cal "$G/2026-11-10-f12-fix/browser" bash -c "node toolbar-reach.mjs '$BASE' --tag=shots-fix-cal --calibrate --sizes=$S --shots > toolbar-reach-shots-fix-cal.out.txt 2>&1"
job shots-tip-uncal "$G/2026-11-10-f12-fix/browser" bash -c "node toolbar-reach.mjs '$BASE' --tag=shots-tip-uncal --cut-sheet --sizes=834x1112,768x1024,800x850 --shots > toolbar-reach-shots-tip-uncal.out.txt 2>&1"
echo "FINAL F12FIX RIPPLE DONE"
