#!/bin/bash
# R-12 re-proof on the B-12 final tree (wk-b12, 2026-11-06): the three R-12 harnesses, copied UNCHANGED (cmp identical) from proof/growth/2026-11-06-r11-r12/browser/ (r12-explicit.mjs, button-lib.mjs)
# and proof/growth/2026-11-06-r11-r12-baseline/browser/ (r12-backup.mjs, r12-federation.mjs), each at desktop 1280x800 and tablet 834x1112. Server: vite dev on 127.0.0.1:8128, HEAD 6e3f40bcd, src clean.
# Expected: the same 22, 7 and 10 checks per size as the last waves.
cd "$(dirname "$0")"
URL=http://127.0.0.1:8128/
node r12-explicit.mjs $URL > r12-explicit-green.log 2>&1; echo "exit $?" >> r12-explicit-green.log
node r12-backup.mjs $URL > r12-backup-green.log 2>&1; echo "exit $?" >> r12-backup-green.log
node r12-federation.mjs $URL > r12-federation-green.log 2>&1; echo "exit $?" >> r12-federation-green.log
echo ALL-DONE > r12.done
