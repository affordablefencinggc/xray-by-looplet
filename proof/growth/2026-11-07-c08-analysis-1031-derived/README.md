# C-08, the 2026-10-31 copy-to-level journey as a DERIVED copy (two edits, 7 changed lines), run on the tip: PASS

Worker: w-editor (chat xray-engine-64). Date: 2026-11-07. Branch feature/proof-c08-analysis-1107; evidence commit `b28160016` (`git diff b28160016 HEAD -- src` is empty on the delivered tip). Headless Chromium on this clone's dev server (port 8127), desktop 1280x800 and tablet 834x1112.
**This is a DERIVED copy of `proof/growth/2026-10-31-c08-copy-to-level/browser/copy-to-level.mjs`, not the original.** `browser/diffs/copy-to-level.mjs.diff` is the exact `diff -u`:
1. line 111: the Copy as select must offer "To another level" (was "One copy on another level"; the text was shortened in wave 72);
2. line 146: a copy of the whole of Ground adds one copy of its roof as well (`roofsAdded`, read from the stored design, must be 1) and the preview counts it (`listed === carriers + dimensions + roofsAdded`); the old sum had no roof (a roof goes with its walls since wave 75).
Nothing else differs. The unchanged original fails on the tip (`proof/growth/2026-11-07-c08-analysis-1031/`).
Result: **PASS at both sizes, 33 of 33 per size, 66 in all**, 0 browser errors (`browser/copy-to-level.out.txt`, `browser/copy-to-level.json`).
The harness's own expected-red mode was not re-run. Nothing here ticks a row. Jev review is pending.
