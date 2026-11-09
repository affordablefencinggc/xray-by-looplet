#!/bin/bash
# The gates on the committed U-06 fix tree with (e), merged with the wave 125 tip ccbab7409: typecheck, the whole registered source suite (no new suite, manifest untouched), the planning suites, the web build.
R="C:/repos/xray-engine-w-editor"
S="C:/Users/danie/AppData/Local/Temp/claude/5ee0d2b9570e4824/a9a3e1d6-025b-482e-9f2d-c7f299dc2fe4/scratchpad"
cd "$R"
export PATH="$PWD/node_modules/.bin:$PATH"
: > "$S/u06e-gates.log"
echo "commit under test: $(git rev-parse HEAD)" >> "$S/u06e-gates.log"
git status --short -- src scripts >> "$S/u06e-gates.log"
npx tsc --noEmit > "$S/u06e-gate-tsc.log" 2>&1; echo "DONE tsc exit $?" >> "$S/u06e-gates.log"
node scripts/run-src-tests.mjs > "$S/u06e-gate-src-tests.log" 2>&1; echo "DONE src tests exit $?" >> "$S/u06e-gates.log"
node --test planning/professional-coverage/assessment.test.mjs planning/professional-coverage/audit-crosswalk.test.mjs planning/professional-coverage/audit-reference-lock.test.mjs planning/professional-coverage/evidence-paths.test.mjs planning/professional-coverage/industries.test.mjs planning/professional-coverage/public-assets.test.mjs planning/industry-work/coordination.test.mjs planning/industry-work/workflows.test.mjs planning/industry-specs/validate.test.mjs > "$S/u06e-gate-planning.log" 2>&1; echo "DONE planning exit $?" >> "$S/u06e-gates.log"
npm run build > "$S/u06e-gate-build.log" 2>&1; echo "DONE build exit $?" >> "$S/u06e-gates.log"
rm -rf .vercel
git status --short -- src scripts >> "$S/u06e-gates.log"
echo "CHAIN DONE" >> "$S/u06e-gates.log"
