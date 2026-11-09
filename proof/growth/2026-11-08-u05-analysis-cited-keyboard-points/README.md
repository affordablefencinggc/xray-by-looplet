# U-05 analysis: the cited keyboard-placement journey on the Measure plan, run unchanged (2026-11-09)

Proof only; nothing here ticks a row; Jev review is pending and nothing here is an approval. The reading is in `../2026-11-09-u05-analysis/README.md`.

- **The file:** `browser/u05-keyboard-points.mjs` is a BYTE-IDENTICAL copy of `proof/growth/2026-10-29-u05-keyboard-points/browser/u05-keyboard-points.mjs` (`cmp` reports no difference), the journey the register cites for keyboard placement on the Measure plan (cross-hair, arrow keys, Shift and Alt steps, Enter places, Escape cancels, the live-region announcements; a 4 m line calibrated and measured at 4.00 m by keyboard after a pointer set-up).
- **Run:** unchanged, from this folder, on the integration tip `126d1248e` (first pass on `b6683c9d2`: the same). Console `browser/u05-keyboard-points.mjs.out.txt`, result `browser/u05.json`.
- **Result: PASS**: 2 runs (1280x800, 834x1112), 24 checks, 8 captures ("U-05 PASS: 2 runs, 24 checks, 8 captures"). No moved word.
- **What it does not do:** it opens the drawing and goes to Measure with the mouse; `../2026-11-08-u05-analysis-keyboard-only` is the journey with no pointer at all, from the first Tab to a saved price book, and it uses the steering helpers of this one.
- **Captures** (`runs/<size>/01-cross-hair-on-left-end` ... `04-run-measured`): **not opened** here (the keyboard-only journey's own captures are, and use the same steering).
