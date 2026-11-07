#!/bin/bash
# Runs the two journeys the T-08 row cites, UNCHANGED (byte-identical copies in the analysis packages), one after another against the dev server on 8127.
# One browser job at a time (Daniel's load rule). The output of each goes next to its copy.
cd /c/repos/xray-engine-w-editor || exit 1
URL=http://127.0.0.1:8127/
run() { # name, harness file
  local pkg="proof/growth/2026-11-08-t08-analysis-$1/browser" file="$2"
  echo "### $1 start $(date +%H:%M:%S)"
  node "$pkg/$file" "$URL" > "$pkg/$file.out.txt" 2>&1
  echo "exit $?" >> "$pkg/$file.out.txt"
  echo "### $1 end $(date +%H:%M:%S) $(tail -n 1 "$pkg/$file.out.txt")"
}
for i in 1 2 3 4 5 6 7 8 9 10 11 12; do c=$(curl -s -o /dev/null -m 5 -w "%{http_code}" "$URL" || true); [ "$c" = "200" ] && break; sleep 2; done
run exact t08-exact-overlap.mjs
run fixes t08-fixes.mjs
echo "### chain finished $(date +%H:%M:%S)"
