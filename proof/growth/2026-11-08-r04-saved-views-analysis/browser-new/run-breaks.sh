#!/bin/bash
# R-04 drawing-sets journey: four one-line source breaks, each run alone at both sizes (both walks), the source restored byte for byte after each.
# usage: [BREAKS="1 2 3 4"] bash run-breaks.sh <log dir>   (the dev server on 8121 must be running; the three files are claimed on the board by the caller)
BREAKS=${BREAKS:-"1 2 3 4"}
want() { [[ " $BREAKS " == *" $1 "* ]]; }
cd /c/repos/xray-engine-w-services || exit 1
LD=$1; mkdir -p $LD
J=proof/growth/2026-11-08-r04-saved-views-analysis/browser-new/r04-drawing-sets-journey.mjs
VIEWER=src/studio/SourceModelViewer.tsx; TRACE=src/studio/traceRecord.ts; SNAP=src/studio/modelViewSnapshot.ts
for f in $VIEWER $TRACE $SNAP; do cp $f $LD/$(basename $f).orig; done
echo "originals: viewer $(git hash-object $VIEWER) traceRecord $(git hash-object $TRACE) snapshot $(git hash-object $SNAP)" > $LD/breaks-run.txt
run() { name=$1; for vp in desktop tablet; do node $J http://127.0.0.1:8121/ --tag=break-$name --viewport=$vp > $LD/break-$name-$vp.log 2>&1; echo "$name $vp exit $?" >> $LD/breaks-run.txt; done; }
restore() { for f in $VIEWER $TRACE $SNAP; do cp $LD/$(basename $f).orig $f; done; echo "$1 restored: viewer $(git hash-object $VIEWER) traceRecord $(git hash-object $TRACE) snapshot $(git hash-object $SNAP) | git status src: $(git status --porcelain -- src | wc -l) files" >> $LD/breaks-run.txt; }

if want 1; then
  sed -i 's/setVisibility(restoredVisibility.hidden.length || pending.view.roof ? restoredVisibility : { hidden: \["kind:roof"\] });/void restoredVisibility;/' $VIEWER
  echo "break 1 applied: viewer $(git hash-object $VIEWER); changed lines $(git diff --numstat --ignore-cr-at-eol -- $VIEWER | cut -f1,2 | tr '\t' '/')" >> $LD/breaks-run.txt; sleep 3; run restore-sets-no-visibility; restore break1
fi

if want 2; then
  sed -i 's/    visibility: state.visibility,/    visibility: { hidden: [] },/' $TRACE
  echo "break 2 applied: traceRecord $(git hash-object $TRACE); changed lines $(git diff --numstat --ignore-cr-at-eol -- $TRACE | cut -f1,2 | tr '\t' '/')" >> $LD/breaks-run.txt; sleep 3; run record-drops-visibility; restore break2
fi

if want 3; then
  sed -i '252s/if (!storage ||/if (true || !storage ||/' $SNAP
  echo "break 3 applied: snapshot $(git hash-object $SNAP); changed lines $(git diff --numstat --ignore-cr-at-eol -- $SNAP | cut -f1,2 | tr '\t' '/')" >> $LD/breaks-run.txt; sleep 3; run reload-loses-record; restore break3
fi

if want 4; then
  sed -i 's/traceRestoreAction(pending, binding, traceMode, sceneDigest)/traceRestoreAction(pending, binding, traceMode, digestHeld?.digest ?? null)/' $VIEWER
  echo "break 4 applied: viewer $(git hash-object $VIEWER); changed lines $(git diff --numstat --ignore-cr-at-eol -- $VIEWER | cut -f1,2 | tr '\t' '/')" >> $LD/breaks-run.txt; sleep 3; run framing-digest-raw; restore break4
fi
echo done >> $LD/breaks-run.txt
