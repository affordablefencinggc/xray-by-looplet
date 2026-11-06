#!/bin/bash
# Seven expected-red runs, one deliberate source break each, sequentially (one dev server). Each run restores the source byte for byte and checks git diff -- src.
cd "$(dirname "$0")"
export TEMP="C:/repos/xray-engine-codex-1/node_modules/.cache/w-tmp" TMP="C:/repos/xray-engine-codex-1/node_modules/.cache/w-tmp"
run() { name=$1; designs=$2; node r09-journey.mjs http://127.0.0.1:8125/ --expect-red=$name --designs=$designs > red-$name.log 2>&1; echo "$name exit=$? srcdiff=[$(git -C ../../../.. diff --stat -- src | tail -1)]" >> reds-summary.log; }
: > reds-summary.log
run offset-x house,irregular
run empty-pick-silent house
run marker-offset house,tiny
run snap-wrong-vertex house,irregular
run accuracy-bound-wrong house,irregular
run accuracy-line-removed house
run wrong-unit house
echo ALL-DONE >> reds-summary.log
