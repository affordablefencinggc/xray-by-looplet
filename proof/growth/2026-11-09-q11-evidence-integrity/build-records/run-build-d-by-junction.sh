#!/bin/bash
# Q-11: the same commit built in a second folder (a sibling clone, node_modules by junction to the first folder's: reused, nothing installed), recorded, and verified against build A's record.
O=/c/Users/danie/AppData/Local/Temp/claude/5ee0d2b9570e4824/bc361688-47f6-4778-b8f3-d5d0329fd4be/scratchpad/q11/out
D=/c/repos/xray-engine-w-q11d
cd $D || exit 1
echo "folder $D; commit $(git rev-parse HEAD); tree changes $(git status --porcelain | wc -l); node_modules junction target present: $(test -f node_modules/vite/bin/vite.js && echo yes); start $(date '+%H:%M:%S')" > $O/D-order.log
( time npm run build ) > $O/D-build.log 2>&1; echo "D build exit $? at $(date '+%H:%M:%S')" >> $O/D-order.log
node scripts/build-identity.mjs record --to $O/D-identity.json > $O/D-record.log 2>&1; echo "D record exit $? at $(date '+%H:%M:%S')" >> $O/D-order.log
node scripts/build-identity.mjs verify $O/A-identity.json > $O/verify-D-against-A.log 2>&1; echo "verify D against A exit $? at $(date '+%H:%M:%S')" >> $O/D-order.log
cd /c/repos/xray-engine-w-services && node proof/growth/2026-11-09-q11-evidence-integrity/q11-reproduce.mjs compare A D --out=$O > $O/compare-A-D-step.log 2>&1; echo "compare A D exit $? at $(date '+%H:%M:%S')" >> $O/D-order.log
echo done >> $O/D-order.log
