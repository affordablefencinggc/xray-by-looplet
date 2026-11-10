#!/usr/bin/env bash
# Z-01 tick-prep (2026-11-11): the whole run, in order, from a clean committed tree of this clone. Every intermediate file goes to an ignored
# scratch folder (node_modules/.cache/w-tmp/z01-tick) so that nothing this run writes makes the tree dirty; the results are copied into the
# package at the end. No file under src or scripts is edited: the red runs serve a changed copy of one identity script through a Node
# module hook (tools/z01-mutant-register.mjs), named by Z01_TICK_MUTANT.
#   bash proof/growth/2026-11-11-z01-tick/tools/z01-run.sh
set -u
cd "$(dirname "$0")/../../../.."
P=proof/growth/2026-11-11-z01-tick
W=node_modules/.cache/w-tmp/z01-tick
T=$P/tools
export PATH="$PWD/node_modules/.bin:$PATH"
HOOK=$(node -e "console.log(require('url').pathToFileURL(require('path').resolve('$T/z01-mutant-register.mjs')).href)")
rm -rf "$W"; mkdir -p "$W/clean" "$W/dirty" "$W/red-commit" "$W/red-artifact" "$W/red-untracked"
say() { echo "== $(date -u +%Y-%m-%dT%H:%M:%SZ) $*"; }

say "precondition: the tree is clean"
test -z "$(git status --porcelain)" || { git status --porcelain; echo "NOT CLEAN"; exit 1; }
git rev-parse HEAD; git diff --stat bcc4fc12c4d8732ba795169affd65caa6e1decb9 HEAD -- src scripts public package.json package-lock.json vite.config.ts | tail -1
echo "(empty line above = no source difference from the integration tip bcc4fc12c)"

say "unit suites of the identity scripts"
node --test scripts/build-identity-changes.test.mjs scripts/with-app-env.test.mjs > "$W/unit-suites.log" 2>&1; echo "exit $?"; tail -9 "$W/unit-suites.log"

say "CLEAN BUILD: measure, build through the wrapper, record, check"
node $T/measure-tree.mjs . --out="$W/tree-clean.json" > /dev/null
( time node scripts/with-app-env.mjs vite build ) > "$W/build-clean.txt" 2>&1; echo "build exit $?"
node scripts/build-identity.mjs record --to "$W/clean/build-identity.json" | tee "$W/clean/record-cli.txt"
node scripts/build-identity.mjs verify "$W/clean/build-identity.json" > "$W/clean/verify-cli.json"; echo "verify exit $?"
node $T/z01-tip-build.mjs --phase=built-clean --record="$W/clean/build-identity.json" --tree="$W/tree-clean.json" --tamper --result="$W/z01-built-clean.json"; echo "check exit $?"

for m in commit artifact; do
  say "RED $m: record written with the mutant served, then the same check"
  NODE_OPTIONS="--import=$HOOK" Z01_TICK_MUTANT=$m node scripts/build-identity.mjs record --to "$W/red-$m/build-identity.json" 2>&1 | tee "$W/red-$m/record-cli.txt"
  node $T/z01-tip-build.mjs --phase=built-clean --record="$W/red-$m/build-identity.json" --tree="$W/tree-clean.json" --expect-red=$m --result="$W/z01-built-clean-red-$m.json"; echo "red check exit $? (0 = red as predicted)"
done

say "DIRTY BUILD: two synthetic changes (one tracked edit, one untracked file), measure, build, record, check"
node -e "const f=require('./$P/fixture/fixtures.json'),fs=require('fs'); fs.appendFileSync(f.trackedPath, f.appendedLine+'\n'); fs.writeFileSync(f.untrackedPath, f.untrackedText);"
git status --porcelain
node $T/measure-tree.mjs . --out="$W/tree-dirty.json" > /dev/null
( time node scripts/with-app-env.mjs vite build ) > "$W/build-dirty.txt" 2>&1; echo "build exit $?"
node scripts/build-identity.mjs record --to "$W/dirty/build-identity.json" | tee "$W/dirty/record-cli.txt"
node scripts/build-identity.mjs verify "$W/dirty/build-identity.json" > "$W/dirty/verify-cli.json"; echo "verify exit $?"
node $T/z01-tip-build.mjs --phase=built-dirty --record="$W/dirty/build-identity.json" --tree="$W/tree-dirty.json" --tamper --result="$W/z01-built-dirty.json"; echo "check exit $?"
say "RED untracked: record written with the mutant served, then the same check"
NODE_OPTIONS="--import=$HOOK" Z01_TICK_MUTANT=untracked node scripts/build-identity.mjs record --to "$W/red-untracked/build-identity.json" 2>&1 | tee "$W/red-untracked/record-cli.txt"
node $T/z01-tip-build.mjs --phase=built-dirty --record="$W/red-untracked/build-identity.json" --tree="$W/tree-dirty.json" --expect-red=untracked --result="$W/z01-built-dirty-red-untracked.json"; echo "red check exit $? (0 = red as predicted)"

say "PUT BACK: the two synthetic changes removed, then the dirty record read again"
node -e "const f=require('./$P/fixture/fixtures.json'),fs=require('fs'); fs.rmSync(f.untrackedPath);"
git checkout -- "$P/fixture/tracked-note.txt"
git status --porcelain; echo "(nothing above = clean)"
node $T/z01-tip-build.mjs --phase=after-restore --record="$W/dirty/build-identity.json" --fixtures="$P/fixture/fixtures.json" --result="$W/z01-after-restore.json"; echo "check exit $?"

say "ROUND TRIP red: the unchanged 2026-11-06 round trip with the untracked mutant served to every node process"
cp $T/z01-roundtrip.json "$W/z01-roundtrip-green-kept.json"
NODE_OPTIONS="--import=$HOOK" Z01_TICK_MUTANT=untracked node $T/z01-roundtrip.mjs > "$W/z01-roundtrip-red-hook-untracked.log" 2>&1; echo "exit $?"
cat "$W/z01-roundtrip-red-hook-untracked.log"
mv $T/z01-roundtrip.json "$W/z01-roundtrip-red-hook-untracked.json"; cp "$W/z01-roundtrip-green-kept.json" $T/z01-roundtrip.json
say "done"
