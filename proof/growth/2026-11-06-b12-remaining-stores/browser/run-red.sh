#!/bin/bash
# Step 4 of the evidence chain (expected red), as run (wk-b12, 2026-11-06). The first attempt of this step inside run-all.sh REFUSED to start (every layer, in a second): the harness
# refuses to run a break while the working tree has changes outside this folder, and I had begun the B-13 harness in a sibling folder. That is the harness doing its job; nothing
# was broken or restored. The sibling folder was moved out of the tree and this script was run on the same tree (HEAD 6e3f40bcd, src clean). Server: vite dev on 127.0.0.1:8128.
cd "$(dirname "$0")"
URL=http://127.0.0.1:8128/
red() { node b12-remaining-stores.mjs $URL red-$1 --expect-red=$1 --stores=$2 > red-$1.log 2>&1; echo "exit $?" >> red-$1.log; }
red federation-guard federation
red federation-read federation
red camera-guard camera
red camera-read camera
red bcf-merge bcf
red capabilities-merge capabilities
red location-guard location
red location-read location
red sheets-guard sheets
red shared-compare federation,camera,bcf,capabilities,location
echo ALL-DONE > red.done
