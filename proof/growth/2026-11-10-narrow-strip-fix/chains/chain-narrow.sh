#!/bin/bash
# Narrow-width follow-up (2026-11-10): the ripple browser jobs on the committed fix tree, one at a time against MY dev server (port 8127).
# 1 the toggle reach probe (desktop keyboard and mouse, tablet keyboard and real touch; byte-identical copy of the U-05 fix probe), 2 the cited U-05 focus walk, 3 the accessibility scan in normal and forced colors and its summary,
# 4 the cited T-14 Choose-box journey at both sizes, 5 the command palette journey (derived copy, header-bearing), 6 the strip-width sweep.
set -u
BASE="${1:-http://127.0.0.1:8127/}"
G="C:/repos/xray-engine-w-editor/proof/growth"
export PATH="C:/repos/xray-engine-w-editor/node_modules/.bin:$PATH"
cd C:/repos/xray-engine-w-editor
echo "HEAD $(git rev-parse --short HEAD); src status: $(git status --porcelain -- src | wc -l) uncommitted line(s)"
test -z "$(git status --porcelain -- src)" || { echo "src has uncommitted changes; refusing"; echo "FINAL NARROW CHAIN DONE"; exit 2; }
until [ "$(curl -s -o /dev/null -w '%{http_code}' "$BASE")" = "200" ]; do sleep 2; done; curl -s -o /dev/null "$BASE"
job() { local label="$1" dir="$2"; shift 2; ( cd "$dir" && t0=$(date +%s); timeout 1700 "$@"; echo "DONE $label exit $? in $(( $(date +%s) - t0 )) s" ); }
job f1-reach "$G/2026-11-10-narrow-strip-fix/probe" bash -c "node f1-reach.mjs '$BASE' --tag=fixed > f1-reach-fixed.out.txt 2>&1"
job cited-focus-walk "$G/2026-11-10-narrow-strip-fix-focus-walk/browser" bash -c "node focus-walk.mjs '$BASE' > focus-walk.mjs.out.txt 2>&1"
job a11y-scan "$G/2026-11-10-narrow-strip-fix-a11y/browser" bash -c "node a11y-scan.mjs '$BASE' --tag=tip > a11y-scan-tip.out.txt 2>&1"
job a11y-scan-forced "$G/2026-11-10-narrow-strip-fix-a11y/browser" bash -c "node a11y-scan.mjs '$BASE' --tag=forced --forced > a11y-scan-forced.out.txt 2>&1"
( cd C:/repos/xray-engine-w-editor && node proof/growth/2026-11-10-narrow-strip-fix-a11y/probe/summarise-a11y.mjs > /dev/null 2>&1; echo "DONE a11y-summary exit $?" )
job t14-desktop "$G/2026-11-10-narrow-strip-fix-ripple/browser" bash -c "node t14-batch.mjs '$BASE' --vp=desktop > t14-batch-desktop.out.txt 2>&1"
job t14-tablet "$G/2026-11-10-narrow-strip-fix-ripple/browser" bash -c "node t14-batch.mjs '$BASE' --vp=tablet > t14-batch-tablet.out.txt 2>&1"
job palette-derived "$G/2026-11-10-narrow-strip-fix-ripple-header/browser" bash -c "node u02-command-palette.mjs '$BASE' > u02-command-palette.on-fix.out.txt 2>&1; code=\$?; mv u02-command-palette.json u02-command-palette.on-fix.json; exit \$code"
job strip-widths "$G/2026-11-10-narrow-strip-fix/probe" bash -c "node strip-widths.mjs '$BASE' --tag=final > strip-widths-final.out.txt 2>&1"
job strip-touch "$G/2026-11-10-narrow-strip-fix/probe" bash -c "rm -rf strip-touch-fixed; node strip-touch.mjs '$BASE' --tag=fixed --shots > strip-touch-fixed.out.txt 2>&1"
echo "FINAL NARROW CHAIN DONE"
