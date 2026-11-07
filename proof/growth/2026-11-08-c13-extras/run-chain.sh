#!/bin/bash
# C-13 extras: the order the runs were made in, one browser job at a time (the owner's load rule), from this folder.
# The dev server was started by hand from the clone and stopped by an identity-checked script afterwards:
#   export PATH="$PWD/node_modules/.bin:$PATH"; node scripts/with-app-env.mjs vite dev --host 127.0.0.1 --port 8127
set -u
cd "$(dirname "$0")"
BASE="${1:-http://127.0.0.1:8127/}"

# 1. green: the real Export sheet as PDF button at three scales, the real Export DXF button, both viewport sizes
( cd browser && node c13-plot-scales.mjs "$BASE" > c13-plot-scales.out.txt 2>&1; echo "green exit $?" )

# 2. red: each of three deliberate breaks is served to the page by a Playwright route (the working tree is never touched); the named check must fail in both sizes
for b in band weights dxf; do
  ( cd browser && node c13-plot-scales.mjs "$BASE" --expect-red=$b > c13-plot-scales.red-$b.out.txt 2>&1; echo "red $b exit $?" )
done

# 3. (dev server stopped) the crops of the downloaded PDFs, and the second DXF reader
( cd probe && node render-crops.mjs > render-crops.out.txt 2>&1; echo "crops exit $?" )
( cd probe && python -I ezdxf-read-downloads.py > /dev/null 2>&1; echo "ezdxf exit $?" )
