#!/bin/bash
# The two layers whose declared red set was one check short (see harness-change-two-declared-red-sets.diff), re-run with the corrected sets, then the green runs again so that
# every green and red result in this folder carries the final harness (the change is only to two declared lists). Same tree (HEAD 6e3f40bcd, src clean), same server on 8128.
cd "$(dirname "$0")"
URL=http://127.0.0.1:8128/
red() { node b12-remaining-stores.mjs $URL red-$1 --expect-red=$1 --stores=$2 > red-$1.log 2>&1; echo "exit $?" >> red-$1.log; }
red federation-read federation
red camera-read camera
(node b12-remaining-stores.mjs $URL green-desktop --viewport=desktop > green-desktop.log 2>&1; echo "exit $?" >> green-desktop.log) &
(node b12-remaining-stores.mjs $URL green-tablet --viewport=tablet > green-tablet.log 2>&1; echo "exit $?" >> green-tablet.log) &
wait
echo ALL-DONE > rerun.done
