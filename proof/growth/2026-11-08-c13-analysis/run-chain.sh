#!/bin/bash
# Runs the five journeys the C-13 row cites, UNCHANGED (byte-identical copies in the analysis packages), one after another against the dev server on 8127.
# One browser job at a time (Daniel's load rule): each finishes before the next starts. The output of each goes next to its copy; a summary line per journey at the end.
cd /c/repos/xray-engine-w-editor || exit 1
URL=http://127.0.0.1:8127/
run() { # name, harness file
  local pkg="proof/growth/2026-11-08-c13-analysis-$1/browser" file="$2"
  echo "### $1 start $(date +%H:%M:%S)"
  node "$pkg/$file" "$URL" > "$pkg/$file.out.txt" 2>&1
  echo "exit $?" >> "$pkg/$file.out.txt"
  echo "### $1 end $(date +%H:%M:%S) $(tail -n 1 "$pkg/$file.out.txt")"
}
for i in 1 2 3 4 5 6 7 8 9 10 11 12; do c=$(curl -s -o /dev/null -m 5 -w "%{http_code}" "$URL" || true); [ "$c" = "200" ] && break; sleep 2; done
run parity c13-screen-pdf-style-parity.mjs
run styles plot-styles.mjs
run issue c13-issue-styles.mjs
run alteration c13-alteration-pdf.mjs
run effects hide-show-journey.mjs
echo "### chain finished $(date +%H:%M:%S)"
