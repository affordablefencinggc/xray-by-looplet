#!/usr/bin/env bash
# Z-09 (2026-11-05): the development-server runs of the new journey, in the order they were run. Start the dev server first (see the README), then:
#   bash run-dev.sh http://127.0.0.1:8126/
# Each run writes its log next to the package; the evidence JSON is written by the harness itself (browser/z09-rest*.json).
set +e
URL="${1:-http://127.0.0.1:8126/}"
HERE="$(cd "$(dirname "$0")" && pwd)"
cd "$HERE"
export TEMP="$(cd ../../../.. && pwd)/node_modules/.cache/w-tmp" TMP="$(cd ../../../.. && pwd)/node_modules/.cache/w-tmp"
mkdir -p ../logs
node z09-rest.mjs "$URL" > ../logs/green-dev-both.log 2>&1
for b in plan-bytes-first-layer-only plan-bytes-two-layers batch-count batch-count-first-layer-only batch-bytes-first-layer-only \
         design-dxf-first-layer-only design-dxf-both-layers design-link-reader-only photo-constant-only photo-reader-only photo-both-layers \
         xlsx-sheets xlsx-columns xlsx-range-layer-only xlsx-cell-layer-only xlsx-rows-constant xlsx-rate-rows; do
  node z09-rest.mjs "$URL" --expect-red="$b" > "../logs/red-dev-$b.log" 2>&1
done
echo "run-dev finished" > ../logs/run-dev.done
