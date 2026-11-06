#!/bin/sh
# Each deliberate break of the I-14 code, at both sizes, one at a time (the harness restores the source byte for byte after each).
cd "$(dirname "$0")"
for b in silent-wall-loss silent-snapshot-loss bcf-notice-without-losses geojson-report-not-shown; do
  for v in desktop tablet; do
    echo "=== $b $v"
    node i14-reports.mjs --viewport=$v --expect-red=$b 2>&1 | tail -4
  done
done
echo "ALL DONE"
