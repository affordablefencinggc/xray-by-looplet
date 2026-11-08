#!/bin/bash
# N-14 fixes: the same-day / look-alike scenario (new) and the import journey (a byte-identical copy, the ripple check), one browser job at a time against MY dev server (port 8127), on the committed merged tree.
# Phase on-old-source: the pre-fix bytes of the three changed source files (from the integration tip 38132d620, the parent of the fix) are swapped into the working tree; the scenario is expected to FAIL at its
# first new check and the import journey to PASS. The committed bytes are put back and their SHA-256 checked. Phase on-fix: the same two runs on the committed code: both PASS.
set -u
BASE="${1:-http://127.0.0.1:8127/}"
R="C:/repos/xray-engine-w-editor"
cd "$R"
export PATH="$PWD/node_modules/.bin:$PATH"
P="proof/growth"
E="src/studio/industries/electrical"
FILES=("$E/testHandover.ts" "$E/electricalIssueText.ts" "$E/ElectricalDraftResult.tsx")
T="$TEMP/n14fix"
mkdir -p "$T/old" "$T/new"
declare -A NEWSHA
for f in "${FILES[@]}"; do
  b=$(basename "$f")
  git show 38132d620:"$f" > "$T/old/$b"
  cp "$f" "$T/new/$b"
  NEWSHA["$f"]=$(sha256sum "$f" | cut -c1-64)
  echo "committed $b sha256 ${NEWSHA[$f]:0:16}"
done
JOURNEYS=(
  "same-day-scenario|$P/2026-11-08-n14-fix-same-day-scenario/h1|n14-same-day-scenario.mjs"
  "import-ripple|$P/2026-11-08-n14-fix-import-ripple/browser|n14-test-result-import.mjs"
)
run_phase() {
  local phase="$1"
  for entry in "${JOURNEYS[@]}"; do
    IFS='|' read -r name dir file <<< "$entry"
    ( cd "$dir" && timeout 900 node "$file" "$BASE" > "$file.$phase.out.txt" 2>&1; code=$?; echo "DONE $phase $name exit $code" )
    for f in results.json n14-test-result-import.json; do
      if [ -f "$dir/$f" ]; then mv "$dir/$f" "$dir/${f%.json}.$phase.json"; fi
    done
    if [ "$name" = "import-ripple" ] && [ "$phase" = "on-old-source" ] && [ -d "$dir/../runs" ]; then mv "$dir/../runs" "$dir/../runs-on-old-source"; fi
  done
}
echo "== phase on-old-source: pre-fix bytes of the three changed files swapped in"
for f in "${FILES[@]}"; do cp "$T/old/$(basename "$f")" "$f"; done
run_phase "on-old-source"
for f in "${FILES[@]}"; do cp "$T/new/$(basename "$f")" "$f"; done
for f in "${FILES[@]}"; do
  BACK=$(sha256sum "$f" | cut -c1-64)
  if [ "$BACK" != "${NEWSHA[$f]}" ]; then echo "!!! $f was NOT restored byte for byte"; exit 3; fi
done
echo "restored: $(git status --short -- "${FILES[@]}" | wc -l) modified lines in git status for the three files (0 expected)"
echo "== phase on-fix: committed code"
run_phase "on-fix"
echo "CHAIN DONE"
