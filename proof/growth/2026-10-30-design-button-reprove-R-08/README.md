# R-08 re-run on the button branch (2026-10-30, w-field)

Row: **R-08 Viewpoint snapshots (partial)**

Why: the button branch (`feature/review3d-design-button-components`: a Show my design button in `SourceBuildingViewer.tsx`, the source-linked components recording a view in `SourceModelViewer.tsx`) changes src/studio/SourceBuildingViewer.tsx, which this row lists.

Result: PASS, 2 walks, 48 checks, 14 captures, 0 browser errors, clean source tree: the record with its selection and note, Restore with identical pixels, after a reload too, and another drawing with no record.

## What was run

- Code commit `18612d62` on `feature/review3d-design-button-components` (integration `b614b730`, wave 25, plus the branch). Clone `C:\repos\xray-engine-w-reprove`; clean source tree; nothing installed; own vite dev server 127.0.0.1:8137; headless Chromium; real pointer and keyboard input.
- Harness: `browser/r08-current-reproof.mjs`, copied unchanged from `proof/growth/2026-10-29-review3d-R-08/browser`.
- Command: `node proof/growth/2026-10-30-design-button-reprove-R-08/browser/r08-current-reproof.mjs http://127.0.0.1:8137/`; exit 0; log `browser/green.log`; evidence `browser/r08-current-green.json`.

## Captures

Opened: none beyond the earlier reads.

## Register

The row is partial; this run backs the delivery's proposed wording (proof/growth/2026-10-30-review3d-design-button-components/README.md).

## Limits

As in the row. Headless Chromium on a development server. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
