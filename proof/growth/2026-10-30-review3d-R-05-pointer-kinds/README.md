# R-05 Source-linked 3D inspection: a pointer pick on every kind of part (w-field, 2026-10-30)

Acceptance: "Picked object opens matching source evidence and assumptions."

The chief held w-services' verified proposal (`proof/growth/2026-10-29-review3d-R-05`) for one reason: its real pointer picks landed on roof
planes, and walls, openings and the other kinds were never picked by pointer. This package closes that.

Branch `feature/review3d-r05-pointer-kinds`, from integration `cc3e40ed` (wave 23). **Proof only**: no file in `src/` changed. Every
green run records the source tree clean at `cc3e40ed`. The red runs are the only exception: they used a temporary break in
`SourceBuildingViewer.tsx`, put back from integration afterwards and checked clean. So R-01 and R-02 are not expired.

## What was run

Headless Playwright Chromium (walk-lib), desktop 1280x800 and tablet 834x1112, the bundled public Ruffles reconstruction
(`public/models/ruffles/source.pdf`, SHA-256 `7bc2b138...64a33`; model `public/models/ruffles/source-building.json`), own dev server
127.0.0.1:8137.

1. **w-services' harness, copied unchanged**: `browser/r05-pick-evidence.mjs`, byte-identical to
   `proof/growth/2026-10-29-review3d-R-05/browser/r05-pick-evidence.mjs`.
   - Green: `browser/r05-green.json`, PASS at both sizes, 0 browser errors.
   - The same three roof planes: roof-main-east, roof-front-cross-south and roof-east-south.
2. **Every kind**: `browser/r05-pick-kinds.mjs` (new). The model has 12 kinds of part: column, door, fence, fixture, roof, room,
   skylight, slab, solar, trim, wall and window.
   - **Aiming.** The canvas publishes its camera (`data-camera-position`, `data-camera-target`) and the parts it draws
     (`data-visible-object-ids`). The harness projects triangle centres of each kind's parts, from the model file, with the viewer's 36
     degree perspective. It checks with `document.elementFromPoint` that the point is on the canvas.
   - **Clicking.** Each pick is a real `page.mouse.click`, and the viewer's own raycast decides what is hit. A point hidden behind
     another part picks that part or is retried.
   - **Views.** The opening view, then Rear, Roof off and Front (each by a real click on its button) until every kind was picked:
     - desktop: 221 clicks;
     - tablet: 222 clicks.
   - **Checks on every pick**, against the model file:
     - the inspector names the picked part (its label);
     - the evidence list offers exactly that part's source references ("Page N . state", one each);
     - the sheet shown is the first referenced page (label and image);
     - the highlighted region equals that reference's region as a share of the sheet, to 0.1 %;
     - the reference note is shown;
     - "Source and assumptions" lists all 8 model assumptions word for word and the PDF SHA-256.
   - Green: `browser/r05-kinds-green.json`, PASS at both sizes, 0 browser errors, all 12 kinds picked:

| Kind | Part picked (desktop / tablet) | View | References offered | Sheet and region (left, top, width, height %) |
|---|---|---|---|---|
| wall | south-main-solid-3 "Front dwelling wall" | opening | Page 13 traced, Page 17 dimensioned | Page 13: 18.05, 61.28, 27.37, 0.71 |
| door | garage-lift "Garage panel lift" | opening | Page 13 traced | Page 13: 5.56, 59.26, 12.06, 0.71 |
| window | return-window "return window" | opening | Page 13 traced | Page 13: 44.92, 52.46, 0.50, 6.00 |
| trim | enclosure-window-jamb0 "enclosure-window jamb" | opening | Page 13 traced | Page 13: 80.02, 22.08, 0.50, 5.06 |
| column | post-0 "Stone pier" | opening | Page 13 traced | Page 13: 48.45, 54.99, 0.50, 0.71 |
| fence | fence-0 "Cat enclosure chain wire" | opening | Page 13 traced | Page 13: 80.35, 18.17, 7.47, 0.71 |
| slab | porch-slab "Porch and front path" | opening | Page 13 traced | Page 13: 18.05, 44.18, 39.55, 28.15 |
| roof | roof-main-south "main south roof plane" | opening | Page 15 inferred, Page 18 dimensioned | Page 15: 17.38, 65.91, 48.45, 23.87 |
| skylight | skylight-south / skylight-north "New Velux skylight" | opening | Page 16 traced | Page 16: 15.70, 56.41, 1.51, 3.80 / 16.20, 49.64, 3.27, 2.85 |
| solar | solar-1-0 / solar-0-0 "Source solar module" | opening | Page 16 / Page 15 traced | Page 16: 26.87, 56.06, 2.27, 4.51 / Page 15: 10.66, 73.52, 2.27, 4.51 |
| room | room-bed "Bed 2" | Rear | Page 13 traced | Page 13: 18.56, 49.05, 9.91, 12.23 |
| fixture | fixture-linen "Linen cabinet" | Front (roof off) | Page 13 traced | Page 13: 23.59, 40.02, 2.77, 2.49 |

