#!/bin/sh
# One consumer of the dev server at a time: wait for the earlier runner, redo the one I-14 break whose expectation was corrected, then the full I-13 green run at both sizes,
# then the I-13 expected-red runs (each break, both sizes).
cd "$(dirname "$0")"
until grep -q "ALL DONE" ../logs/i14-red-all.log; do sleep 5; done
echo "=== i14 red geojson-report-not-shown (rerun after the expectation was corrected)"
for v in desktop tablet; do node i14-reports.mjs --viewport=$v --expect-red=geojson-report-not-shown 2>&1 | tail -3; done
for v in desktop tablet; do echo "=== i13 green $v"; node i13-imports.mjs --viewport=$v 2>&1 | tail -6; done
echo "GREEN DONE"
for b in geojson-applies-despite-cancel landxml-applies-despite-cancel design-restore-applies-despite-cancel backup-import-stores-before-review ncc-keeps-the-orphan-original electrical-applies-on-file-choose; do
  for v in desktop tablet; do echo "=== i13 red $b $v"; node i13-imports.mjs --viewport=$v --expect-red=$b 2>&1 | tail -4; done
done
echo "ALL FINAL DONE"
