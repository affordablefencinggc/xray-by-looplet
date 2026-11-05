#!/bin/sh
# Runs every expected-red break of the R-04 journey in turn, both sizes each, one log per break. Usage: sh run-red-all.sh <base url>
cd "$(dirname "$0")/../../../.." || exit 1
BASE="${1:-http://127.0.0.1:8121/}"
for b in facet-registry-off record-save-truncates restore-wrong-set phase-filter-ignored record-lost-on-reload design-store-read-empty design-store-write-drops; do
  node proof/growth/2026-11-05-r04-saved-views/browser/r04-journey.mjs "$BASE" --expect-red="$b" > "proof/growth/2026-11-05-r04-saved-views/browser/red-$b.log" 2>&1
  echo "break $b exit $?" >> proof/growth/2026-11-05-r04-saved-views/browser/red-exit.log
done
echo "all breaks done" >> proof/growth/2026-11-05-r04-saved-views/browser/red-exit.log
