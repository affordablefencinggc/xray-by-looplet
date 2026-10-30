# R-07 and R-08: an authored design records, keeps and restores a view (w-field, 2026-10-30)

R-08: "Snapshot retains camera, selection, model revision and annotation." R-07: "Export matches saved camera and material settings."

Both rows were held for one gap: an authored design (Visualise > 3D viewer > Authored design) could not record a view. Only the
reconstruction (and the plan trace) could. The register's "Remaining for a tick" names the source-linked components as well; they are
not covered here (see Limits).

Branch `feature/review3d-r07-r08-design-views`, from integration `5be54206` (wave 24). Code commit `a077f6c4`.

## Why it could not record

The viewer already published the design's views, as document `designed` with the design revision's digest as its source bytes. But the
Render page only looked for a view of the open drawing, so it said "The model on screen in Model is not this drawing's" and kept Record
camera off (probe at the start of this work; the red run below shows the same).

## What changed

- `src/studio/renderViewTarget.ts` (new). `renderViewTarget` decides which model the Render page records, reads back and restores:
  - the authored design, while it is the model last shown in Model and is bound to this project and drawing (the existing
    `designedBuildingScope`);
  - otherwise the open drawing, as before.
  - `renderDesignSha256` gives the bound design's revision digest.
- `src/studio/RenderStudio.tsx`:
  - record, read-back, restore and the local brief use that target;
  - one line says when it is the authored design ("The model in Model is your authored design, <name>: its view is recorded and
    restored here, and kept on this device (one per project).");
  - the Camera brief card starts with "Authored design".
- `src/studio/modelViewSnapshot.ts`:
  - `DESIGNED_VIEW_DOCUMENT_ID`;
  - the drawings' clean-up (`pruneStoredModelViews`) no longer treats the design's record as a missing drawing's. It drops a design
    record only when the design now shown is a later revision, whose view could not be restored any more (the same rule as a drawing
    whose bytes changed). It forgets the session record only if that record was the one dropped.
- The viewer (`SourceBuildingViewer.tsx`) is **unchanged**: it already published the design's camera, selection, display options,
  Visual settings and scene digest, and already restored a `designed` record. R-01, R-02 and R-05 are therefore not expired.
- `src/studio/modelViewRecords.test.ts`: one regex now reads the Render page's off-reason from the target instead of the drawing. No
  ticked row lists this file.

## Tests (`tests/`)

New suite `src/studio/renderViewTarget.test.ts` (5 tests). It is not in `scripts/src-test-files.json`: I added it locally for the gate
run only. Please add it at merge.

What it covers:
- **The target:** it is the design only while it is the model shown and bound. It is the drawing in each other case:
  - its own model shown;
  - a design of another drawing;
  - an earlier design revision;
  - another project;
  - no design.
- **A design record:**
  - it is recorded and stored with its scene digest, selection, Visual settings and camera, and read back;
  - the drawings' clean-up removes a gone drawing's record but keeps the design's, the drawing's own and the session's;
  - an earlier revision's record goes only when a later revision is shown;
  - another project's record and the drawing's are untouched;
  - a dropped session record is forgotten.
- **The Render page:** it records, reads back, restores and prunes with the target.

Results:
- Red on the integration code: `tests/red-integration.txt` (`DESIGNED_VIEW_DOCUMENT_ID` does not exist).
- Six deliberate breaks, each red, with the files put back after each (`tests/break-*.txt`):
  1. never target the design;
  2. the clean-up removes the design record;
  3. an earlier revision is kept;
  4. the clean-up forgets the session record;
  5. the page records the drawing;
  6. the page prunes without the design.
- Green: `tests/green.txt`, 5 of 5.
- The related suites run together: 244 of 244.

## Browser (`browser/design-views.mjs`)

Headless Chromium, fresh context per size, desktop 1280x800 and tablet 834x1112, real clicks, drags, wheel and keys.

Set-up: the demonstration design (Design > Architectural workspace > Load demonstration) is shown in Model beside a synthetic SVG drawing.
It is shown with the app's own `show_design_in_model` function (the assistant's tool; there is no button for it), then **Authored design**
is clicked.

1. **Set a view.** Wireframe on and roof off (button clicks), a part picked on the canvas, the camera orbited and zoomed. Then a Visual
   settings look: Cobalt, lighting up 4 steps by keyboard, Storm front, weather down 3 steps, animation off.
2. **Record.** The Render page says the model is the authored design and Record camera is on. The note "  Check   the stair   corner "
   is recorded. The record shows:
   - "Selected part: slab-... | Note: Check the stair corner";
   - the camera the viewer had (5.36, 16.31, -0.56);
   - "Scene designed ... saved with this project on this device".
   The record keeps the canvas's scene SHA-256 and all 11 Visual settings, and is stored on this device under the design.
3. **Change everything.** Camera, selection (cleared) and look (Chrome, lighting down, Clear daylight). The record is not the export
   while the view differs, and the Render page still offers it.
4. **Restore** from the Render page:
   - the design reopens with the same scene SHA-256;
   - the camera is back to within 0.001;
   - the selection, wireframe and roof-off are back;
   - all 11 Visual settings are back;
   - the canvas pixel hash equals the one at record time (desktop 805070793, tablet 1797413);
   - the record is the export.
   - PNG: `Designed model (no source drawing)-recorded-view.png`, the canvas width plus a footer. Its model area hash equals the recorded
     one, and the footer names the authored design, its model revision and "Recorded view note: Check the stair corner" (`exports/green/`).
