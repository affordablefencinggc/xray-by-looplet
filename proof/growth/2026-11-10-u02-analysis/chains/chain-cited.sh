#!/bin/bash
# U-02 analysis (2026-11-10): the cited palette journeys on the integration tip f8a96b102, one at a time against MY dev server (port 8127).
# 1 the cited 2026-10-22 palette journey, byte-identical, run UNCHANGED (it is known to stop at the empty-result wording moved by commit 982f80f56);
# 2 the derived copy of the 2026-11-08 (one regular expression for the new wording, the file's own header says what differs);
# 3 the cited 2026-10-29 project-content journey, byte-identical, run unchanged.
set -u
BASE="${1:-http://127.0.0.1:8127/}"
G="C:/repos/xray-engine-w-editor/proof/growth"
export PATH="C:/repos/xray-engine-w-editor/node_modules/.bin:$PATH"
cd C:/repos/xray-engine-w-editor
echo "HEAD $(git rev-parse --short HEAD); src status: $(git status --porcelain -- src | wc -l) uncommitted line(s)"
until [ "$(curl -s -o /dev/null -w '%{http_code}' "$BASE")" = "200" ]; do sleep 2; done; curl -s -o /dev/null "$BASE"
job() { local label="$1" dir="$2"; shift 2; ( cd "$dir" && t0=$(date +%s); timeout 1500 "$@"; echo "DONE $label exit $? in $(( $(date +%s) - t0 )) s" ); }
job cited-palette "$G/2026-11-10-u02-analysis-cited-palette/browser" bash -c "node u02-command-palette.mjs '$BASE' > u02-command-palette.out.txt 2>&1"
job derived-palette "$G/2026-11-10-u02-analysis-derived-palette/browser" bash -c "node u02-command-palette.mjs '$BASE' > u02-command-palette.out.txt 2>&1"
job cited-content "$G/2026-11-10-u02-analysis-cited-content/browser" bash -c "node palette-content.mjs '$BASE' > palette-content.out.txt 2>&1"
echo "CITED CHAIN DONE"
