#!/usr/bin/env bash
# Runs the final green journey and every expected-red variant, one after the other (a red run edits files under src, so they can never overlap).
# Usage (from this folder, dev server already up): bash run-all.sh http://127.0.0.1:8126/
set -u
URL="${1:-http://127.0.0.1:8126/}"
cd "$(dirname "$0")"
node b13-idb-full.mjs "$URL" green > green-run.log 2>&1; echo "green exit $?"
for v in sentence-lost raw-shown idb-raw-message idb-writers-swallow takeoff-writer-swallows non-atomic-takeoff-write retry-blocked errors-not-shown; do
  node b13-idb-full.mjs "$URL" --expect-red=$v > "expect-red-$v.log" 2>&1; echo "$v exit $?"
done
