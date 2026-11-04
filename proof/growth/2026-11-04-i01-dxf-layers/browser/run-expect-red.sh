#!/usr/bin/env bash
# Runs every expected-red variant of i01-layers.mjs one after the other against the dev server, one log per variant.
# Usage (from the repository root, dev server already running on the port):  bash proof/growth/2026-11-04-i01-dxf-layers/browser/run-expect-red.sh http://127.0.0.1:8125/
set -u
URL="${1:-http://127.0.0.1:8125/}"
HERE="$(cd "$(dirname "$0")" && pwd)"
for v in names-null entity-layer frozen-flag locked-flag export-units import-inches import-hidden import-locked import-membership; do
  node "$HERE/i01-layers.mjs" "$URL" "--expect-red=$v" > "$HERE/expect-red-$v.out.txt" 2>&1
  echo "$v exit=$?" | tee -a "$HERE/expect-red-all.out.txt"
done
