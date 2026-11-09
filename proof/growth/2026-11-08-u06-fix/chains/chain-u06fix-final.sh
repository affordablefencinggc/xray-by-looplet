#!/bin/bash
# U-06 fixes: every browser job that still has to be (re)run, on the committed fix (HEAD = 2fc69edee, styles.css d504f43f58d5), one job at a time against MY dev server (port 8127), then the gates.
# Phase 1 puts the tip's src/styles.css (git show 79c416509:src/styles.css) into the working tree, runs the tip-side jobs, restores the fix and proves it by sha256 (a trap restores it on any exit).
# Phase 2 runs the fix-side jobs. Phase 3 runs the gates. One DONE line per job; "RESTORED OK" / "RESTORE MISMATCH"; "FINAL CHAIN DONE" at the end.
set -u
cd "C:/repos/xray-engine-w-editor"
export PATH="$PWD/node_modules/.bin:$PATH"
S="C:/Users/danie/AppData/Local/Temp/claude/5ee0d2b9570e4824/a9a3e1d6-025b-482e-9f2d-c7f299dc2fe4/scratchpad"
BASE="${1:-http://127.0.0.1:8127/}"
G="proof/growth"
FIXED_SHA=$(git show HEAD:src/styles.css | sha256sum | cut -c1-64)
test "$(sha256sum src/styles.css | cut -c1-64)" = "$FIXED_SHA" || { echo "styles.css is not the committed fix; refusing"; echo "FINAL CHAIN DONE"; exit 2; }
test -z "$(git status --porcelain -- src)" || { echo "src has uncommitted changes; refusing"; git status --porcelain -- src; echo "FINAL CHAIN DONE"; exit 2; }
echo "HEAD $(git rev-parse --short HEAD), styles.css $(echo $FIXED_SHA | cut -c1-12)"
cp src/styles.css "$S/styles.css.fixed.bak"
restore() { cp "$S/styles.css.fixed.bak" src/styles.css; }
trap restore EXIT
job() { # job <label> <dir> <cmd...>   runs in <dir>, console to <label>.out.txt next to the script is the caller's business
  local label="$1" dir="$2"; shift 2
  ( cd "$dir" && t0=$(date +%s); timeout 1500 "$@"; echo "DONE $label exit $? in $(( $(date +%s) - t0 )) s" )
}

# ---- Phase 1: the tip's style sheet
git show 79c416509:src/styles.css > src/styles.css
echo "swapped in the tip's styles.css: $(sha256sum src/styles.css | cut -c1-12)"
job red-414 "$G/2026-11-08-u06-fix-red/browser" bash -c "node u06-journey-collect.mjs '$BASE' --tap --viewports=phone-414x896 --shots --tag=red-tap-phone-414 > u06-collect-red-tap-phone-414.out.txt 2>&1"
job look-red-tip "$G/2026-11-08-u06-fix/browser" bash -c "node header-and-run-look.mjs '$BASE' --tag=red-tip > header-and-run-look-red-tip.out.txt 2>&1"
job checks-trace-on-tip "$G/2026-11-08-u06-fix/browser" bash -c "node checks-overlap-trace.mjs '$BASE' --tag=on-tip --widths=390,360,414,834 > checks-overlap-trace-on-tip.out.txt 2>&1"
job palette-cited-on-tip "$G/2026-11-08-u06-fix-ripple-header/browser" bash -c "node u02-command-palette.mjs '$BASE' > u02-command-palette.on-tip.out.txt 2>&1; code=\$?; mv u02-command-palette.json u02-command-palette.on-tip.json; exit \$code"
job palette-derived-on-tip "$G/2026-11-08-u06-fix-ripple-header-derived/browser" bash -c "node u02-command-palette.mjs '$BASE' > u02-command-palette.on-tip.out.txt 2>&1; code=\$?; mv u02-command-palette.json u02-command-palette.on-tip.json; exit \$code"
restore
if [ "$(sha256sum src/styles.css | cut -c1-64)" = "$FIXED_SHA" ]; then echo "RESTORED OK $(echo $FIXED_SHA | cut -c1-12)"; else echo "RESTORE MISMATCH"; echo "FINAL CHAIN DONE"; exit 3; fi
git status --porcelain -- src | sed 's/^/src status: /'

# ---- Phase 2: the fix
job green-desktop-tablet "$G/2026-11-08-u06-fix-green/browser" bash -c "node u06-journey-collect.mjs '$BASE' --tap --viewports=desktop-1280x800,tablet-834x1112 --tag=green-tap-desktop-tablet > u06-collect-green-tap-desktop-tablet.out.txt 2>&1"
job green-phones-414-390-375 "$G/2026-11-08-u06-fix-green/browser" bash -c "node u06-journey-collect.mjs '$BASE' --tap --viewports=phone-414x896,phone-390x844,phone-375x812 --tag=green-tap-phones-414-390-375 > u06-collect-green-tap-phones-414-390-375.out.txt 2>&1"
job green-phone-360 "$G/2026-11-08-u06-fix-green/browser" bash -c "node u06-journey-collect.mjs '$BASE' --tap --viewports=phone-360x740 --shots --tag=green-tap-phone-360 > u06-collect-green-tap-phone-360.out.txt 2>&1"
job look-green-final "$G/2026-11-08-u06-fix/browser" bash -c "node header-and-run-look.mjs '$BASE' --tag=green-final > header-and-run-look-green-final.out.txt 2>&1"
job palette-derived-on-fix "$G/2026-11-08-u06-fix-ripple-header-derived/browser" bash -c "node u02-command-palette.mjs '$BASE' > u02-command-palette.on-fix.out.txt 2>&1; code=\$?; mv u02-command-palette.json u02-command-palette.on-fix.json; exit \$code"
git status --porcelain -- src | sed 's/^/src status: /'

# ---- Phase 3: the gates on the committed tree
echo "gates start"
bash "$S/chain-u06fix-gates.sh" > "$S/final-gates.log" 2>&1
echo "DONE gates exit $? (see u06fix-gates.log)"
echo "FINAL CHAIN DONE"
