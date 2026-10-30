# R-05 re-run on the button branch (2026-10-30, w-field)

Row: **R-05 Source-linked 3D inspection**

Why: the button branch (`feature/review3d-design-button-components`: a Show my design button in `SourceBuildingViewer.tsx`, the source-linked components recording a view in `SourceModelViewer.tsx`) changes src/studio/SourceBuildingViewer.tsx, which this row lists.

Result: PASS at desktop 1280x800 and tablet 834x1112, 0 browser errors. The 12 pointer picks (one of every kind), their offered references and their region boxes are identical to the pin at both sizes; w-services' three roof picks are the same.

## What was run

- Code commit `18612d62` on `feature/review3d-design-button-components` (integration `b614b730`, wave 25, plus the branch). Clone `C:\repos\xray-engine-w-reprove`; clean source tree; nothing installed; own vite dev server 127.0.0.1:8137; headless Chromium; real pointer and keyboard input.
- Harness: `browser/r05-pick-kinds.mjs` and `browser/r05-pick-evidence.mjs`, copied unchanged from `proof/growth/2026-10-30-review3d-R-05-pointer-kinds/browser` (the row's pin).
- Command: `node proof/growth/2026-10-30-design-button-reprove-R-05/browser/r05-pick-kinds.mjs http://127.0.0.1:8137/` (log `browser/kinds-green.log`, evidence `browser/r05-kinds-green.json`) and `.../r05-pick-evidence.mjs` (log `browser/green.log`, evidence `browser/r05-green.json`); both exit 0.

## Captures

Opened: tablet 03 (the south wall's line on Page 13) and desktop 11 (Bed 2 picked from the Rear view, its box on Page 13).

## Proposed register text (append to the row)

Re-run and pinned 2026-10-30 on the button branch (w-field; src/studio/SourceBuildingViewer.tsx changed): PASS in headless Chromium at desktop 1280x800 and tablet 834x1112, 0 browser errors, the same checks and figures as the previous pin. Code commit `18612d62`. Code: `src/studio/SourceBuildingViewer.tsx`; `src/studio/sourceBuilding.ts`; `public/models/ruffles/source-building.json`. Re-proof: `proof/growth/2026-10-30-design-button-reprove-R-05/README.md`.

## Limits

As in the row. Headless Chromium on a development server. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
