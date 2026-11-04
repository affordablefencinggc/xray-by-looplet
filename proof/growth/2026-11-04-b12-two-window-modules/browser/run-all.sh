#!/bin/bash
# Final evidence chain: green at both sizes (in parallel), then each expected-red break in turn (a break edits src, so these never overlap).
cd "$(dirname "$0")"
URL=http://127.0.0.1:8123/
node b12-two-window-modules.mjs $URL green-desktop --viewport=desktop > green-desktop.log 2>&1; echo "exit $?" >> green-desktop.log &
node b12-two-window-modules.mjs $URL green-tablet --viewport=tablet > green-tablet.log 2>&1; echo "exit $?" >> green-tablet.log &
wait
for m in project-record price-books design drafts project-materials reference-price-sheet; do
  node b12-two-window-modules.mjs $URL red-$m --expect-red=$m > red-$m.log 2>&1; echo "exit $?" >> red-$m.log
done
echo ALL-DONE > chain.done
