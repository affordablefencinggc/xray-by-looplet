#!/bin/bash
# N-07 fix: the journeys that assert the advice sentence (and the new no-way scenario), one browser job at a time against MY dev server (port 8127), on the committed fix tree.
# Phase OLD: the pre-fix bytes of circuitBoardJoin.ts (from the integration tip 38132d620) are swapped into the working tree, the four updated journeys are expected to FAIL and the original 10-30 journey to PASS;
# the committed bytes are put back and their SHA-256 is checked. Phase FIX: the same five runs on the committed code: the four updated journeys PASS, the original FAILS (it asserts the old sentence).
set -u
BASE="${1:-http://127.0.0.1:8127/}"
R="C:/repos/xray-engine-w-editor"
cd "$R"
export PATH="$PWD/node_modules/.bin:$PATH"
P="proof/growth"
SRC="src/studio/industries/electrical/circuitBoardJoin.ts"
T="$TEMP/n07fix"
mkdir -p "$T"
git show 38132d620:"$SRC" > "$T/circuitBoardJoin.old.ts"
cp "$SRC" "$T/circuitBoardJoin.new.ts"
NEWSHA=$(sha256sum "$SRC" | cut -c1-64)
echo "committed fix file sha256 ${NEWSHA:0:16}; pre-fix file sha256 $(sha256sum "$T/circuitBoardJoin.old.ts" | cut -c1-16)"
JOURNEYS=(
  "wording1026|$P/2026-11-08-n07-fix-advice-wording-1026/h1|three-phase-wording.mjs"
  "wording1030|$P/2026-11-08-n07-fix-advice-wording-1030/h1|three-phase-wording.mjs"
  "advice-scenario|$P/2026-11-08-n07-fix-advice-scenario/h1|n07-three-pole-scenario.mjs"
  "no-way-scenario|$P/2026-11-08-n07-fix-no-way-scenario/h1|n07-no-way-scenario.mjs"
  "original1030|$P/2026-11-08-n07-fix-advice-original-on-fix/h1|three-phase-wording.mjs"
)
run_phase() {
  local phase="$1"
  for entry in "${JOURNEYS[@]}"; do
    IFS='|' read -r name dir file <<< "$entry"
    ( cd "$dir" && timeout 900 node "$file" "$BASE" > "$file.$phase.out.txt" 2>&1; code=$?; echo "DONE $phase $name exit $code" )
    # keep this phase's result files under phase names so the next phase cannot overwrite them
    for f in results.json green-harness.json; do
      if [ -f "$dir/$f" ]; then mv "$dir/$f" "$dir/${f%.json}.$phase.json"; fi
    done
    if [ -d "$dir/runs" ] && [ "$phase" = "on-old-source" ] && [ "$name" = "original1030" ]; then mv "$dir/runs" "$dir/runs-on-old-source"; fi
  done
}
echo "== phase on-old-source: pre-fix bytes swapped in"
cp "$T/circuitBoardJoin.old.ts" "$SRC"
run_phase "on-old-source"
cp "$T/circuitBoardJoin.new.ts" "$SRC"
BACK=$(sha256sum "$SRC" | cut -c1-64)
if [ "$BACK" != "$NEWSHA" ]; then echo "!!! the fix file was NOT restored byte for byte"; exit 3; fi
echo "restored: $(git status --short -- $SRC | wc -l) modified lines in git status for the fix file (0 expected)"
echo "== phase on-fix: committed code"
run_phase "on-fix"
echo "CHAIN DONE"
