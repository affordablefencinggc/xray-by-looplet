# U-05 analysis: the cited keyboard-placement journey on the Design plan, run unchanged (2026-11-09)

Proof only; nothing here ticks a row; Jev review is pending and nothing here is an approval. The reading is in `../2026-11-09-u05-analysis/README.md`.

- **The file:** `browser/u05-design-keyboard.mjs` is a BYTE-IDENTICAL copy of `proof/growth/2026-10-29-u05-design-keyboard/browser/u05-design-keyboard.mjs` (`cmp` reports no difference), the journey the register cites for keyboard placement on the Design plan (the cross-hair in drawing millimetres, Enter placing a wall point through the same function a click uses, a typed length, Enter and Shift+Enter picking in Select, window and crossing selection by mouse still working).
- **Run:** unchanged, from this folder, on the integration tip `126d1248e` (first pass on `b6683c9d2`: the same). Console `browser/u05-design-keyboard.mjs.out.txt`, result `browser/u05-design.json`.
- **Result: PASS**: 2 runs, 30 checks, 14 captures ("U-05 Design PASS: 2 runs, 30 checks, 14 captures"). No moved word.
- **Capture opened:** `runs/desktop-1280x800/01-cross-hair.png`: the Design plan with the cross-hair (a red cross) and the dark announcement bar "Cross-hair at X 4602.5, Y 3000 mm." above the plan; the plan's own focus ring is a thin grey-green line at its edge (the a11y scan measures it at 2.5:1 with 2 px cut by its container). **Not opened:** the other 13.
- **What it does not do:** it does not measure the plan's focus ring; the Design canvas beyond placing and picking, the 3D view and keyboard vertex editing are not covered (the register lists them as remaining).
