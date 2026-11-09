# U-05 analysis: the cited contrast and labels journey, run unchanged (2026-11-09)

Proof only; nothing here ticks a row; Jev review is pending and nothing here is an approval. The reading is in `../2026-11-09-u05-analysis/README.md`.

- **The file:** `browser/u05-focus-contrast-labels.mjs` is a BYTE-IDENTICAL copy of `proof/growth/2026-10-22-u05-focus-contrast-labels/browser/u05-focus-contrast-labels.mjs` (`cmp` reports no difference), the journey the register cites for U-05's contrast, names and Tab walk: 13 screens with a drawing open, 0 unnamed controls, 0 texts below AA, the first 60 Tab stops of Drawings, Takeoff and Estimate with a visible indicator, the resize handles' bar, the Takeoff tab by Enter.
- **Run:** unchanged, from this folder, against my dev server on port 8127, on the integration tip `126d1248e` (first pass on `b6683c9d2`: the same). Console `browser/u05-focus-contrast-labels.mjs.out.txt`, result `browser/u05-focus-contrast-labels.json`.
- **Result: PASS**, 3 checks at 1280x800 and 3 at 834x1112 ("U-05 PASS"). No moved word, nothing to derive.
- **What it does not see (found by the new probes, `../2026-11-09-u05-analysis-a11y`):** it reads each text's computed colour against the composited background and ignores the opacity of the element and its ancestors, so two small texts that fall to 3.25:1 and 3.9:1 through opacity read as passing; it does not measure non-text contrast, so the text-field borders at 1.94 to 2.46:1 are outside its rules.
- **Captures** (`runs/<size>/`: the keyboard focus on Takeoff, the Design workspace, the Estimate evidence label): **not opened**; the verdict rests on the journey's own checks.
