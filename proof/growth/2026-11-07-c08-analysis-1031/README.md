# C-08, the 2026-10-31 copy-to-level journey UNCHANGED, run on the tip: it fails (the baseline of the derived copy)

Worker: w-editor (chat xray-engine-64). Date: 2026-11-07. Branch feature/proof-c08-analysis-1107; evidence commit `b28160016` (`git diff b28160016 HEAD -- src` is empty on the delivered tip). Headless Chromium on this clone's dev server (port 8127), desktop 1280x800 and tablet 834x1112.
What: `browser/copy-to-level.mjs` is a byte-identical copy of `proof/growth/2026-10-31-c08-copy-to-level/browser/copy-to-level.mjs` (SHA-256 `930258f0a4d93f8d94dee8eae7dad3d040ea13cbdeaafa80323d9f0039f8414b`; `cmp` equal).
Result: **FAIL, 4 of 66 checks failed (2 at each size; 31 of 33 held per size, 0 browser errors)**:
- `copy-to-level.mjs:111` "'Copy as' offers 'One copy on another level'": the option reads "To another level" since 2026-11-05 (wave 72: the longer text was cut off at 834 px);
- `copy-to-level.mjs:146` "Copy added one copy of every wall, opening, room tag and the slab, with the wall dimensions, and the preview counted them all": the preview lists 16 objects where the old sum is 15, because since 2026-11-06 (wave 75) a roof goes with the walls it stands over and the copy of the whole of Ground carries a copy of its roof.
Output `browser/copy-to-level.out.txt`, evidence `browser/copy-to-level.json`. Both causes are intended changes of mine; the derived copy `proof/growth/2026-11-07-c08-analysis-1031-derived/` passes. See `proof/growth/2026-11-07-c08-analysis/README.md` section 3.
Nothing here ticks a row. Jev review is pending.
