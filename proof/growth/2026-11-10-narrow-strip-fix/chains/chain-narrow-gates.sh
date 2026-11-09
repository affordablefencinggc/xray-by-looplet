#!/bin/bash
# Narrow-width follow-up (2026-11-10): the gates on the committed fix tree: typecheck, the whole registered source suite (no new suite: focusContrast.test.ts is registered already, manifest untouched), the planning suites, the web build.
R="C:/repos/xray-engine-w-editor"
S="C:/Users/danie/AppData/Local/Temp/claude/5ee0d2b9570e4824/a9a3e1d6-025b-482e-9f2d-c7f299dc2fe4/scratchpad"
cd "$R"
export PATH="$PWD/node_modules/.bin:$PATH"
: > "$S/narrowfix-gates.log"
echo "commit under test: $(git rev-parse HEAD)" >> "$S/narrowfix-gates.log"
git status --short -- src scripts >> "$S/narrowfix-gates.log"
npx tsc --noEmit > "$S/narrowfix-gate-tsc.log" 2>&1; echo "DONE tsc exit $?" >> "$S/narrowfix-gates.log"
node scripts/run-src-tests.mjs > "$S/narrowfix-gate-src-tests.log" 2>&1; echo "DONE src tests exit $?" >> "$S/narrowfix-gates.log"
node --test planning/professional-coverage/assessment.test.mjs planning/professional-coverage/audit-crosswalk.test.mjs planning/professional-coverage/audit-reference-lock.test.mjs planning/professional-coverage/evidence-paths.test.mjs planning/professional-coverage/industries.test.mjs planning/professional-coverage/public-assets.test.mjs planning/industry-work/coordination.test.mjs planning/industry-work/workflows.test.mjs planning/industry-specs/validate.test.mjs > "$S/narrowfix-gate-planning.log" 2>&1; echo "DONE planning suites exit $?" >> "$S/narrowfix-gates.log"
npm run build > "$S/narrowfix-gate-build.log" 2>&1; echo "DONE build exit $?" >> "$S/narrowfix-gates.log"
rm -rf .vercel
git status --short -- src scripts >> "$S/narrowfix-gates.log"
echo "CHAIN DONE" >> "$S/narrowfix-gates.log"
