#!/bin/bash
# U-06 fixes, the ripple check the chief asked for: the cited T-14 journey (the Choose box) and one journey that uses the header actions (the U-02 command palette), run unchanged (byte-identical copies in new folders)
# at desktop 1280x800 and tablet 834x1112, on the fix, one browser job at a time. Starts when the derived-journey chain has finished.
set -u
S="C:/Users/danie/AppData/Local/Temp/claude/5ee0d2b9570e4824/a9a3e1d6-025b-482e-9f2d-c7f299dc2fe4/scratchpad"
until grep -q "^CHAIN DONE" "$S/chain-u06fix-journey.log" 2>/dev/null; do sleep 5; done
cd "C:/repos/xray-engine-w-editor"
export PATH="$PWD/node_modules/.bin:$PATH"
BASE="${1:-http://127.0.0.1:8127/}"
git status --porcelain -- src | sed 's/^/src status: /'
( cd proof/growth/2026-11-08-u06-fix-ripple/browser && t0=$(date +%s); timeout 1700 node t14-batch.mjs "$BASE" --vp=desktop > t14-batch-desktop.out.txt 2>&1; echo "DONE t14-desktop exit $? in $(( $(date +%s) - t0 )) s" )
( cd proof/growth/2026-11-08-u06-fix-ripple/browser && t0=$(date +%s); timeout 1700 node t14-batch.mjs "$BASE" --vp=tablet > t14-batch-tablet.out.txt 2>&1; echo "DONE t14-tablet exit $? in $(( $(date +%s) - t0 )) s" )
( cd proof/growth/2026-11-08-u06-fix-ripple-header/browser && t0=$(date +%s); timeout 1700 node u02-command-palette.mjs "$BASE" > u02-command-palette.out.txt 2>&1; echo "DONE u02-palette exit $? in $(( $(date +%s) - t0 )) s" )
echo "CHAIN DONE"
