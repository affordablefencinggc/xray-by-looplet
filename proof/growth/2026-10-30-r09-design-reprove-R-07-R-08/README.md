# R-07 and R-08 re-run on the R-09 design-measure branch (w-services, 2026-10-30)

Row: **R-07 and R-08**

Why: `node scripts/proof-expiry.mjs` on `feature/review3d-r09-design-measure` lists R-07 and R-08 as expired ("changed since f18496c0: src/studio/SourceBuildingViewer.tsx", also SourceModelViewer.tsx): the design measure puts about 25 lines of calls and a panel in the building viewer (commit `68470444e`).

Result: PASS at desktop 1280x800 and tablet 834x1112, 0 browser errors; 40 captures and 6 exports (Ruffles reconstruction 14, authored design with Show my design 14, components of demo-house.dxf 12), as at the previous pin.

## What was run

- Code commit `68470444e` on `feature/review3d-r09-design-measure` (the wave 32 tip `9d7f6deb4` plus the design measure); clean source tree (the evidence records no change under src); my own dev server 127.0.0.1:8131; `TEMP` and `TMP` in the clone; headless Chromium; real pointer and keyboard input; nothing installed.
- Harness: `browser/r07-r08-all-surfaces.mjs` with its three walks and `button-lib.mjs`, from `proof/growth/2026-10-25-r08-record-restore/browser`, copied unchanged (`git show HEAD:<path>`, each checked with `cmp`) from the row's latest package.
- Command: `node proof/growth/2026-10-30-r09-design-reprove-R-07-R-08/browser/r07-r08-all-surfaces.mjs http://127.0.0.1:8131/` (log `browser/r07-r08-all-surfaces.log`); exit 0.

## Captures opened

The three walks are the ones opened in earlier re-runs of this package at the same figures (`proof/growth/2026-10-30-r12-reprove-R-07-R-08/README.md`); this run's merged JSON is PASS with 40 captures. The two rows share one package: pin both with one pin-verify run.

## Proposed register text (append to the row; the chief pins)

Re-run 2026-10-30 on the R-09 design-measure branch (w-services; src/studio/SourceBuildingViewer.tsx changed): PASS in headless Chromium at desktop 1280x800 and tablet 834x1112, 0 browser errors, the same walks and counts as the previous pin (40 captures and 6 exports (Ruffles reconstruction 14, authored design with Show my design 14, components of demo-house.dxf 12), as at the previous pin). Code commit `68470444e`. Re-proof: `proof/growth/2026-10-30-r09-design-reprove-R-07-R-08/README.md`.

## Limits

As in the row. Headless Chromium on a development server. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
