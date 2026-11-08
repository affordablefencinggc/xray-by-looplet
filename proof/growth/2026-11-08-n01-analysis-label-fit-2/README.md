# N-01 analysis: labels (run unchanged)

FAIL: "Walk 38 failed: 164 lines, 3 text-area overruns, browser errors none" (the recorded green, `2026-10-26-n01-label-fit-2/steps/N-01.md`: 82 lines a size, 0 overruns). THE APPLICATION, not the journey: desktop 2 overruns (the source label of the unlisted circuit X-9, "Source reference not listed - X-9", 8.0 past the text area and clipped; the circuit label "Circuit WWWWW...W-MMMM", 0.5), tablet 1 (the same source label, 6.8). Details in `walk-38/out/labels.json`.

It checks: for every text line in every node of a diagram with long and awkward ids (KITCHEN-RANGE-OVEN-MAIN, WWWWWWWW-MMMM, a run of zeros, an unlisted X-9, a board with 36 W), the drawn text's box against the node's text area.

`walk-38/labels.mjs` is a **byte-identical copy** of `proof/growth/2026-10-26-n01-label-fit-2/walk-38/labels.mjs` (SHA-256 starts 64da860e04c3, checked with `cmp`). NOTHING was edited. The same bytes are in `proof/growth/2026-10-24-chrome-checklist/walk-38/labels.mjs` (checked with `cmp`). It takes `<baseUrl> <outDir>`.

Words and hooks searched for renaming before trusting it: No renamed word in the way (it measures SVG boxes, not words). Its left and right captures are byte-identical at both sizes: the diagram is now fitted to the panel, so there is nothing to scroll to.

Run on 2026-11-08 on the integration tip 133d7f58a (wave 115), one browser job at a time on my dev server (port 8127): `cd walk-38` then `node labels.mjs http://127.0.0.1:8127/` (the chains are `run-chain*.sh` in `../2026-11-08-n01-analysis/`).

Console output of the run (first lines):

```
desktop ok
tablet ok
Walk 38 failed: 164 lines, 3 text-area overruns, browser errors none
```

Captures in this folder: 4 PNG. Opened: all four captures (`walk-38/out/w38-labels-left|right-desktop|tablet.png`): the unlisted source node reads "Source reference not listed - X-" with the 9 cut in half. What the journey proves, what it leaves short and the verdict: `../2026-11-08-n01-analysis/README.md`.
