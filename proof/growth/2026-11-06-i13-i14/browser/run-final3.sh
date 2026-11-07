#!/bin/sh
# The final green runs on the tip, with the browser errors of every page recorded in the evidence: the I-13 journey at both sizes, the I-14 journey at both sizes, and the phone look.
# (Earlier green runs: logs/final-all.log, logs/final2-all.log; they did not record browser errors.)
cd "$(dirname "$0")"
for v in desktop tablet; do echo "=== i13 green $v"; node i13-imports.mjs --viewport=$v 2>&1 | tail -4; done
for v in desktop tablet; do echo "=== i14 green $v"; node i14-reports.mjs --viewport=$v 2>&1 | tail -3; done
echo "=== i14 phone look"; node i14-phone-look.mjs 2>&1 | tail -3
echo "FINAL3 DONE"
