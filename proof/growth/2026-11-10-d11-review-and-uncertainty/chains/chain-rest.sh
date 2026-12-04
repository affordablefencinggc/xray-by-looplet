#!/usr/bin/env bash
# The browser runs after the green journey, one browser at a time, against the dev server on 8133, from the clone root.
# Each line of chain-rest.log is "<run> exit <code>"; each run's full output is in its .out.txt.
cd "$(dirname "$0")/../../../.." || exit 1
P=proof/growth/2026-11-10-d11-review-and-uncertainty
U=http://127.0.0.1:8133/
LOG=$P/chains/chain-rest.log
: > $LOG
echo "commit $(git rev-parse HEAD); started $(date -u +%Y-%m-%dT%H:%M:%SZ)" >> $LOG
for b in ocr-off floor-off unconfirmed-off ignore-noop; do
  node $P/browser/d11-review-and-uncertainty.mjs $U --red $b > $P/browser/d11-review-and-uncertainty-red-$b.out.txt 2>&1
  echo "red $b exit $?" >> $LOG
done
# The 29 Oct journey, byte-identical copy run from this package's browser folder (same folder depth, so its relative imports resolve);
# its outputs are then moved under baseline/d11-ocr-2026-10-29-unchanged/ with the copy.
node $P/browser/d11-ocr.mjs $U > $P/browser/d11-ocr.out.txt 2>&1
echo "d11-ocr (29 Oct, unchanged) exit $?" >> $LOG
B=$P/baseline/d11-ocr-2026-10-29-unchanged
mkdir -p $B/browser $B/runs/desktop-1280x800 $B/runs/tablet-834x1112
mv $P/browser/d11-ocr.mjs $P/browser/d11-ocr.json $P/browser/d11-ocr.out.txt $B/browser/
for v in desktop-1280x800 tablet-834x1112; do mv $P/runs/$v/01-suggestions.png $P/runs/$v/02-after-reload.png $B/runs/$v/ 2>/dev/null; done
# The 22 Oct journey, byte-identical copy, expected to fail on its one stale line; then moved under baseline/.
node $P/browser/d11-sheet-name-suggestions.mjs $U > $P/browser/d11-sheet-name-suggestions.out.txt 2>&1
echo "d11-sheet-name-suggestions (22 Oct, unchanged) exit $?" >> $LOG
B=$P/baseline/d11-sheet-name-suggestions-2026-10-22-unchanged
mkdir -p $B/browser $B/runs/desktop-1280x800 $B/runs/tablet-834x1112
mv $P/browser/d11-sheet-name-suggestions.mjs $P/browser/d11-sheet-name-suggestions.json $P/browser/d11-sheet-name-suggestions.out.txt $B/browser/
for v in desktop-1280x800 tablet-834x1112; do mv $P/runs/$v/01-generic-names-before.png $P/runs/$v/02-suggestions-shown.png $P/runs/$v/03-names-after-reload.png $B/runs/$v/ 2>/dev/null; done
# The derived copy (one expectation changed), left where it writes: browser/d11-sheet-name-suggestions.json and runs/<size>/0[1-3]-*.png.
node $P/browser/d11-sheet-name-suggestions-derived.mjs $U > $P/browser/d11-sheet-name-suggestions-derived.out.txt 2>&1
echo "d11-sheet-name-suggestions-derived exit $?" >> $LOG
node $P/browser/phone-look.mjs $U > $P/browser/phone-look.out.txt 2>&1
echo "phone-look exit $?" >> $LOG
echo "finished $(date -u +%Y-%m-%dT%H:%M:%SZ)" >> $LOG
