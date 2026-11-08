#!/bin/bash
# N-01 analysis, 2026-11-08: the second pass of the two derived copies that print more (the over-clip labels, the refusal text), one browser job at a time, against my own dev server (port 8127).
set -u
BASE="${1:-http://127.0.0.1:8127/}"
cd "$(dirname "$0")/.."
runone() { local dir="$1" sub="$2" file="$3"; shift 3; ( cd "2026-11-08-n01-analysis-$dir/$sub" && timeout 900 node "$file" "$@" > "$file.out.txt" 2>&1; echo "DONE $dir $file exit $?" ); }
runone register-adoption h3-derived n01-register-adoption.mjs "$BASE"
runone walk39-a-derived h1 item-a-proof.mjs "$BASE" "$PWD/2026-11-08-n01-analysis-walk39-a-derived/h1/out" --green
echo "CHAIN DONE"