Expected red: `red-break-another-parts-reference.diff`, a temporary change in `src/studio/SourceBuildingViewer.tsx`. The panel shows
another part's reference: the first part in the model whose reference differs from the picked one's. It was put back from integration
after the runs.

- `browser/r05-kinds-red.json`: RED-AS-EXPECTED at both sizes, failing at the first pick: "post-0: region left 2.43 vs 48.45". The Stone
  pier shows the house footprint's region.
- `browser/r05-red.json` (w-services' harness, same break): RED-AS-EXPECTED at both sizes ("the sheet shown is the referenced page":
  Page 13 for a roof plane).

## Captures read

All 38:

- **Green, every kind:** `runs-kinds/<size>/01..12-<kind>-<part>.png` and `13-assumptions-open.png`, 13 at each size.
  - The inspector is scrolled so the highlighted region is in view.
  - Tablet shows the full sheet with the region, for example the south wall's line, the garage door's line, the roof plane's box, the
    porch slab's box and the linen cabinet's box.
  - Desktop shows the part's name and the part list above the sheet thumbnail with its region.
- **Green, w-services' copy:** `runs/<size>/`, 4 at each size (three roof picks and the open assumptions).
- **Red:** `runs-kinds-red/*/01-column-post-0.png` (the Stone pier with the house outline highlighted) and
  `runs-red/*/01-pick-roof-main-east.png` (a roof plane with the Page 13 outline).

## Gates on `cc3e40ed` (`gates/`, no source change)

- `node scripts/run-src-tests.mjs`: 14 batches, 5514 tests, 5513 pass, 0 fail, 1 skipped, exit 0.
- `npx tsc --noEmit`: exit 0. `npm run build`: exit 0.
- Planning suites: 34 pass, 0 fail.
- `proof-expiry --register`: 18 of 18 verified current; 50 of 50 ticked rows outside pricing current.

## Proposed register wording (R-05, verified)

- [x] **R-05 Source-linked 3D inspection** - Picked object opens matching source evidence and assumptions. State: verified (2026-10-30,
w-field; Jev review pending).
- **Every kind by pointer.** On the bundled public Ruffles reconstruction at desktop 1280x800 and tablet 834x1112, real pointer clicks
  on the 3D canvas pick a part of every kind the model has: wall, door, window, trim, column, fence, slab, roof, skylight, solar, room
  and fixture. The aiming points are projected from the canvas's published camera; the viewer's own raycast decides the hit.
- **What each pick shows.** The evidence panel:
  - names the picked part;
  - offers exactly its source references;
  - shows the first referenced sheet with that reference's region highlighted (equal to the model file's region to 0.1 %) and its note;
  - lists the model's 8 assumptions word for word with the PDF SHA-256.
- **Red and re-run.** A red with the panel showing another part's reference fails at both sizes. w-services' roof-plane journey re-runs
  unchanged and passes.
- **Earlier work still holds.** The automatic plan trace's Show on the plan (2026-10-25) and the designed scene's no-source statement
  stand as before.

Code commit `cc3e40ed`. Code: `src/studio/SourceBuildingViewer.tsx`; `src/studio/sourceBuilding.ts`;
`public/models/ruffles/source-building.json`. Proof: `proof/growth/2026-10-30-review3d-R-05-pointer-kinds/README.md`.

Limits:

- The highlight is a box on the bundled page image, not a mark or zoom on the original PDF.
- Ruffles is a bundled public sample, not a customer plan.
- Headless Chromium on a development server; no production or native claim; no qualified review.

## Limits

- The aiming uses the camera the canvas publishes and the model file's geometry. The pick itself is a real mouse click and the viewer's
  raycast, so the harness cannot select a part the viewer would not.
- Only the first reference of each part is checked for its region; the full list of references is checked for every pick.
- Picks were found in the opening view, Rear and Front (roof off); plan and wall-cutaway views were not needed and were not exercised
  here.
- Headless Chromium on a development server. No production, native or hardware claim. Jev review pending.
