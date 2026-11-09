# U-06 fixes, ripple check 1: the cited T-14 journey (the Choose box) on the fix (2026-11-08)

Proof only; nothing here ticks a row; Jev review is pending and nothing here is an approval.

- **Why:** the fix gives every measurement row's Choose box a 24 px minimum (`src/styles.css`). The T-14 journey (bulk edit, undo and recovery) chooses runs by that box all the way through, so it is the journey most likely to notice a layout or targeting change.
- **What ran:** `browser/t14-batch.mjs` and `browser/t14-lib.mjs` are BYTE-IDENTICAL copies of `proof/growth/2026-11-06-t14-batch-restore/browser/` (`cmp` reports no difference; sha256 prefixes 44812720a674 and 08a8f5d6ed13), copied one folder over so that its relative imports and result paths resolve here. Run unchanged, once per viewport (`--vp=desktop`, `--vp=tablet`) against my dev server on port 8127 with the fix committed (HEAD `2fc69edee`).
- **Result:** **PASS at 1280x800 and at 834x1112: 6 scenario runs, 54 checks, 17 captures each, 0 browser errors**, the same scenarios (S1 to S6) and the same number of checks as the committed result of the original package (2026-11-06, commit `e4120e105`). `../2026-11-08-u06-fix/probe/compare-ripple.mjs` puts the two side by side (`../2026-11-08-u06-fix/probe/ripple.out.txt`).
- **What "before" means here:** the committed result of 2026-11-06, not a re-run on the tip `79c416509`. The journey was not run on the tip's style sheet.
- **Captures:** 17 per viewport under `runs/` were not opened by me; the verdict rests on the journey's own checks and their count. The Choose boxes are not measured by this journey (the U-06 scan in `../2026-11-08-u06-fix-green` does that: 0 targets under 24 px).
