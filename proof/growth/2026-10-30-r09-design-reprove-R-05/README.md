# R-05 re-run on the R-09 design-measure branch (w-services, 2026-10-30)

Row: **R-05**

Why: `node scripts/proof-expiry.mjs` on `feature/review3d-r09-design-measure` lists R-05 as expired ("changed since f18496c0: src/studio/SourceBuildingViewer.tsx"): the design measure puts about 25 lines of calls and a panel in the building viewer (commit `68470444e`).

Result: PASS at desktop 1280x800 and tablet 834x1112, 0 browser errors; 26 captures from the kinds journey (12 pointer picks, one of every kind) and 8 from the evidence journey, as at the previous pin.

## What was run

- Code commit `68470444e` on `feature/review3d-r09-design-measure` (the wave 32 tip `9d7f6deb4` plus the design measure); clean source tree (the evidence records no change under src); my own dev server 127.0.0.1:8131; `TEMP` and `TMP` in the clone; headless Chromium; real pointer and keyboard input; nothing installed.
- Harness: `browser/r05-pick-kinds.mjs` and `browser/r05-pick-evidence.mjs`, from `proof/growth/2026-10-30-wave32-reprove-R-05/browser` (identical to the design-button package's), copied unchanged (`git show HEAD:<path>`, each checked with `cmp`) from the row's latest package.
- Command: `node proof/growth/2026-10-30-r09-design-reprove-R-05/browser/r05-pick-kinds.mjs http://127.0.0.1:8131/` (log `browser/kinds-green.log`, evidence `browser/r05-kinds-green.json`, captures `runs-kinds/`) and `node proof/growth/2026-10-30-r09-design-reprove-R-05/browser/r05-pick-evidence.mjs http://127.0.0.1:8131/` (log `browser/green.log`, evidence `browser/r05-green.json`, captures `runs/`); exit 0.

## Captures opened

`runs-kinds/tablet-834x1112/02-roof-roof-main-south.png`: the Ruffles Prepared reconstruction with a roof picked; Page 15, Roof plan: west, the original sheet with an orange box round the roof area, evidence reference "Page 15 - inferred" and the line about the source-bound roof mass extent.

## Proposed register text (append to the row; the chief pins)

Re-run 2026-10-30 on the R-09 design-measure branch (w-services; src/studio/SourceBuildingViewer.tsx changed): PASS in headless Chromium at desktop 1280x800 and tablet 834x1112, 0 browser errors, the same walks and counts as the previous pin (26 captures from the kinds journey (12 pointer picks, one of every kind) and 8 from the evidence journey, as at the previous pin). Code commit `68470444e`. Re-proof: `proof/growth/2026-10-30-r09-design-reprove-R-05/README.md`.

## Limits

As in the row. Headless Chromium on a development server. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
