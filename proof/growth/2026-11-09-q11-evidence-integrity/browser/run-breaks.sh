#!/bin/bash
# Q-11: the four in-app expected-red runs, one break at a time: apply (apply-break.mjs, exact string replacement), run the journey at desktop and tablet, restore from the backup, compare git blob hashes.
# usage: bash run-breaks.sh <backup dir> <commit the dev server was started from>   (dev server on 127.0.0.1:8121 from the first folder)
cd "$(dirname "$0")/.." || exit 1
BK=$1; EXPECT=$2
test -n "$BK" -a -n "$EXPECT" || { echo "usage: bash run-breaks.sh <backup dir> <expect commit>"; exit 2; }
mkdir -p "$BK"
for B in A1-hash-of-other-bytes A2-size-off-by-one A3-out-of-date-never-reported A4-build-commit-shown-wrong; do
  echo "=== $B  $(date '+%H:%M:%S')"
  node browser/apply-break.mjs apply $B "$BK" || { echo "apply failed, stopping"; exit 3; }
  sleep 4
  node browser/q11-evidence-journey.mjs http://127.0.0.1:8121/ --tag=break-$B --expect-commit=$EXPECT 2>&1 | grep -E "FAIL|q11-evidence "
  node browser/apply-break.mjs restore $B "$BK" || { echo "RESTORE FAILED"; exit 4; }
  echo "git status of src after restore: [$(git status --porcelain -- ../../../src | tr '\n' ' ')]"
done
echo "all breaks run $(date '+%H:%M:%S')"
