#!/bin/sh
# X-12's package harness (x12-journal-conflict, copied unchanged) on my server, then the older permission-reachability journey (the one that exercises the permission prompt in LiveAssistant.tsx), unchanged.
cd "$(dirname "$0")"
echo "=== x12-journal-conflict"; node x12-journal-conflict.mjs --base=http://127.0.0.1:8126/ 2>&1 | tail -8
echo "=== x12-permission-reachability"; node x12-permission-reachability.mjs http://127.0.0.1:8126/ 2>&1 | tail -8
echo "X12 DONE"
