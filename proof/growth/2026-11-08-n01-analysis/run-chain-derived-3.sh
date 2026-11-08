#!/bin/bash
# N-01 analysis, 2026-11-08: the third pass of the two derived copies (the adoption journey with recorded label checks; Walk 39 item A with the field label swapped only where the field is filled), then the diagram scale probe, one browser job at a time, against my own dev server (port 8127).
set -u
BASE="${1:-http://127.0.0.1:8127/}"
cd "$(dirname "$0")/.."
runone() { local dir="$1" sub="$2" file="$3"; shift 3; ( cd "2026-11-08-n01-analysis-$dir/$sub" && timeout 900 node "$file" "$@" > "$file.out.txt" 2>&1; echo "DONE $dir $file exit $?" ); }
runone register-adoption h3-derived n01-register-adoption.mjs "$BASE"
runone walk39-a-derived h1 item-a-proof.mjs "$BASE" "$PWD/2026-11-08-n01-analysis-walk39-a-derived/h1/out" --green
( cd "$(dirname "$0")" && timeout 600 node probe/diagram-scale.mjs "$BASE" > probe/diagram-scale.console.txt 2>&1; echo "DONE diagram-scale exit $?" )
echo "CHAIN DONE"
