#!/bin/bash
# Q-11: build D3 = the second folder again, but with the tool caches that the node_modules copy brought along (node_modules/.nitro, .vite, .vite-temp, .cache) deleted first, so nothing can be served from the first folder's cache.
O=/c/Users/danie/AppData/Local/Temp/claude/5ee0d2b9570e4824/bc361688-47f6-4778-b8f3-d5d0329fd4be/scratchpad/q11/out
D=/c/repos/xray-engine-w-q11d
cd $D || exit 1
for c in .nitro .vite .vite-temp .cache; do test -L node_modules/$c && { echo "node_modules/$c is a link, stopping"; exit 1; }; done
echo "folder $D; commit $(git rev-parse HEAD); tree changes $(git status --porcelain | wc -l); caches before: $(ls -d node_modules/.nitro node_modules/.vite node_modules/.vite-temp node_modules/.cache 2>/dev/null | tr '\n' ' ')" > $O/D3-order.log
rm -rf node_modules/.nitro node_modules/.vite node_modules/.vite-temp node_modules/.cache
echo "caches after delete: $(ls -d node_modules/.nitro node_modules/.vite node_modules/.vite-temp node_modules/.cache 2>/dev/null | wc -l) remain; start $(date '+%H:%M:%S')" >> $O/D3-order.log
( time npm run build ) > $O/D3-build.log 2>&1; echo "D3 build exit $? at $(date '+%H:%M:%S')" >> $O/D3-order.log
node scripts/build-identity.mjs record --to $O/D3-identity.json > $O/D3-record.log 2>&1; echo "D3 record exit $? at $(date '+%H:%M:%S')" >> $O/D3-order.log
node scripts/build-identity.mjs verify $O/D2-identity.json > $O/verify-D3-against-D2.log 2>&1; echo "verify D3 against D2 exit $? at $(date '+%H:%M:%S')" >> $O/D3-order.log
node scripts/build-identity.mjs verify $O/A-identity.json > $O/verify-D3-against-A.log 2>&1; echo "verify D3 against A exit $? at $(date '+%H:%M:%S')" >> $O/D3-order.log
cd /c/repos/xray-engine-w-services && node proof/growth/2026-11-09-q11-evidence-integrity/q11-reproduce.mjs compare D2 D3 --out=$O > $O/compare-D2-D3-step.log 2>&1; echo "compare D2 D3 exit $? at $(date '+%H:%M:%S')" >> $O/D3-order.log
echo done >> $O/D3-order.log
