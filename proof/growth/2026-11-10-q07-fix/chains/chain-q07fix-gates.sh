#!/bin/bash
# Q-07 fix A (2026-11-10): the gates on the committed fix tree: typecheck, the whole source suite (the NEW suite src/studio/worksheetTakeoffDrift.test.ts is added to scripts/src-test-files.json for the run ONLY, from a saved copy, and the manifest is restored byte for byte afterwards:
# the chief registers it in his own commit), the planning suites, the web build.
R="C:/repos/xray-engine-w-editor"
S="C:/Users/danie/AppData/Local/Temp/claude/5ee0d2b9570e4824/a9a3e1d6-025b-482e-9f2d-c7f299dc2fe4/scratchpad"
cd "$R"
export PATH="$PWD/node_modules/.bin:$PATH"
: > "$S/q07fix-gates.log"
echo "commit under test: $(git rev-parse HEAD)" >> "$S/q07fix-gates.log"
git status --short -- src scripts >> "$S/q07fix-gates.log"
npx tsc --noEmit > "$S/q07fix-gate-tsc.log" 2>&1; echo "DONE tsc exit $?" >> "$S/q07fix-gates.log"
cp scripts/src-test-files.json "$S/src-test-files.saved.json"
node -e '
const fs = require("fs"); const f = "scripts/src-test-files.json"; const list = JSON.parse(fs.readFileSync(f, "utf8"));
if (list.includes("src/studio/worksheetTakeoffDrift.test.ts")) throw new Error("already registered");
list.push("src/studio/worksheetTakeoffDrift.test.ts"); fs.writeFileSync(f, JSON.stringify(list, null, 2) + "\n");' 
node scripts/run-src-tests.mjs > "$S/q07fix-gate-src-tests.log" 2>&1; echo "DONE src tests exit $?" >> "$S/q07fix-gates.log"
cp "$S/src-test-files.saved.json" scripts/src-test-files.json
git diff --quiet -- scripts/src-test-files.json && echo "manifest restored: identical to HEAD" >> "$S/q07fix-gates.log" || echo "MANIFEST DIFFERS FROM HEAD AFTER RESTORE" >> "$S/q07fix-gates.log"
node --test planning/professional-coverage/assessment.test.mjs planning/professional-coverage/audit-crosswalk.test.mjs planning/professional-coverage/audit-reference-lock.test.mjs planning/professional-coverage/evidence-paths.test.mjs planning/professional-coverage/industries.test.mjs planning/professional-coverage/public-assets.test.mjs planning/industry-work/coordination.test.mjs planning/industry-work/workflows.test.mjs planning/industry-specs/validate.test.mjs > "$S/q07fix-gate-planning.log" 2>&1; echo "DONE planning suites exit $?" >> "$S/q07fix-gates.log"
npm run build > "$S/q07fix-gate-build.log" 2>&1; echo "DONE build exit $?" >> "$S/q07fix-gates.log"
rm -rf .vercel
git status --short -- src scripts >> "$S/q07fix-gates.log"
echo "CHAIN DONE" >> "$S/q07fix-gates.log"
