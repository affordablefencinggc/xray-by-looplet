# U-05 analysis: the cited focus walk, run unchanged (2026-11-09)

Proof only; nothing here ticks a row; Jev review is pending and nothing here is an approval. The reading is in `../2026-11-09-u05-analysis/README.md`.

- **The file:** `browser/focus-walk.mjs` is a BYTE-IDENTICAL copy of `proof/growth/2026-10-29-ux-focus-walk/browser/focus-walk.mjs` (`cmp` reports no difference), the walk the register cites for "Tab walked to the end of nine screens and panels at both sizes".
- **Run:** unchanged, from this folder, on the integration tip `126d1248e` (first pass on `b6683c9d2`: the same). Console `browser/focus-walk.mjs.out.txt`, result `browser/focus-walk.json`.
- **Result: FAIL**, at 1280x800 on Drawings: `no visible focus: BUTTON "Expand workspace diagnostics"` and `wholly hidden when focused: BUTTON "Expand workspace diagnostics"`. The walk throws there, so the other eight desktop screens are never reached; its 834x1112 run walks all nine screens with 0 problems. No locator word or hook moved: the failure is an app finding (the diagnostics toggle lies under the Live assistant launcher at 1280 px; the U-06 analysis found the same control as finding (f) with a cover probe).
- **The other eight desktop screens:** `../2026-11-09-u05-analysis-focus-collect` is the same walk as a collecting derived copy: the same two problems on Design and Visualise too, 0 on the rest.
- **Captures** (`runs/<size>/focus-NN-<screen>.png`, one per screen walked, at the last stop): **not opened**.
