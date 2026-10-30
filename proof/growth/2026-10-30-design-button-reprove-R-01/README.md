# R-01 re-run on the button branch (2026-10-30, w-field)

Row: **R-01 Orbit, pan, zoom and fit**

Why: the button branch (`feature/review3d-design-button-components`: a Show my design button in `SourceBuildingViewer.tsx`, the source-linked components recording a view in `SourceModelViewer.tsx`) changes src/studio/SourceBuildingViewer.tsx and src/studio/SourceModelViewer.tsx, which this row lists.

Result: PASS at desktop 1280x800 and tablet 834x1112: 8 walks, 138 checks, 48 captures, 0 browser errors, the same check ids as w-services' re-run (the traced plan, the design in Design, the Authored design in Visualise, the Ruffles reconstruction).

## What was run

- Code commit `18612d62` on `feature/review3d-design-button-components` (integration `b614b730`, wave 25, plus the branch). Clone `C:\repos\xray-engine-w-reprove`; clean source tree; nothing installed; own vite dev server 127.0.0.1:8137; headless Chromium; real pointer and keyboard input.
- Harness: `browser/r01-orbit-pan-zoom-fit.mjs` and `browser/walk-lib.mjs`, copied unchanged from `proof/growth/2026-10-25-r01-orbit-pan-zoom-fit/browser` (the harness of the row's pin and of w-services' re-run `proof/growth/2026-10-29-review3d-reprove-R-01`).
- Command: `node proof/growth/2026-10-30-design-button-reprove-R-01/browser/r01-orbit-pan-zoom-fit.mjs http://127.0.0.1:8137/`; exit 0; log `browser/run.log`; evidence `browser/r01-orbit-pan-zoom-fit.json`. Suite `src/studio/orbitKeyboard.test.ts`: 8 of 8 (`tests/orbit-keyboard-suite.log`).

## Captures

Opened: desktop authored-in-visualise 04 (after Fit, the design back in view), tablet ruffles-reconstruction 06 (Home, back in view).

## Proposed register text (append to the row)

Re-run and pinned 2026-10-30 on the button branch (w-field; src/studio/SourceBuildingViewer.tsx and src/studio/SourceModelViewer.tsx changed): PASS in headless Chromium at desktop 1280x800 and tablet 834x1112, 0 browser errors, the same checks and figures as the previous pin. Code commit `18612d62`. Code: `src/studio/SourceModelViewer.tsx`; `src/studio/SourceBuildingViewer.tsx`; `src/studio/architect/Architect3D.tsx`; `src/studio/orbitKeyboard.ts`; `src/studio/orbitKeyboard.test.ts`. Re-proof: `proof/growth/2026-10-30-design-button-reprove-R-01/README.md`.

## Limits

As in the row. Headless Chromium on a development server. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
