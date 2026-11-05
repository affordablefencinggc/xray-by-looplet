#!/bin/bash
# The evidence chain, as run: the unchanged 2026-10-22 baseline, green at both sizes (the two sizes in parallel), the 3D review probe at both sizes, then one
# expected-red run per store with a guard (a break edits src, so these never overlap). chain.done is written last.
cd "$(dirname "$0")"
URL=http://127.0.0.1:8123/
MODS="project-record price-books design drafts project-materials reference-price-sheet fencing-recipes export-log workspace-settings framing-defaults component-inventory connection-trial"
node b12-baseline.mjs $URL > baseline.log 2>&1; echo "exit $?" >> baseline.log
mv b12-concurrent-edit-protection.json baseline.json; mv ../runs ../runs-baseline
(node b12-two-window-modules.mjs $URL green-desktop --viewport=desktop > green-desktop.log 2>&1; echo "exit $?" >> green-desktop.log) &
(node b12-two-window-modules.mjs $URL green-tablet --viewport=tablet > green-tablet.log 2>&1; echo "exit $?" >> green-tablet.log) &
wait
node b12-model-review-probe.mjs $URL probe-model-review > probe-model-review.log 2>&1; echo "exit $?" >> probe-model-review.log
for m in $MODS; do
  node b12-two-window-modules.mjs $URL red-$m --expect-red=$m > red-$m.log 2>&1; echo "exit $?" >> red-$m.log
done
echo ALL-DONE > chain.done
