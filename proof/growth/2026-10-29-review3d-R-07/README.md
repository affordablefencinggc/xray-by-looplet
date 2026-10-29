# R-07 Materials, lighting and render views: Visual settings kept in a recorded view (w-services, 2026-10-29)

Acceptance: "Export matches saved camera and material settings."

Base: integration e36bd114, branch `feature/review3d-rows`.

## The gap closed

The register's remaining boundary: lighting and weather display settings were not part of a recorded view; only the camera and the Visual
settings preset were shown. A recorded view now keeps every Visual setting in force (preset, background, wire colour, opacity, lighting,
shadows, model palette and colour, environment, weather animation and intensity), Restore camera in Model puts them back before the camera,
and the export note is offered only while the live settings still match the record.

## Code (commit 6d2345244)

- `src/studio/modelViewSnapshot.ts`: the view carries an optional `appearance`, validated with the existing `parseBuildingAppearance`; a
  stored record's settings are read through the same check (damaged settings make the record unreadable, an older record without them still
  reads); `recordedViewForExport` returns nothing while the live settings differ from a record that kept them.
- `src/studio/SourceBuildingViewer.tsx`: the viewer publishes its current settings with each view and, on restore, applies the recorded
  settings before the options and camera.
- Tests (registered `src/studio/modelViewSnapshot.test.ts`), four new: settings kept and read back; export note only while they match; older
  and damaged records; the restore request carries the settings and they are applied before the camera.
  - `tests/red-before-code.log`: 4 failing before the code.
  - `tests/red-break-no-restore.log`: the restore of settings disabled (`if (false && pending.appearance)`): 1 failing.

## Runs

`browser/r07-settings.mjs`, headless Playwright Chromium (walk-lib), bundled Ruffles reconstruction, desktop 1280x800 and tablet 834x1112,
real pointer drags and keyboard on the Visual settings sliders.

1. A look is set: preset Cobalt, lighting raised by keyboard to 1.4, Background effect "Storm front", weather intensity lowered to 0.3,
   storm animation off. Record camera with the note "R-07 storm look" on the Render page.
2. Everything is changed: camera dragged, preset Chrome, lighting 0.4, Clear daylight with animation.
3. Restore camera in Model.

- Green: `browser/r07-settings-green.json`, `browser/green.log`. Final re-run at aecf38d9b, clean tree: PASS at both sizes. While changed, the
  record is not the export. After restore the canvas reports exactly the recorded 11 settings (background #14255F, wire #DBE4FF, opacity
  0.82, lighting 1.4, shadows on, palette source, colour #C7C5BC, environment storm, animation off, intensity 0.3), the panel shows them, the
  canvas pixel hash equals the one at record time (desktop 359024024, tablet 985744714), the record is the export, and the downloaded PNG's
  model area has that same hash (`exports/`).
- Expected red with the settings restore broken: `browser/r07-settings-red.json`, RED-AS-EXPECTED at both sizes ("the canvas shows the
  recorded Visual settings again"); `runs-red/*/04-restored.png` shows the light Chrome background still in force.
- Captures read: all eight in `runs/`, the red 04 captures and the exported PNGs (blue storm background, the model, the footer with the note
  "R-07 storm look").

## Expiry

`src/studio/SourceBuildingViewer.tsx` is in the source list of the verified pricing-package rows R-01 and R-02: the chief re-pins them.

## Limits

- Only the bundled reconstruction (and the plan trace) can record a view; an authored design and the source-linked components cannot.
- The AI render still uses the live camera of the moment it is made, not a recorded view; there is no "export the recorded view" button, so
  matching the record takes Restore camera in Model and then PNG.
- Weather animation is recorded as on or off; frames of an animated environment are not compared.
- Seen in the R-14 exports, not changed here: the PNG footer of an authored design says "Curated approximate reconstruction / changes: source
  drawings converted to 3D", which is not accurate for a designed model.

## Re-run at the wave 12 merge (1d8b7ab31)

Run at code commit `1d8b7ab31`: wave 12 (`05937e5d9`) merged into `feature/review3d-rows` (`ac9ad8855`) plus the designed-model PNG footer fix; clean source tree, fresh dev
server 127.0.0.1:8131 started after the last branch change and warmed with two page loads. PASS at both sizes (`browser/r07-settings-green.json`, `browser/green.log`): the 11 recorded settings restored, canvas pixel hash
equal at record time and after restore (desktop 359024024, tablet 985744714) and equal in the exported PNG's model area. Captures and
exports read again.

## Citation for a tick

Code commit `1d8b7ab31`. Code: `src/studio/modelViewSnapshot.ts`; `src/studio/SourceBuildingViewer.tsx`; `src/studio/buildingAppearance.ts`; `src/studio/RenderStudio.tsx`;
`src/studio/recordedViewPng.ts`; `src/studio/modelViewSnapshot.test.ts`. Proof: `proof/growth/2026-10-29-review3d-R-07/README.md`.

## Proposed register wording (R-07)

partial, proposed for the chief's decision on verified for the reconstruction. "On the bundled Ruffles reconstruction at desktop 1280x800 and
tablet 834x1112, a recorded view keeps the camera and every Visual setting in force (preset, colours, opacity, lighting, shadows, palette,
environment, weather); after everything is changed, Restore camera in Model puts the settings back before the camera, the canvas pixels equal
those at record time, and the PNG then exported is the record, with the same model pixels and its note; the export note is withheld while the
settings differ. Red when the settings are not restored. Code: src/studio/modelViewSnapshot.ts, src/studio/SourceBuildingViewer.tsx (commit
6d2345244). Proof: proof/growth/2026-10-29-review3d-R-07/README.md. Limits: the AI render is not made from a recorded view; designs and
source-linked components cannot record."
