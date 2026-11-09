#!/bin/bash
# Q-11: the 2026-10-29 sequence on the tip: build A and record, flip one byte (must fail naming the file, pass once put back), build B and verify against A, compare A and B.
# Every output goes to a folder OUTSIDE the repository so the tree each build is made from stays the tree measured.
cd /c/repos/xray-engine-w-services || exit 1
O=/c/Users/danie/AppData/Local/Temp/claude/5ee0d2b9570e4824/bc361688-47f6-4778-b8f3-d5d0329fd4be/scratchpad/q11/out
rm -rf $O; mkdir -p $O
R=proof/growth/2026-11-09-q11-evidence-integrity/q11-reproduce.mjs
echo "tip $(git rev-parse HEAD) tree changes $(git status --porcelain | wc -l) start $(date '+%H:%M:%S')" > $O/order.log
node $R build A --out=$O > $O/A-step.log 2>&1; echo "A exit $? at $(date '+%H:%M:%S')" >> $O/order.log
node $R flip A --out=$O > $O/flip-step.log 2>&1; echo "flip exit $? at $(date '+%H:%M:%S')" >> $O/order.log
node $R build B --out=$O > $O/B-step.log 2>&1; echo "B exit $? at $(date '+%H:%M:%S')" >> $O/order.log
node $R verify A B --out=$O > $O/verify-step.log 2>&1; echo "verify exit $? at $(date '+%H:%M:%S')" >> $O/order.log
node $R compare A B --out=$O > $O/compare-step.log 2>&1; echo "compare exit $? at $(date '+%H:%M:%S')" >> $O/order.log
echo done >> $O/order.log
