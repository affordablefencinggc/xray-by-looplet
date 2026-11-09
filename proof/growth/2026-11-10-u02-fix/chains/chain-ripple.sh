#!/bin/bash
# U-02 fixes (2026-11-10): the ripple browser jobs on the committed fix tree, one at a time against MY dev server (port 8127): the derived command palette journey (header-bearing), the cited 2026-10-29 project-content journey,
# the cited T-14 Choose-box journey at both sizes, and the U-05 keyboard-only journey (it opens dialogs and imports a price book).
set -u
BASE="${1:-http://127.0.0.1:8127/}"
G="C:/repos/xray-engine-w-editor/proof/growth"
export PATH="C:/repos/xray-engine-w-editor/node_modules/.bin:$PATH"
cd C:/repos/xray-engine-w-editor
echo "HEAD $(git rev-parse --short HEAD); src status: $(git status --porcelain -- src | wc -l) uncommitted line(s)"
test -z "$(git status --porcelain -- src)" || { echo "src has uncommitted changes; refusing"; echo "FINAL U02FIX RIPPLE DONE"; exit 2; }
until [ "$(curl -s -o /dev/null -w '%{http_code}' "$BASE")" = "200" ]; do sleep 2; done; curl -s -o /dev/null "$BASE"
job() { local label="$1" dir="$2"; shift 2; ( cd "$dir" && t0=$(date +%s); timeout 1700 "$@"; echo "DONE $label exit $? in $(( $(date +%s) - t0 )) s" ); }
job palette-derived "$G/2026-11-10-u02-fix-ripple-palette/browser" bash -c "node u02-command-palette.mjs '$BASE' > u02-command-palette.on-fix.out.txt 2>&1; code=\$?; mv u02-command-palette.json u02-command-palette.on-fix.json; exit \$code"
job cited-content "$G/2026-11-10-u02-fix-ripple-content/browser" bash -c "node palette-content.mjs '$BASE' > palette-content.out.txt 2>&1"
job t14-desktop "$G/2026-11-10-u02-fix-ripple/browser" bash -c "node t14-batch.mjs '$BASE' --vp=desktop > t14-batch-desktop.out.txt 2>&1"
job t14-tablet "$G/2026-11-10-u02-fix-ripple/browser" bash -c "node t14-batch.mjs '$BASE' --vp=tablet > t14-batch-tablet.out.txt 2>&1"
job keyboard-only "$G/2026-11-10-u02-fix-ripple-keyboard/browser" bash -c "node keyboard-only-journey.mjs '$BASE' --tag=final > keyboard-only-final.out.txt 2>&1"
echo "FINAL U02FIX RIPPLE DONE"
