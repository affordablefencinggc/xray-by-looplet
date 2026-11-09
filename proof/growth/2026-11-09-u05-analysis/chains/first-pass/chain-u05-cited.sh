#!/bin/bash
# U-05 analysis: the four cited journeys, byte-identical copies, run unchanged one at a time against MY dev server (port 8127).
set -u
BASE="${1:-http://127.0.0.1:8127/}"
cd "C:/repos/xray-engine-w-editor"
export PATH="$PWD/node_modules/.bin:$PATH"
P="proof/growth"
JOURNEYS=(
  "contrast|$P/2026-11-08-u05-analysis-cited-contrast/browser|u05-focus-contrast-labels.mjs"
  "focus-walk|$P/2026-11-08-u05-analysis-cited-focus-walk/browser|focus-walk.mjs"
  "keyboard-points|$P/2026-11-08-u05-analysis-cited-keyboard-points/browser|u05-keyboard-points.mjs"
  "design-keyboard|$P/2026-11-08-u05-analysis-cited-design-keyboard/browser|u05-design-keyboard.mjs"
)
for entry in "${JOURNEYS[@]}"; do
  IFS='|' read -r name dir file <<< "$entry"
  ( cd "$dir" && timeout 1500 node "$file" "$BASE" > "$file.out.txt" 2>&1; echo "DONE $name exit $?" )
done
echo "CHAIN DONE"
