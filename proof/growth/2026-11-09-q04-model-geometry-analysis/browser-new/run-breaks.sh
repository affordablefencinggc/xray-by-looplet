#!/bin/bash
# Q-04 design-faults journey: four one-line source breaks in modelCheck.ts, each run alone at both sizes, the source restored byte for byte after each.
# usage: [BREAKS="1 2 3 4"] bash run-breaks.sh <log dir>   (the dev server on 8121 must be running; modelCheck.ts is claimed on the board by the caller)
BREAKS=${BREAKS:-"1 2 3 4"}
want() { [[ " $BREAKS " == *" $1 "* ]]; }
cd /c/repos/xray-engine-w-services || exit 1
LD=$1; mkdir -p $LD
J=proof/growth/2026-11-09-q04-model-geometry-analysis/browser-new/q04-design-faults-journey.mjs
F=src/studio/architect/modelCheck.ts
cp $F $LD/modelCheck.ts.orig
echo "original: modelCheck $(git hash-object $F)" > $LD/breaks-run.txt
run() { name=$1; for vp in desktop tablet; do node $J http://127.0.0.1:8121/ --tag=break-$name --viewport=$vp > $LD/break-$name-$vp.log 2>&1; echo "$name $vp exit $?" >> $LD/breaks-run.txt; done; }
restore() { cp $LD/modelCheck.ts.orig $F; echo "$1 restored: modelCheck $(git hash-object $F) | git status src: $(git status --porcelain -- src | wc -l) files" >> $LD/breaks-run.txt; }
applied() { echo "break $1 applied: $(git hash-object $F); changed lines $(git diff --numstat --ignore-cr-at-eol -- $F | cut -f1,2 | tr '\t' '/')" >> $LD/breaks-run.txt; }
if want 1; then sed -i '79s/const same = .*;$/const same = false;/' $F; applied 1; sleep 3; run duplicate-test-off; restore break1; fi
if want 2; then sed -i '181s/const overlap = sharedArea(a.points, b.points);/const overlap = 0;/' $F; applied 2; sleep 3; run slab-overlap-off; restore break2; fi
if want 3; then sed -i '150s/clear: Math.max(0, gap - wallThickness(other) \/ 2)/clear: gap/' $F; applied 3; sleep 3; run clear-distance-wrong; restore break3; fi
if want 4; then sed -i '89s/const listed = faceM2(a) + faceM2(b), drawn/const listed = faceM2(a), drawn/' $F; applied 4; sleep 3; run listed-area-counts-one-wall; restore break4; fi
echo done >> $LD/breaks-run.txt