5. **Reload.** The design record is still in storage. The design is shown again and the Render page reads the record back with its
   selection and note. Restore puts the same camera, selection, options and look back, and the same pixels.

Results:

- Green on `a077f6c4`: `browser/design-views-green.json`, PASS, 2 sizes, 44 checks, 14 captures, 2 exports, 0 browser errors, source tree
  clean.
- Red 1, `RenderStudio.tsx` and `modelViewSnapshot.ts` as integration `5be54206` has them (the JSON's `source.changes` names them):
  `browser/design-views-red-integration-*.json`, FAIL at both sizes at "the-render-page-offers-to-record-the-design" ("The model on
  screen in Model is not this drawing's ...").
- Red 2, the clean-up made to remove the design record (`red-break-cleanup-removes-design-record.diff`):
  `browser/design-views-red-cleanup-*.json`, FAIL at both sizes at "the-record-is-still-offered-after-the-changes" (Restore off, no
  record). The capture shows "Not recorded" for the authored design.

Captures read:
- **All 14 green.** Desktop 02 and 05 show the top of the Render page: Camera brief "Recorded / Authored design | perspective |
  position 5.36, 16.31". The tablet ones also show the record card with the selected part, the note and "Scene designed ... saved with
  this project on this device".
- **Both exported PNGs.**
- **Red captures:** integration tablet 01, cleanup desktop 03b.

## w-services' harnesses re-run unchanged (the reconstruction)

- `proof/growth/2026-10-30-design-views-reprove-R-08/`: `r08-current-reproof.mjs` copied byte-identical. PASS, 2 walks, 48 checks, 14
  captures, 0 browser errors, clean tree at `a077f6c4`. The restored pixels equal the recorded ones, and another drawing shows no record.
- `proof/growth/2026-10-30-design-views-reprove-R-07/`: `r07-settings.mjs` copied byte-identical. PASS at both sizes. The pixel hashes at
  record, after restore and in the PNG are 359024024 (desktop) and 985744714 (tablet), the same as w-services' pins.

## Ticked rows expired

None. `SourceBuildingViewer.tsx` did not change, and no ticked row lists `modelViewSnapshot.ts`, `RenderStudio.tsx` or
`modelViewRecords.test.ts`. Confirmed by `proof-expiry --register` in `gates/`.

## Gates on `a077f6c4` (`gates/`)

- `node scripts/run-src-tests.mjs` (the new suite added locally): 14 batches, 5519 tests, 5518 pass, 0 fail, 1 skipped.
- `npx tsc --noEmit`: exit 0. `npm run build`: exit 0.
- Planning suites: 34 pass, 0 fail.
- `proof-expiry --register`: 18 of 18 verified current; 51 of 51 ticked rows outside pricing current.

## Proposed register wording

R-08 (verified): "On the bundled Ruffles reconstruction and on an authored design (Visualise > 3D viewer > Authored design), at desktop
1280x800 and tablet 834x1112, a recorded view keeps the camera, the part selected with a pointer click, the display options, the model
revision (scene SHA-256) and the typed note (whitespace collapsed); it is restored from the Render page, survives a reload and restores
again with identical canvas pixels; another drawing shows no record; the drawings' clean-up keeps an authored design's record and drops
it only when a later design revision is shown. Red when the Render page cannot record the design and when the clean-up removes its
record. Code commit `a077f6c4`. Code: `src/studio/renderViewTarget.ts`; `src/studio/modelViewSnapshot.ts`; `src/studio/RenderStudio.tsx`;
`src/studio/SourceBuildingViewer.tsx`; `src/studio/renderViewTarget.test.ts`; `src/studio/modelViewSnapshot.test.ts`. Proof:
`proof/growth/2026-10-30-review3d-R-07-R-08-design-views/README.md`; reconstruction re-run
`proof/growth/2026-10-30-design-views-reprove-R-08/README.md`."

R-07 (verified): "On the bundled Ruffles reconstruction and on an authored design at desktop 1280x800 and tablet 834x1112, a recorded view
keeps the camera and every Visual setting in force (preset, colours, opacity, lighting, shadows, palette, environment, weather); after
everything is changed, Restore camera in Model puts the settings back before the camera, the canvas pixels equal those at record time,
and the PNG then exported is the record: its model area has the same pixels, and its footer carries the note (and, for a design, the
design's model revision); the export note is withheld while the view differs. Red when the settings are not restored (w-services) and
when the design cannot record. Code commit `a077f6c4`. Code: `src/studio/renderViewTarget.ts`; `src/studio/modelViewSnapshot.ts`;
`src/studio/RenderStudio.tsx`; `src/studio/SourceBuildingViewer.tsx`; `src/studio/buildingAppearance.ts`; `src/studio/recordedViewPng.ts`.
Proof: `proof/growth/2026-10-30-review3d-R-07-R-08-design-views/README.md`; reconstruction re-run
`proof/growth/2026-10-30-design-views-reprove-R-07/README.md`."

## Limits

- **Source-linked components** (Visualise > 3D viewer > Source-linked components, the parts read straight from a CAD drawing) still
  cannot record a view; Record camera says why. The register's "Remaining for a tick" names them too. Whether that blocks the ticks is
  the chief's call; this package closes the authored design only.
- The design is shown in Model with the app's own `show_design_in_model` function (the assistant's tool); there is no button for it.
- One design record is kept per project. After a later design revision is shown, the earlier revision's record is dropped by the clean-up,
  because its view can no longer be restored. Recording a view never deletes anything.
- The AI render is still made from the live camera, not a recorded view. Export of the record is Restore, then PNG.
- Headless Chromium on a development server. No production, native or hardware claim. Jev review pending.
