#!/bin/bash
# Q-11 break B1 (build side): reference build A2 of the clean tree at HEAD, then the same tree with ONE changed byte in src/studio/sourceIdentityLabel.ts (build C), recorded, verified against A2, compared, and the byte put back.
SC=/c/Users/danie/AppData/Local/Temp/claude/5ee0d2b9570e4824/bc361688-47f6-4778-b8f3-d5d0329fd4be/scratchpad/q11
O=$SC/out-b1; BK=$SC/breaks-b1
cd /c/repos/xray-engine-w-services || exit 1
P=proof/growth/2026-11-09-q11-evidence-integrity
R=$P/q11-reproduce.mjs
rm -rf $O $BK; mkdir -p $O $BK
echo "HEAD $(git rev-parse HEAD); tree changes before A2: $(git status --porcelain | wc -l); start $(date '+%H:%M:%S')" > $O/order.log
node $R build A2 --out=$O > $O/A2-step.log 2>&1; echo "A2 build exit $? at $(date '+%H:%M:%S')" >> $O/order.log
node $P/browser/apply-break.mjs apply B1-one-source-byte $BK > $O/apply.json 2>&1; echo "apply B1 exit $?; tree changes now: $(git status --porcelain | wc -l): $(git status --porcelain | tr '\n' ' ')" >> $O/order.log
node $R build C --out=$O > $O/C-step.log 2>&1; echo "C build exit $? at $(date '+%H:%M:%S')" >> $O/order.log
node $R verify A2 --out=$O > $O/verify-C-against-A2-step.log 2>&1; echo "verify (build C against A2) exit $? at $(date '+%H:%M:%S')" >> $O/order.log
node $R compare A2 C --out=$O > $O/compare-A2-C-step.log 2>&1; echo "compare A2 C exit $? at $(date '+%H:%M:%S')" >> $O/order.log
node $P/browser/apply-break.mjs restore B1-one-source-byte $BK > $O/restore.json 2>&1; echo "restore exit $?; tree changes after restore: $(git status --porcelain | wc -l)" >> $O/order.log
echo done >> $O/order.log
