#!/bin/bash
# R-14 recorded-exports journey: four one-line source breaks, each run alone at both sizes, the source restored byte for byte after each.
# usage: [BREAKS="1 2 3 4"] bash run-breaks.sh <log dir>   (the dev server on 8121 must be running; the two files are claimed on the board by the caller)
BREAKS=${BREAKS:-"1 2 3 4"}
want() { [[ " $BREAKS " == *" $1 "* ]]; }
cd /c/repos/xray-engine-w-services || exit 1
LD=$1; mkdir -p $LD
J=proof/growth/2026-11-08-r14-export-a11y-analysis/browser-new/r14-recorded-exports-journey.mjs
RENDER=src/studio/RenderStudio.tsx; BUILDING=src/studio/SourceBuildingViewer.tsx
for f in $RENDER $BUILDING; do cp $f $LD/$(basename $f).orig; done
echo "originals: render $(git hash-object $RENDER) building $(git hash-object $BUILDING)" > $LD/breaks-run.txt
run() { name=$1; for vp in desktop tablet; do node $J http://127.0.0.1:8121/ --tag=break-$name --viewport=$vp > $LD/break-$name-$vp.log 2>&1; echo "$name $vp exit $?" >> $LD/breaks-run.txt; done; }
restore() { for f in $RENDER $BUILDING; do cp $LD/$(basename $f).orig $f; done; echo "$1 restored: render $(git hash-object $RENDER) building $(git hash-object $BUILDING) | git status src: $(git status --porcelain -- src | wc -l) files" >> $LD/breaks-run.txt; }
applied() { echo "break $1 applied: $(git hash-object $2); changed lines $(git diff --numstat --ignore-cr-at-eol -- $2 | cut -f1,2 | tr '\t' '/')" >> $LD/breaks-run.txt; }

if want 1; then
  sed -i '79s/camera: captured.camera,/camera: null,/' $RENDER
  applied 1 $RENDER; sleep 3; run brief-camera-dropped; restore break1
fi
if want 2; then
  sed -i '80s/modelView: captured,/modelView: { ...captured, visibility: { hidden: [] } },/' $RENDER
  applied 2 $RENDER; sleep 3; run brief-set-dropped; restore break2
fi
if want 3; then
  sed -i '729s/(recordedView ? "-recorded-view.png" : "-reconstruction.png")/"-reconstruction.png"/' $BUILDING
  applied 3 $BUILDING; sleep 3; run recorded-png-keeps-the-plain-name; restore break3
fi
if want 4; then
  sed -i '147s/<button type="button" className="pill inline-flex items-center gap-1.5" onClick={handleExportBrief}/<button type="button" tabIndex={-1} className="pill inline-flex items-center gap-1.5" onClick={handleExportBrief}/' $RENDER
  applied 4 $RENDER; sleep 3; run brief-not-tabbable; restore break4
fi
echo done >> $LD/breaks-run.txt
