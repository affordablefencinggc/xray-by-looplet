#!/bin/sh
# Final green runs on the tip, after the one stale case (the archive with a photo, refused before the reader fix, reviewed after it) was updated; and the phone look of the I-14 report screens.
cd "$(dirname "$0")"
echo "=== i14 phone look"; node i14-phone-look.mjs 2>&1 | tail -3
for v in desktop tablet; do echo "=== i13 green $v"; node i13-imports.mjs --viewport=$v 2>&1 | tail -4; done
echo "FINAL2 DONE"
