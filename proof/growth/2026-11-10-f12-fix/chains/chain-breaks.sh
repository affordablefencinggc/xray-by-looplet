#!/bin/bash
# F12 fix (2026-11-10): deliberate breaks of the sheet's rule, by route override on MY dev server (the sheet cut out, a broken variant appended), each judged against the tip-state matrix by compare-f12.mjs --expect-red.
# Waits for the matrix chain to finish first: one browser job at a time.
set -u
BASE="${1:-http://127.0.0.1:8127/}"
export PATH="C:/repos/xray-engine-w-editor/node_modules/.bin:$PATH"
cd C:/repos/xray-engine-w-editor/proof/growth/2026-11-10-f12-fix/browser
until grep -q "FINAL MATRIX CHAIN DONE" ../chains/chain-matrix.log; do sleep 5; done
SIZES=834x1112,800x850,800x800,820x1180,760x1000,1024x768,1280x800
for v in shrink0 minheight360 wrongpane landscape height1200 phone; do
  t0=$(date +%s)
  timeout 900 node toolbar-reach.mjs "$BASE" --tag=break-$v --cut-sheet --css=variants/break-$v.css --sizes=$SIZES > toolbar-reach-break-$v.out.txt 2>&1
  echo "DONE break-$v exit $? in $(( $(date +%s) - t0 )) s"
  node compare-f12.mjs --fix=toolbar-reach-break-$v.json --tip=toolbar-reach-tip-uncal.json --expect-red > compare-break-$v.out.txt 2>&1
  tail -2 compare-break-$v.out.txt
done
echo "FINAL BREAKS CHAIN DONE"
