#!/bin/bash
# Narrow-width follow-up (2026-11-10), second pass: the Settings rule was corrected (max-width from the viewport, 4th code commit), so every job that touches tablet Settings is re-run on the committed tree, one at a time against MY dev server (port 8127):
# the touch probe (tip state and fixed state, now with Settings opened straight over Takeoff), the reach probe, the structure probe, the accessibility scan in both modes and its comparison, the cited focus walk, the width diagnostic. The T-14 and palette journeys of chain-narrow.sh do not visit Settings and are not re-run.
set -u
BASE="${1:-http://127.0.0.1:8127/}"
G="C:/repos/xray-engine-w-editor/proof/growth"
export PATH="C:/repos/xray-engine-w-editor/node_modules/.bin:$PATH"
cd C:/repos/xray-engine-w-editor
echo "HEAD $(git rev-parse --short HEAD); src status: $(git status --porcelain -- src | wc -l) uncommitted line(s)"
test -z "$(git status --porcelain -- src)" || { echo "src has uncommitted changes; refusing"; echo "FINAL NARROW CHAIN 2 DONE"; exit 2; }
until [ "$(curl -s -o /dev/null -w '%{http_code}' "$BASE")" = "200" ]; do sleep 2; done; curl -s -o /dev/null "$BASE"
job() { local label="$1" dir="$2"; shift 2; ( cd "$dir" && t0=$(date +%s); timeout 1700 "$@"; echo "DONE $label exit $? in $(( $(date +%s) - t0 )) s" ); }
P="$G/2026-11-10-narrow-strip-fix/probe"
job strip-touch-tip "$P" bash -c "rm -rf strip-touch-tip; node strip-touch.mjs '$BASE' --tag=tip --tip --shots > strip-touch-tip.out.txt 2>&1"
job strip-touch-fixed "$P" bash -c "rm -rf strip-touch-fixed; node strip-touch.mjs '$BASE' --tag=fixed --shots > strip-touch-fixed.out.txt 2>&1"
job f1-reach "$P" bash -c "node f1-reach.mjs '$BASE' --tag=fixed > f1-reach-fixed.out.txt 2>&1"
job strip-structure "$P" bash -c "node strip-structure.mjs '$BASE' --tag=final > strip-structure-final.out.txt 2>&1"
job settings-width-diag "$P" bash -c "node settings-width-diag.mjs '$BASE' > settings-width-diag.out.txt 2>&1"
job a11y-scan "$G/2026-11-10-narrow-strip-fix-a11y/browser" bash -c "node a11y-scan.mjs '$BASE' --tag=tip > a11y-scan-tip.out.txt 2>&1"
job a11y-scan-forced "$G/2026-11-10-narrow-strip-fix-a11y/browser" bash -c "node a11y-scan.mjs '$BASE' --tag=forced --forced > a11y-scan-forced.out.txt 2>&1"
( cd C:/repos/xray-engine-w-editor && node proof/growth/2026-11-10-narrow-strip-fix-a11y/probe/summarise-a11y.mjs > /dev/null 2>&1; node proof/growth/2026-11-10-narrow-strip-fix/probe/compare-a11y.mjs > /dev/null 2>&1; echo "DONE a11y-summary-and-compare exit $?" )
job cited-focus-walk "$G/2026-11-10-narrow-strip-fix-focus-walk/browser" bash -c "node focus-walk.mjs '$BASE' > focus-walk.mjs.out.txt 2>&1"
echo "FINAL NARROW CHAIN 2 DONE"
