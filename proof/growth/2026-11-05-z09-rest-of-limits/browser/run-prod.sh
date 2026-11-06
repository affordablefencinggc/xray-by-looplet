#!/usr/bin/env bash
# Z-09 (2026-11-05): the production-build runs, in the order they were run.
#   1. build once from the clean source and serve it:  node scripts/with-app-env.mjs vite build
#                                                      PREVIEW_PORT=8126 node scripts/with-app-env.mjs node scripts/preview-built.mjs
#   2. green (every suite, plus the two 100 MiB plans):
#        node z09-rest-prod.mjs http://127.0.0.1:8126/ --build=production --tag=prod --suite=plan-size,batch,photo,design,xlsx,accepted,accepted-heavy
#   3. STOP that preview server, then run this script: the red runs build their own broken bundle, serve it on the same port, and rebuild the clean source afterwards.
#        bash run-prod.sh http://127.0.0.1:8126/
set +e
URL="${1:-http://127.0.0.1:8126/}"
HERE="$(cd "$(dirname "$0")" && pwd)"
cd "$HERE"
export TEMP="$(cd ../../../.. && pwd)/node_modules/.cache/w-tmp" TMP="$(cd ../../../.. && pwd)/node_modules/.cache/w-tmp"
mkdir -p ../logs
for b in plan-bytes-constant batch-bytes design-link-both-layers; do
  node z09-rest-prod.mjs "$URL" --build=production --tag=prod --expect-red="$b" > "../logs/red-prod-$b.log" 2>&1
done
echo "run-prod finished" > ../logs/run-prod.done
