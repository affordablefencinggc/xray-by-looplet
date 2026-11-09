#!/bin/bash
# U-06 fixes: the header variants look (A, K hint hidden, B, T at ten phone widths), run when the final chain has no more browser jobs (its log says "gates start"). Look only, injected CSS, no source edit.
set -u
S="C:/Users/danie/AppData/Local/Temp/claude/5ee0d2b9570e4824/a9a3e1d6-025b-482e-9f2d-c7f299dc2fe4/scratchpad"
until grep -q "^gates start" "$S/chain-u06fix-final.log" 2>/dev/null; do sleep 5; done
cd "C:/repos/xray-engine-w-editor/proof/growth/2026-11-08-u06-fix/browser"
export PATH="/c/repos/xray-engine-w-editor/node_modules/.bin:$PATH"
t0=$(date +%s)
timeout 1200 node header-variants-look.mjs http://127.0.0.1:8127/ --tag=variants > header-variants-look-variants.out.txt 2>&1
echo "DONE variants exit $? in $(( $(date +%s) - t0 )) s"
echo "VARIANTS DONE"
