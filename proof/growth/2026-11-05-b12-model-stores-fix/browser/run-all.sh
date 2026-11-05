#!/bin/bash
# The evidence chain, as run (wk-b12fix, 2026-11-05). Server: vite dev on 127.0.0.1:8123 from this clone, started and warmed first. HEAD must be the H0 commit
# (src clean). The unit-level run (unit/unit-expect-red.mjs and the suite output in unit/) is described in the README.
cd "$(dirname "$0")"
URL=http://127.0.0.1:8123/
# 1. The 2026-10-22 baseline and the 2026-11-04 twelve-store harness, both copied UNCHANGED (cmp identical), on this branch: baseline once, the twelve-store harness at both sizes in parallel.
node b12-baseline.mjs $URL > baseline.log 2>&1; echo "exit $?" >> baseline.log
mv b12-concurrent-edit-protection.json baseline.json; mv ../runs ../runs-baseline
(node b12-two-window-modules.mjs $URL prev-modules-desktop --viewport=desktop > prev-modules-desktop.log 2>&1; echo "exit $?" >> prev-modules-desktop.log) &
(node b12-two-window-modules.mjs $URL prev-modules-tablet --viewport=tablet > prev-modules-tablet.log 2>&1; echo "exit $?" >> prev-modules-tablet.log) &
wait
# 2. The new journey, green at both sizes in parallel.
(node b12-model-stores-fix.mjs $URL green-desktop --viewport=desktop > green-desktop.log 2>&1; echo "exit $?" >> green-desktop.log) &
(node b12-model-stores-fix.mjs $URL green-tablet --viewport=tablet > green-tablet.log 2>&1; echo "exit $?" >> green-tablet.log) &
wait
# 3. The 2026-11-04 probe, unchanged (times out at the refused presentation comment), and with its one line changed (all four stores PROTECTED).
node b12-model-review-probe.mjs $URL probe-model-review > probe-model-review.log 2>&1; echo "exit $?" >> probe-model-review.log
node b12-model-review-probe-after-fix.mjs $URL probe-after-fix > probe-after-fix.log 2>&1; echo "exit $?" >> probe-after-fix.log
# 4. Expected red, one new guard removed at a time (each edits src for the duration of its run and restores it byte for byte); both sizes in each run.
for s in issues revisions presentation appearance; do
  node b12-model-stores-fix.mjs $URL red-$s --expect-red=$s > red-$s.log 2>&1; echo "exit $?" >> red-$s.log
done
echo ALL-DONE > chain.done
