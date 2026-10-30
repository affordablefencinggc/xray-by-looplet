# R-01 re-run on the R-09 design-measure branch (w-services, 2026-10-30)

Row: **R-01**

Why: `node scripts/proof-expiry.mjs` on `feature/review3d-r09-design-measure` lists R-01 as expired ("changed since f18496c0: src/studio/SourceBuildingViewer.tsx", also SourceModelViewer.tsx): the design measure puts about 25 lines of calls and a panel in the building viewer (commit `68470444e`).

Result: PASS at desktop 1280x800 and tablet 834x1112, 0 browser errors; 8 walks, 138 checks, 48 captures, as at the previous pin.

## What was run

- Code commit `68470444e` on `feature/review3d-r09-design-measure` (the wave 32 tip `9d7f6deb4` plus the design measure); clean source tree (the evidence records no change under src); my own dev server 127.0.0.1:8131; `TEMP` and `TMP` in the clone; headless Chromium; real pointer and keyboard input; nothing installed.
- Harness: `browser/r01-orbit-pan-zoom-fit.mjs` and `browser/walk-lib.mjs`, from `proof/growth/2026-10-30-design-button-reprove-R-01/browser`, copied unchanged (`git show HEAD:<path>`, each checked with `cmp`) from the row's latest package.
- Command: `node proof/growth/2026-10-30-r09-design-reprove-R-01/browser/r01-orbit-pan-zoom-fit.mjs http://127.0.0.1:8131/` (log `browser/run.log`, evidence `browser/r01-orbit-pan-zoom-fit.json`); exit 0.

## Captures opened

`runs/desktop-1280x800/authored-in-visualise-04-after-fit.png`: the authored design in Visualise after Fit, whole building in view with its roof, the viewer toolbars, and the evidence column now showing a Measure distance button above Building part (the design measure; the walk does not use it).

## Proposed register text (append to the row; the chief pins)

Re-run 2026-10-30 on the R-09 design-measure branch (w-services; src/studio/SourceBuildingViewer.tsx changed): PASS in headless Chromium at desktop 1280x800 and tablet 834x1112, 0 browser errors, the same walks and counts as the previous pin (8 walks, 138 checks, 48 captures, as at the previous pin). Code commit `68470444e`. Re-proof: `proof/growth/2026-10-30-r09-design-reprove-R-01/README.md`.

## Limits

As in the row. Headless Chromium on a development server. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
