#!/usr/bin/env bash
# Runs the H-06 to H-13 re-proof journeys: green on the committed tree, then two
# expected-red runs with the unit fix put back in the working tree (restored after each).
# Usage: bash proof/growth/2026-10-28-services-reprove/browser/run-all.sh http://127.0.0.1:8131/
set -u
BASE="${1:-http://127.0.0.1:8131/}"
ROOT="$(cd "$(dirname "$0")/../../../.." && pwd)"
PKG="proof/growth/2026-10-28-services-reprove"
SRC="src/studio/industries/plumbing"
cd "$ROOT" || exit 1
if [ -n "$(git status --porcelain -- "$SRC")" ]; then echo "the plumbing source has uncommitted changes; refusing"; exit 1; fi

{
  echo "Green run on the committed tree at $(git rev-parse --short HEAD) ($(git log -1 --format=%s))"
  for h in worksheet services consistency; do
    echo "=== $h"
    node "$PKG/browser/plumbing-$h.mjs" "$BASE" 2>&1 | grep -v ExperimentalWarning
    echo "exit=${PIPESTATUS[0]}"
  done
} > "$PKG/tests/browser-green.log" 2>&1

restore() { git checkout -- "$SRC/roofCatchment.ts" "$SRC/outletCapacity.ts" "$SRC/referenceCase.ts"; }
moveRed() { # $1 harness short name, $2 suffix
  mv "$PKG/browser/plumbing-$1-red.json" "$PKG/browser/plumbing-$1-red-$2.json"
  for v in desktop-1280x800 tablet-834x1112; do
    [ -d "$PKG/runs-red/$v" ] || continue
    for f in "$PKG/runs-red/$v/$1-"*.png; do
      case "$f" in *-red-*) ;; *) mv "$f" "${f%.png}-red-$2.png" ;; esac
    done
  done
}

# Red 1: both constants back to the old arithmetic (flow / 3600 called m3/s; kPa not turned into Pa).
sed -i 's/const LITRES_PER_HOUR_PER_M3_PER_SECOND = 3_600_000;/const LITRES_PER_HOUR_PER_M3_PER_SECOND = 3600;/' "$SRC/roofCatchment.ts" "$SRC/outletCapacity.ts"
sed -i 's/const PASCALS_PER_KILOPASCAL = 1000;/const PASCALS_PER_KILOPASCAL = 1;/' "$SRC/referenceCase.ts"
{
  echo "Expected-red run 1 at $(git rev-parse --short HEAD): the old arithmetic in the working tree"
  git diff --stat -- "$SRC"
  for h in worksheet services; do
    echo "=== $h --expect-red"
    node "$PKG/browser/plumbing-$h.mjs" "$BASE" --expect-red 2>&1 | grep -v ExperimentalWarning
    echo "exit=${PIPESTATUS[0]}"
  done
} > "$PKG/tests/browser-red-old-arithmetic.log" 2>&1
restore
moveRed worksheet old-arithmetic
moveRed services old-arithmetic

# Red 2: only the head loss factor broken, the flow fix in place, so the head loss check is reached.
sed -i 's/const PASCALS_PER_KILOPASCAL = 1000;/const PASCALS_PER_KILOPASCAL = 1;/' "$SRC/referenceCase.ts"
{
  echo "Expected-red run 2 at $(git rev-parse --short HEAD): only the kPa-to-Pa factor removed"
  git diff --stat -- "$SRC"
  echo "=== services --expect-red"
  node "$PKG/browser/plumbing-services.mjs" "$BASE" --expect-red 2>&1 | grep -v ExperimentalWarning
  echo "exit=${PIPESTATUS[0]}"
} > "$PKG/tests/browser-red-head-only.log" 2>&1
restore
moveRed services head-only

git status --porcelain -- "$SRC"
grep -E '^===|"result"|exit=' "$PKG/tests/browser-green.log" "$PKG/tests/browser-red-old-arithmetic.log" "$PKG/tests/browser-red-head-only.log"
