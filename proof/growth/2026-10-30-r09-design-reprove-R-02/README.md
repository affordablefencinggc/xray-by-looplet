# R-02 re-run on the R-09 design-measure branch (w-services, 2026-10-30)

Row: **R-02**

Why: `node scripts/proof-expiry.mjs` on `feature/review3d-r09-design-measure` lists R-02 as expired ("changed since f18496c0: src/studio/SourceBuildingViewer.tsx"): the design measure puts about 25 lines of calls and a panel in the building viewer (commit `68470444e`).

Result: PASS at desktop 1280x800 and tablet 834x1112, 0 browser errors; 4 walks, 106 checks, 38 captures, as at the previous pin.

## What was run

- Code commit `68470444e` on `feature/review3d-r09-design-measure` (the wave 32 tip `9d7f6deb4` plus the design measure); clean source tree (the evidence records no change under src); my own dev server 127.0.0.1:8131; `TEMP` and `TMP` in the clone; headless Chromium; real pointer and keyboard input; nothing installed.
- Harness: `browser/r02-fly-walk.mjs`, from `proof/growth/2026-10-30-design-button-reprove-R-02/browser`, copied unchanged (`git show HEAD:<path>`, each checked with `cmp`) from the row's latest package.
- Command: `node proof/growth/2026-10-30-r09-design-reprove-R-02/browser/r02-fly-walk.mjs http://127.0.0.1:8131/` (log `browser/run.log`, evidence `browser/r02-fly-walk.json`); exit 0.

## Captures opened

`runs/tablet-834x1112/04-walking-started.png`: the Design workspace on the tablet with Walk-through pressed, the plan above and the 3D view below, "Walking on Ground, floor at 0.000 m", the WASD and mouse instructions, and the lifecycle legend.

## Proposed register text (append to the row; the chief pins)

Re-run 2026-10-30 on the R-09 design-measure branch (w-services; src/studio/SourceBuildingViewer.tsx changed): PASS in headless Chromium at desktop 1280x800 and tablet 834x1112, 0 browser errors, the same walks and counts as the previous pin (4 walks, 106 checks, 38 captures, as at the previous pin). Code commit `68470444e`. Re-proof: `proof/growth/2026-10-30-r09-design-reprove-R-02/README.md`.

## Limits

As in the row. Headless Chromium on a development server. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
