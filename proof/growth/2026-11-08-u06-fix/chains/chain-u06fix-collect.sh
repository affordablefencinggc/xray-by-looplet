#!/bin/bash
# U-06 fixes: the same collecting copy (byte-identical in -red and -green) run with real taps at the sizes the chief named plus 414, one browser job at a time, against MY dev server (port 8127).
# usage: chain-u06fix-collect.sh green [baseUrl]      (the red half was run on the tip's style sheet earlier: tags red-tap-desktop-tablet, red-tap-phones-390-375, red-tap-phone-360, and red-tap-phone-414 by chain-u06fix-red414.sh)
set -u
PHASE="${1:?red or green}"
BASE="${2:-http://127.0.0.1:8127/}"
cd "C:/repos/xray-engine-w-editor"
export PATH="$PWD/node_modules/.bin:$PATH"
DIR="proof/growth/2026-11-08-u06-fix-$PHASE/browser"
RUNS=(
  "$PHASE-tap-desktop-tablet|--viewports=desktop-1280x800,tablet-834x1112"
  "$PHASE-tap-phones-414-390-375|--viewports=phone-414x896,phone-390x844,phone-375x812"
  "$PHASE-tap-phone-360|--viewports=phone-360x740 --shots"
)
for entry in "${RUNS[@]}"; do
  IFS='|' read -r tag args <<< "$entry"
  ( cd "$DIR" && timeout 1200 node u06-journey-collect.mjs "$BASE" --tap $args --tag="$tag" > "u06-collect-$tag.out.txt" 2>&1; echo "DONE $tag exit $?" )
done
echo "CHAIN DONE"
