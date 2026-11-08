# N-07 fix: the unchanged 10-30 wording journey, on the old source and on the fix (2026-11-08)

Part of `proof/growth/2026-11-08-n07-fix-advice/README.md`. Proof only. This folder shows why the journey had to be updated: the original asserts the old sentence, so it goes red on the fix.

- Journey: `h1/three-phase-wording.mjs`, a BYTE-IDENTICAL copy (`cmp` checked, sha256 prefix 277bc1c20fe3) of `proof/growth/2026-10-30-electrical-n07-panel-schedule-reproof/h1/three-phase-wording.mjs`, at the same depth.
- On the pre-fix source of the integration tip 38132d620 (swapped in byte for byte): **PASS**, 6 checks and 2 captures a size (`h1/green-harness.on-old-source.json`, captures in `h1/runs-on-old-source/`, console `h1/three-phase-wording.mjs.on-old-source.out.txt`).
- On the committed fix 0d49ce893: **FAIL** at line 110 (`assert.ok(text.includes(guidance), text)`) because the page no longer says ", or identify the 3-pole device in the way equipment fields"; the console `h1/three-phase-wording.mjs.on-fix.out.txt` prints the page text, which now reads "... record three ways, one each for L1, L2 and L3. The supplied records do not show which arrangement applies, so this tool cannot tell."
- The updated copies that replace it are `2026-11-08-n07-fix-advice-wording-1026` and `-1030`. The captures in `h1/runs-on-old-source/` were not opened (they show the old sentence).
