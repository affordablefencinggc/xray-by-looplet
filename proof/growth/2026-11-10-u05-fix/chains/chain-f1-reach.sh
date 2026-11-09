#!/bin/bash
cd C:/repos/xray-engine-w-editor/proof/growth/2026-11-10-u05-fix/probe
B=http://127.0.0.1:8127/
t0=$(date +%s); timeout 900 node f1-reach.mjs $B --tag=tip --tip > f1-reach-tip.out.txt 2>&1; echo "DONE f1-reach-tip exit $? in $(( $(date +%s) - t0 )) s"
t0=$(date +%s); timeout 900 node f1-reach.mjs $B --tag=fixed > f1-reach-fixed.out.txt 2>&1; echo "DONE f1-reach-fixed exit $? in $(( $(date +%s) - t0 )) s"
echo "F1 REACH CHAIN DONE"
