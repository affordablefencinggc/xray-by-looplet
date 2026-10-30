# R-07 re-run on the button branch (2026-10-30, w-field)

Row: **R-07 Materials, lighting and render views (partial)**

Why: the button branch (`feature/review3d-design-button-components`: a Show my design button in `SourceBuildingViewer.tsx`, the source-linked components recording a view in `SourceModelViewer.tsx`) changes src/studio/SourceBuildingViewer.tsx, which this row lists.

Result: PASS at both sizes, 0 browser errors: the 11 recorded Visual settings restored; the canvas pixel hash at record time, after restore and in the PNG's model area 359024024 (desktop) and 985744714 (tablet), the same as w-services' pins.

## What was run

- Code commit `18612d62` on `feature/review3d-design-button-components` (integration `b614b730`, wave 25, plus the branch). Clone `C:\repos\xray-engine-w-reprove`; clean source tree; nothing installed; own vite dev server 127.0.0.1:8137; headless Chromium; real pointer and keyboard input.
- Harness: `browser/r07-settings.mjs`, copied unchanged from `proof/growth/2026-10-29-review3d-R-07/browser`.
- Command: `node proof/growth/2026-10-30-design-button-reprove-R-07/browser/r07-settings.mjs http://127.0.0.1:8137/`; exit 0; log `browser/green.log`; evidence `browser/r07-settings-green.json`.

## Captures

Opened: none beyond the earlier reads (the figures are the same).

## Register

The row is partial; this run backs the delivery's proposed wording (proof/growth/2026-10-30-review3d-design-button-components/README.md).

## Limits

As in the row. Headless Chromium on a development server. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
