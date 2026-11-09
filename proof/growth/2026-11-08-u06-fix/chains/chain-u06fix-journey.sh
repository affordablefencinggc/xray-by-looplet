#!/bin/bash
# U-06 fixes, item (b): the derived cited journey (real taps, phone look at 390x844) run on the tip's style sheet (expected red) and on the fix (expected green), one browser job at a time.
set -u
cd "C:/repos/xray-engine-w-editor"
export PATH="$PWD/node_modules/.bin:$PATH"
S="C:/Users/danie/AppData/Local/Temp/claude/5ee0d2b9570e4824/a9a3e1d6-025b-482e-9f2d-c7f299dc2fe4/scratchpad"
BASE="${1:-http://127.0.0.1:8127/}"
DIR="proof/growth/2026-11-08-u06-fix-journey/browser"
FIXED_SHA=$(git show HEAD:src/styles.css | sha256sum | cut -c1-64)
test "$(sha256sum src/styles.css | cut -c1-64)" = "$FIXED_SHA" || { echo "styles.css is not the committed fix; refusing"; echo "CHAIN DONE"; exit 2; }
cp src/styles.css "$S/styles.css.fixed.bak"
run_derived() {
  local tag="$1"
  ( cd "$DIR" && timeout 1500 node u06-touch-no-clipping.mjs "$BASE" > "u06-touch-no-clipping.$tag.out.txt" 2>&1; echo "DONE derived-$tag exit $?"; mv u06-touch-no-clipping.json "u06-touch-no-clipping.$tag.json" )
}
# 1. the tip's style sheet (red)
git show 79c416509:src/styles.css > src/styles.css
echo "swapped in the tip's styles.css: $(sha256sum src/styles.css | cut -c1-12)"
run_derived on-tip
cp "$S/styles.css.fixed.bak" src/styles.css
test "$(sha256sum src/styles.css | cut -c1-64)" = "$FIXED_SHA" && echo "RESTORED OK $(echo $FIXED_SHA | cut -c1-12)" || echo "RESTORE MISMATCH"
# 2. the fix (green)
run_derived on-fix
git status --porcelain -- src
echo "CHAIN DONE"
