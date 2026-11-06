#!/bin/bash
# Interleaved A/B of the UNCHANGED B-11 multi-record harness (browser/DIAGNOSTIC-b11-listing-latency.mjs, cmp identical to proof/growth/2026-11-04-b11-killed-multirecord/browser/) against
# the recovery journal as it was before the fix (b16dee271) and as fixed (47757512c): unfixed, fixed, unfixed, fixed, ... on one machine state, no other source change between.
# Machine load (processor load %, node and chrome process counts, total node+chrome working set in MB) is sampled before and after every run.
#   bash run-ab.sh <pairs> <base url> <stop-after>
set -u
PAIRS=${1:-8}; URL=${2:-http://127.0.0.1:8124/}; STOP=${3:-4}
ROOT=/c/repos/xray-engine-w-plan
F=src/studio/persistence/recoveryJournal.ts
HERE=$ROOT/proof/growth/2026-11-06-b02-journal-ripple
OUT=$HERE/ab; mkdir -p "$OUT/logs-latency"
cd $ROOT
git show b16dee271:$F > "$OUT/recoveryJournal.unfixed.ts"
git show 47757512cd856302e8018d25e77904aac453ed84:$F > "$OUT/recoveryJournal.fixed.ts"
FIXED_SHA=$(sha256sum "$OUT/recoveryJournal.fixed.ts" | cut -c1-16); UNFIXED_SHA=$(sha256sum "$OUT/recoveryJournal.unfixed.ts" | cut -c1-16)
load() { powershell -NoProfile -Command '$l=(Get-CimInstance Win32_Processor | Measure-Object LoadPercentage -Average).Average; $n=@(Get-Process node -ErrorAction SilentlyContinue); $c=@(Get-Process chrome -ErrorAction SilentlyContinue); $mb=[math]::Round((($n+$c) | Measure-Object WorkingSet64 -Sum).Sum/1MB); "cpu=$l node=$($n.Count) chrome=$($c.Count) ws_mb=$mb"' | tr -d '\r'; }
echo "run,tree,start,load_before,load_after,seconds,verdict,failed_check,listing_latency" > "$OUT/latency-results.csv"
echo "fixed sha $FIXED_SHA unfixed sha $UNFIXED_SHA" > "$OUT/latency-trees.txt"
for i in $(seq 1 $PAIRS); do
  for tree in unfixed fixed; do
    cp "$OUT/recoveryJournal.$tree.ts" $F
    got=$(sha256sum $F | cut -c1-16); want=$([ $tree = fixed ] && echo $FIXED_SHA || echo $UNFIXED_SHA)
    [ "$got" = "$want" ] || { echo "tree mismatch before run $i $tree"; exit 1; }
    sleep 4
    lb=$(load); t0=$(date +%s)
    ( cd $HERE/browser && node DIAGNOSTIC-b11-listing-latency.mjs "$URL" --stop-after=$STOP > "$OUT/logs-latency/run$(printf %02d $i)-$tree.txt" 2>&1 )
    t1=$(date +%s); la=$(load)
    verdict=$(grep -h "multi-record" "$OUT/logs-latency/run$(printf %02d $i)-$tree.txt" | cut -c1-200 | tr ',' ';')
    failed=$(grep -h "FAILED" "$OUT/logs-latency/run$(printf %02d $i)-$tree.txt" | tr -s ' ' | tr ',' ';' | tr '\n' '|')
    lat=$(grep -ho "\"listingLatency\":{[^}]*}[^}]*}[^}]*}[^}]*}" "$OUT/logs-latency/run$(printf %02d $i)-$tree.txt" | tr "
" " " | tr "," ";"); echo "$i,$tree,$(date +%T),\"$lb\",\"$la\",$((t1-t0)),\"$verdict\",\"$failed\",\"$lat\"" >> "$OUT/latency-results.csv"
    echo "$i $tree $verdict"
  done
done
cp "$OUT/recoveryJournal.fixed.ts" $F
echo "restored: $(sha256sum $F | cut -c1-16)"
