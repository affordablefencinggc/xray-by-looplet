#!/bin/sh
# Runs every expected-red variant one after another (one source break at a time) and checks the source is clean after each.
cd "$(dirname "$0")"
for v in guard-open stale-as-present missing-as-present unreadable-as-present panel-shows-present ungate-sheet-pdf ungate-issue-pdf ungate-dxf ungate-ifc ungate-geojson; do
  echo "=== $v $(date +%H:%M:%S)"
  node i10-link-statuses.mjs "${1:-http://127.0.0.1:8125/}" --expect-red=$v 2>&1 | cut -c1-1500
  echo "git diff --stat -- src after $v: [$(git diff --stat -- src)]"
done
echo "=== all done $(date +%H:%M:%S)"
