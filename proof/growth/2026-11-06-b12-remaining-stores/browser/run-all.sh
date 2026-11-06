#!/bin/bash
# The evidence chain, as run (wk-b12, 2026-11-06). Server: vite dev on 127.0.0.1:8128 from this clone (started and warmed first). HEAD 6e3f40bcd for every browser run below (the last commit
# after it, 3bd486f59, changes one unit test file only). src clean before and after every step; no break in place except inside the expected-red runs (one at a time, restored byte for byte).
#
#   1. this file: the new journeys, green at both sizes (the first pass; the greens were run AGAIN at the end, see run-red-rerun.sh), then the earlier B-12 harnesses (step 3).
#      Step 2 of the first version of this file (R-12's three harnesses) now lives in proof/growth/2026-11-06-b12-reprove-R-12/ (its own README, run-all.sh and Pin line).
#      Step 4 of the first version (expected red) REFUSED to start (the working tree had an untracked sibling folder): see run-red.sh, which ran it on the same tree.
#   2. run-red.sh: the ten expected-red layers.            3. run-red-rerun.sh: two layers whose declared set was one check short, re-run, then the greens again.
#   4. look-only at 390x844 and 820x1180 (after everything else):
#        node b12-remaining-stores.mjs $URL look-phone --look --viewport=phone ; node b12-remaining-stores.mjs $URL look-tablet2 --look --viewport=tablet2
#   5. ../unit/unit-expect-red.mjs: the unit-level breaks (node, no browser).
cd "$(dirname "$0")"
URL=http://127.0.0.1:8128/
# 1. The new journeys, green at both sizes in parallel (federation, camera, BCF, capabilities, location, sheet organisation).
(node b12-remaining-stores.mjs $URL green-desktop --viewport=desktop > green-desktop.log 2>&1; echo "exit $?" >> green-desktop.log) &
(node b12-remaining-stores.mjs $URL green-tablet --viewport=tablet > green-tablet.log 2>&1; echo "exit $?" >> green-tablet.log) &
wait
# 3. The earlier B-12 harnesses, copied UNCHANGED: the 2026-10-22 baseline, the twelve-store harness and the four-store model review harness (16 stores).
node b12-baseline.mjs $URL > baseline.log 2>&1; echo "exit $?" >> baseline.log
mv b12-concurrent-edit-protection.json baseline.json; mv ../runs ../runs-baseline
(node b12-two-window-modules.mjs $URL prev-modules-desktop --viewport=desktop > prev-modules-desktop.log 2>&1; echo "exit $?" >> prev-modules-desktop.log) &
(node b12-two-window-modules.mjs $URL prev-modules-tablet --viewport=tablet > prev-modules-tablet.log 2>&1; echo "exit $?" >> prev-modules-tablet.log) &
wait
(node b12-model-stores-fix.mjs $URL prev-model-desktop --viewport=desktop > prev-model-desktop.log 2>&1; echo "exit $?" >> prev-model-desktop.log) &
(node b12-model-stores-fix.mjs $URL prev-model-tablet --viewport=tablet > prev-model-tablet.log 2>&1; echo "exit $?" >> prev-model-tablet.log) &
wait
