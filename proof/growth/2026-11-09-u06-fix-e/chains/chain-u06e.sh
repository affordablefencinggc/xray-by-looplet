#!/bin/bash
# U-06 fixes, item (e): the browser jobs on the committed (e) code (HEAD 00d3e6e68), one job at a time against MY dev server (port 8127), then the gates.
# 1 the Checks overlap trace (byte-identical copy of the trace used before (e)) at six widths; 2 the collecting copy with real taps (byte-identical to -green) at desktop, tablet and four phone sizes;
# 3 the derived cited journey (byte-identical to -journey) at 1280x800, 834x1112 and the 390x844 look; 4 the gates.
set -u
cd "C:/repos/xray-engine-w-editor"
export PATH="$PWD/node_modules/.bin:$PATH"
S="C:/Users/danie/AppData/Local/Temp/claude/5ee0d2b9570e4824/a9a3e1d6-025b-482e-9f2d-c7f299dc2fe4/scratchpad"
BASE="${1:-http://127.0.0.1:8127/}"
D="proof/growth/2026-11-09-u06-fix-e/browser"
test -z "$(git status --porcelain -- src)" || { echo "src has uncommitted changes; refusing"; git status --porcelain -- src; echo "E CHAIN DONE"; exit 2; }
echo "HEAD $(git rev-parse --short HEAD), styles.css $(sha256sum src/styles.css | cut -c1-12)"
until [ "$(curl -s -o /dev/null -w '%{http_code}' "$BASE")" = "200" ]; do sleep 2; done
curl -s -o /dev/null "$BASE" ; echo "dev server up"
job() { local label="$1"; shift; ( cd "$D" && t0=$(date +%s); timeout 1500 "$@"; echo "DONE $label exit $? in $(( $(date +%s) - t0 )) s" ); }
job trace-e-fixed bash -c "node checks-overlap-trace.mjs '$BASE' --tag=e-fixed --widths=390,375,360,320,414,834 > checks-overlap-trace-e-fixed.out.txt 2>&1"
job collect-desktop-tablet bash -c "node u06-journey-collect.mjs '$BASE' --tap --viewports=desktop-1280x800,tablet-834x1112 --tag=e-tap-desktop-tablet > u06-collect-e-tap-desktop-tablet.out.txt 2>&1"
job collect-phones-414-390-375 bash -c "node u06-journey-collect.mjs '$BASE' --tap --viewports=phone-414x896,phone-390x844,phone-375x812 --tag=e-tap-phones-414-390-375 > u06-collect-e-tap-phones-414-390-375.out.txt 2>&1"
job collect-phone-360 bash -c "node u06-journey-collect.mjs '$BASE' --tap --viewports=phone-360x740 --shots --tag=e-tap-phone-360 > u06-collect-e-tap-phone-360.out.txt 2>&1"
job derived-journey bash -c "node u06-touch-no-clipping.mjs '$BASE' > u06-touch-no-clipping.on-fix-e.out.txt 2>&1; code=\$?; mv u06-touch-no-clipping.json u06-touch-no-clipping.on-fix-e.json; exit \$code"
echo "browser jobs done"
sed -e 's/u06fix-gates/u06e-gates/g; s/u06fix-gate-/u06e-gate-/g; s/the committed U-06 fix tree (on the wave 123 tip)/the committed U-06 fix tree with (e), merged with the wave 125 tip ccbab7409/' "$S/chain-u06fix-gates.sh" > "$S/chain-u06e-gates.sh"
bash "$S/chain-u06e-gates.sh" > "$S/final-e-gates.log" 2>&1
echo "DONE gates exit $?"
echo "E CHAIN DONE"
