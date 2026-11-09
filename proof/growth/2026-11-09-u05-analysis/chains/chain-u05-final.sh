#!/bin/bash
# U-05 analysis: everything re-run in place on the merged tree (integration tip 126d1248e, which contains the U-06 fixes), one browser job at a time, so that the final results come from one tip.
set -u
S="C:/Users/danie/AppData/Local/Temp/claude/5ee0d2b9570e4824/a9a3e1d6-025b-482e-9f2d-c7f299dc2fe4/scratchpad"
BASE="${1:-http://127.0.0.1:8127/}"
G="C:/repos/xray-engine-w-editor/proof/growth"
export PATH="C:/repos/xray-engine-w-editor/node_modules/.bin:$PATH"
cd C:/repos/xray-engine-w-editor
echo "HEAD $(git rev-parse --short HEAD); src status: $(git status --porcelain -- src | wc -l) uncommitted line(s)"
until [ "$(curl -s -o /dev/null -w '%{http_code}' "$BASE")" = "200" ]; do sleep 2; done; curl -s -o /dev/null "$BASE"
job() { local label="$1" dir="$2"; shift 2; ( cd "$dir" && t0=$(date +%s); timeout 1500 "$@"; echo "DONE $label exit $? in $(( $(date +%s) - t0 )) s" ); }
for entry in "contrast|2026-11-08-u05-analysis-cited-contrast|u05-focus-contrast-labels.mjs" "focus-walk|2026-11-08-u05-analysis-cited-focus-walk|focus-walk.mjs" "keyboard-points|2026-11-08-u05-analysis-cited-keyboard-points|u05-keyboard-points.mjs" "design-keyboard|2026-11-08-u05-analysis-cited-design-keyboard|u05-design-keyboard.mjs"; do
  IFS='|' read -r name dir file <<< "$entry"
  job "cited-$name" "$G/$dir/browser" bash -c "node $file '$BASE' > $file.out.txt 2>&1"
done
job a11y-scan "$G/2026-11-09-u05-analysis-a11y/browser" bash -c "node a11y-scan.mjs '$BASE' --tag=tip > a11y-scan-tip.out.txt 2>&1"
job a11y-scan-forced "$G/2026-11-09-u05-analysis-a11y/browser" bash -c "node a11y-scan.mjs '$BASE' --tag=forced --forced > a11y-scan-forced.out.txt 2>&1"
job looks "$G/2026-11-09-u05-analysis-looks/browser" bash -c "node looks.mjs '$BASE' --tag=tip > looks-tip.out.txt 2>&1"
job forced-cues "$G/2026-11-09-u05-analysis-looks/browser" bash -c "node forced-cues.mjs '$BASE' --tag=tip > forced-cues-tip.out.txt 2>&1"
job focus-collect "$G/2026-11-09-u05-analysis-focus-collect/browser" bash -c "node focus-walk.mjs '$BASE' > focus-walk-collect.out.txt 2>&1"
job keyboard-only "$G/2026-11-08-u05-analysis-keyboard-only/browser" bash -c "node keyboard-only-journey.mjs '$BASE' --tag=final --shots > keyboard-only-final.out.txt 2>&1"
echo "FINAL U05 CHAIN DONE"
