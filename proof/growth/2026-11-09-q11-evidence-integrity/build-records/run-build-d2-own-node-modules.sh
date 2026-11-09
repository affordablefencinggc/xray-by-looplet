#!/bin/bash
# Q-11: build D2 = the same commit as A in the second folder, whose node_modules is now a real copy (robocopy of the first folder's, 46k files, nothing downloaded or installed). Recorded and verified against A.
O=/c/Users/danie/AppData/Local/Temp/claude/5ee0d2b9570e4824/bc361688-47f6-4778-b8f3-d5d0329fd4be/scratchpad/q11/out
D=/c/repos/xray-engine-w-q11d
cd $D || exit 1
echo "folder $D; commit $(git rev-parse HEAD); tree changes $(git status --porcelain | wc -l); node_modules a link: $(test -L node_modules && echo yes || echo no); vite present: $(test -f node_modules/vite/bin/vite.js && echo yes); files $(find node_modules -type f | wc -l); start $(date '+%H:%M:%S')" > $O/D2-order.log
( time npm run build ) > $O/D2-build.log 2>&1; echo "D2 build exit $? at $(date '+%H:%M:%S')" >> $O/D2-order.log
node scripts/build-identity.mjs record --to $O/D2-identity.json > $O/D2-record.log 2>&1; echo "D2 record exit $? at $(date '+%H:%M:%S')" >> $O/D2-order.log
node scripts/build-identity.mjs verify $O/A-identity.json > $O/verify-D2-against-A.log 2>&1; echo "verify D2 against A exit $? at $(date '+%H:%M:%S')" >> $O/D2-order.log
cd /c/repos/xray-engine-w-services && node proof/growth/2026-11-09-q11-evidence-integrity/q11-reproduce.mjs compare A D --out=$O > $O/compare-A-D2-step.log 2>&1; echo "compare A D2 exit $? at $(date '+%H:%M:%S') (the driver names this build D; the tree compared is the second folder's now-current output)" >> $O/D2-order.log
echo done >> $O/D2-order.log
