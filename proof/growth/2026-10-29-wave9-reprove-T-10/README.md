# T-10 re-proof on wave 9 (2026-10-29, w-plan)

Row: **T-10 Measurement source links**

Why: the wave 9 tree changes files this row lists since its last pin `a650615f`: src/studio/TakeoffItemsPanel.tsx, src/studio/TakeoffItemsView.tsx, src/studio/store.ts.

Result: **PASS** at desktop 1280x800 and tablet 834x1112, in metric (the default), 0 browser errors.

## What was run

- Code commit `d0a5cdab` (the chief's merge/wave-1029k tip: 070ec68b plus d0a5cdab, which only drops a suite that does not exist yet from `scripts/src-test-files.json`). Clone `C:\repos\xray-engine-w-plan`, branch `feature/reprove-wave9`, a merge of integration c3f7cbc1 and d0a5cdab whose tree is identical to d0a5cdab outside the wave 9 proof packages. Nothing installed (`@pdf-lib/fontkit` is already in `package.json`). No product code changed; the evidence records `srcChanges` empty. Own vite dev server on 127.0.0.1:8139, warmed with two page loads before the first harness; installed Chrome, headless, fresh profile per run; real pointer and keyboard input.
- Harness: `browser/live-navigation-check.mjs`, copied unchanged from proof/growth/2026-10-29-ux-units-estimate-reprove-T-10/browser.
- Command: `OUT=proof/growth/2026-10-29-wave9-reprove-T-10/runs/<size> VW=<width> VH=<height> BASE=http://127.0.0.1:8139/ node proof/growth/2026-10-29-wave9-reprove-T-10/browser/live-navigation-check.mjs, once per size (1280 x 800, then 834 x 1112)`; exit 0; log `runs/<size>/run.log`; evidence `runs/<size>/browser-results.json`.
- Undo: this harness uses no undo, so T-14 (each takeoff assignment is now its own undo step) does not touch it.

## Results and hand checks

Both sizes: a generated three-page synthetic PDF with six source-linked measurements (a run on page 1; a gate, an area and its perimeter on page 2; a sketch and a marker on page 3). Each Open region link opens its own page (expected page = shown page for all six), selects the measurement and reports that it is showing the source region on that page with the current revision verified; the perimeter reuses the area's region (same zoom 4.489 and pan); 0 browser errors.

Against the previous evidence the only differences are random ids and, on the tablet, the drawing's top edge on screen after the harness scrolls to it (1 to 13 px higher; the harness does not test it); zoom, pan, page and selection are identical. Previous evidence: `proof/growth/2026-10-29-ux-units-estimate-reprove-T-10`.

## Captures

16 captures in `runs/`; opened: desktop source-links-before-navigation and tablet focused-area-page-2 (page 2 at 449%, the slab area highlighted).

## Proposed register text (append to the row)

Code commit `d0a5cdab`. Code: `src/studio/takeoffSourceLink.ts`; `src/studio/takeoffSourceLink.test.ts`; `src/studio/TakeoffItemsPanel.tsx`; `src/studio/TakeoffItemsView.tsx`; `src/studio/IsoCanvas.tsx`; `src/studio/store.ts`. Re-proof: `proof/growth/2026-10-29-wave9-reprove-T-10/README.md`.

## Limits

As in the row. Headless Chrome on a development server. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
