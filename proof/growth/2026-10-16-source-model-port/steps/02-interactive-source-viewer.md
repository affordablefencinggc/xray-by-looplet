# Step 02 — Interactive source-linked viewer

## Requirement

Show the currently selected CAD document's model in Visualise, make it
interactive, retain the older building-view option, and bind the displayed
model to the source document that produced it.

## Source change

- Commit: `cf05ff91` — `feat(studio): connect CAD source model to desktop viewer`.
- Added `src/studio/sourceModel.ts` and its schema tests, plus
  `src/studio/SourceModelViewer.tsx`.
- `src/studio/Studio.tsx` now uses the active CAD document, validates the source
  hash and offers separate “Source-linked components” and “Existing building
  visualisation” tabs.
- Controls include orbit, plan/isometric view, wireframe, fit, PNG export,
  search, and source-linked part selection.

## Visible evidence

- [Source-linked model — 13 CAD parts](../screenshots/source-model-interactive.png)
  (captured 2026-10-16 13:47 UTC). It shows the demo DXF's five doors and eight
  windows in the interactive Three.js canvas.
- [Existing building viewer retained](../screenshots/building-view-retained.png)
  (captured 2026-10-16 13:47 UTC). The tab remains available; this DXF has no
  geometry in that separate viewer and is reported as such.
- [Desktop initial state](../screenshots/initial-desktop.png) and
  [tablet initial state](../screenshots/initial-tablet.png) document the empty
  workspace layout; they are not phone acceptance evidence.

## Executed checks

- `npm run typecheck` — passed.
- `npm run test:src` — passed, six batches, 2,298 tests total; the source-model
  schema tests are in the registered test manifest.
- Interactive browser review confirmed the model canvas is visibly rendered;
  plan/wireframe/fit and source search/selection controls were exercised. The
  current preview tab at `http://localhost:8080/` reported no console errors.

## Limits

The supplied fixture contributes block insertions, not building walls. The view
faithfully shows those 13 source placements and labels unmeasured heights as
assumptions; it does not infer walls or roof faces. The older viewer remains
available but does not supply live geometry for this DXF format.
