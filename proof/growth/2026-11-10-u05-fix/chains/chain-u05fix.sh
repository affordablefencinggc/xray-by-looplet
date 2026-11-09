#!/bin/bash
# U-05 fixes F2, F4, F1 (2026-11-10): every browser job on the committed fix tree, one job at a time against MY dev server (port 8127), in this order:
# the four cited journeys (byte-identical copies, run unchanged: the focus walk FAILED on the tip at 1280x800 and must now pass), the two accessibility scans (normal and forced colors) and their summary, the looks and the pixel-cue table,
# the collecting copy of the focus walk, the keyboard-only journey, the F4 before/after, the F1 geometry, then the ripple checks (the cited T-14 Choose-box journey at both sizes and one header-bearing journey, the command palette, at both sizes).
# The toggle reach probe (probe/f1-reach.mjs) is run by its own chain (chain-f1-reach.sh, kept beside this file). The gates are chain-u05fix-gates.sh.
set -u
BASE="${1:-http://127.0.0.1:8127/}"
G="C:/repos/xray-engine-w-editor/proof/growth"
export PATH="C:/repos/xray-engine-w-editor/node_modules/.bin:$PATH"
cd C:/repos/xray-engine-w-editor
echo "HEAD $(git rev-parse --short HEAD); src status: $(git status --porcelain -- src | wc -l) uncommitted line(s)"
test -z "$(git status --porcelain -- src)" || { echo "src has uncommitted changes; refusing"; echo "FINAL U05FIX CHAIN DONE"; exit 2; }
until [ "$(curl -s -o /dev/null -w '%{http_code}' "$BASE")" = "200" ]; do sleep 2; done; curl -s -o /dev/null "$BASE"
job() { local label="$1" dir="$2"; shift 2; ( cd "$dir" && t0=$(date +%s); timeout 1700 "$@"; echo "DONE $label exit $? in $(( $(date +%s) - t0 )) s" ); }
for entry in "focus-walk|2026-11-10-u05-fix-cited-focus-walk|focus-walk.mjs" "contrast|2026-11-10-u05-fix-cited-contrast|u05-focus-contrast-labels.mjs" "keyboard-points|2026-11-10-u05-fix-cited-keyboard-points|u05-keyboard-points.mjs" "design-keyboard|2026-11-10-u05-fix-cited-design-keyboard|u05-design-keyboard.mjs"; do
  IFS='|' read -r name dir file <<< "$entry"
  job "cited-$name" "$G/$dir/browser" bash -c "node $file '$BASE' > $file.out.txt 2>&1"
done
job a11y-scan "$G/2026-11-10-u05-fix-a11y/browser" bash -c "node a11y-scan.mjs '$BASE' --tag=tip > a11y-scan-tip.out.txt 2>&1"
job a11y-scan-forced "$G/2026-11-10-u05-fix-a11y/browser" bash -c "node a11y-scan.mjs '$BASE' --tag=forced --forced > a11y-scan-forced.out.txt 2>&1"
( cd C:/repos/xray-engine-w-editor && node proof/growth/2026-11-10-u05-fix-a11y/probe/summarise-a11y.mjs > /dev/null 2>&1; echo "DONE a11y-summary exit $?" )
job looks "$G/2026-11-10-u05-fix-looks/browser" bash -c "node looks.mjs '$BASE' --tag=fixed > looks-fixed.out.txt 2>&1"
job forced-cues "$G/2026-11-10-u05-fix-looks/browser" bash -c "node forced-cues.mjs '$BASE' --tag=fixed > forced-cues-fixed.out.txt 2>&1"
job focus-collect "$G/2026-11-10-u05-fix-focus-collect/browser" bash -c "node focus-walk.mjs '$BASE' > focus-walk-collect.out.txt 2>&1"
job keyboard-only "$G/2026-11-10-u05-fix-keyboard-only/browser" bash -c "node keyboard-only-journey.mjs '$BASE' --tag=final --shots > keyboard-only-final.out.txt 2>&1"
job f4-ab "$G/2026-11-10-u05-fix/probe" bash -c "node f4-ab.mjs '$BASE' --tag=final > f4-ab-final.out.txt 2>&1"
job geometry "$G/2026-11-10-u05-fix/probe" bash -c "node geometry.mjs '$BASE' --tag=final > geometry-final.out.txt 2>&1"
job t14-desktop "$G/2026-11-10-u05-fix-ripple/browser" bash -c "node t14-batch.mjs '$BASE' --vp=desktop > t14-batch-desktop.out.txt 2>&1"
job t14-tablet "$G/2026-11-10-u05-fix-ripple/browser" bash -c "node t14-batch.mjs '$BASE' --vp=tablet > t14-batch-tablet.out.txt 2>&1"
job palette-derived "$G/2026-11-10-u05-fix-ripple-header/browser" bash -c "node u02-command-palette.mjs '$BASE' > u02-command-palette.on-fix.out.txt 2>&1; code=\$?; mv u02-command-palette.json u02-command-palette.on-fix.json; exit \$code"
echo "FINAL U05FIX CHAIN DONE"
