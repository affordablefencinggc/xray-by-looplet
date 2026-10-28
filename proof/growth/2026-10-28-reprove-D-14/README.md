# D-14 re-proof, 2026-10-28 (w-reprove)

Row: **D-14 Bookmarks and saved views** - A named saved view restores the
correct original page and viewport.

Why: listed as expired (`src/studio/sheetLifecycle.ts` changed after
bde087ba). The chief asked for a re-run and a new Code commit line.

Result: **PASS** (after a harness fix).

## What was run

- Code commit `6bdf2f330`; run at branch commit a570ed16 (no change under
  src relative to 6bdf2f33). Own vite dev server on 127.0.0.1:8137.
- Harness: `browser/d14-saved-views.mjs`, a copy of
  `proof/growth/2026-10-21-d14-saved-views/browser/d14-saved-views.mjs`
  (fixture read from that package).
- HARNESS FIX (marked in the file): the first run failed at both sizes:
  "Drainage pit is centred on its marked detail {0.638, 0.359}, got
  {0.185, 0.287}". Measured: the plan zoom now carries over a page change,
  so page 3 opened at page 2's 1.77 zoom with its detail off screen (the
  wheel point was at x = 1023 px, outside the 596 px viewport), and the drag
  never moved the detail. The copy clicks Reset View before zooming on each
  new page. Assertions unchanged. (Whether the zoom should carry across pages
  is a product question; the row's claim is about restoring saved views.)
- Command: `node proof/growth/2026-10-28-reprove-D-14/browser/d14-saved-views.mjs http://127.0.0.1:8137/`
  exit 0 at 2026-10-28 14:56; evidence `browser/d14-saved-views.json`
  ("result": "PASS").

## Results (both sizes)

- Synthetic 3-page PDF (sha256 775fc67c...96045) in Takeoff > Measure.
- "Stair detail" saved on original page 2 at zoom 1.77 (177%) centred on
  detail B: stored centre (0.1847, 0.2872) vs the detail (0.1847, 0.2874).
- "Drainage pit" saved on original page 3 at zoom 2.36 (236%): stored
  (0.6381, 0.3585) vs the detail (0.6381, 0.3587).
- From page 1 after Reset View, each view reopens its own page and zoom;
  worst centre error 0.00025 of the page (tablet Stair x). The view holds
  through a resize to the other size and back, a reload (both views kept),
  and the removal of Stair detail (Drainage pit still opens after reload).
  Zero browser errors.

## Captures (28; 8 opened and inspected)

`runs/<size>/01..07-*.png` with `-drawing` crops. Opened: desktop
02-drawing (Detail B stair at 177%), 03-drawing and 06-drawing (Detail C
drainage pit centred at 236%), 04 (Saved views (2) listing both with their
pages and zooms), 07 (one view left); tablet 04-drawing, 05-drawing,
07-drawing. Seen: in the tablet drawing crops the Live assistant bar covers
the bottom of the plan, including the viewer's page control.

## Proposed register text (append to the D-14 row)

Code commit `6bdf2f33`. Code: `src/studio/sheetLifecycle.ts`; `src/studio/sheetBookmarks.ts`; `src/studio/SourceSheetBookmarks.tsx`; `src/studio/sheetBookmarkNavigation.test.ts`. Re-proof: `proof/growth/2026-10-28-reprove-D-14/README.md`.

## Limits

Views are local source metadata, as in the row. Headless Chrome. No
production, native or customer-data claim. Jev review pending; not an
approval.
