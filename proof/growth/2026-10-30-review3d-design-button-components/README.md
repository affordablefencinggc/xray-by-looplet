# R-07/R-08/R-11: a "Show my design" button, and the source-linked components record a view (w-field, 2026-10-30)

The chief kept R-07 and R-08 partial (wave 25) for two reasons:

- the register also named the source-linked components;
- `show_design_in_model` is an assistant tool only, so a person could bring a design into the 3D viewer only by asking the assistant.

This package closes both. It also fixes a page failure found on the way.

Branch `feature/review3d-design-button-components`, from integration `b614b730` (wave 25). Code commit `18612d62`. Every run below is on
`18612d62` with a clean source tree, except the deliberate reds.

## 1. The "Show my design" button

**Where:** Visualise > 3D viewer > Existing building visualisation, in the model source row (beside "Authored design").
- That is the fewest steps for a person: Visualise, then one press.
- It avoids `ArchitectWorkspace.tsx`, which is on w-editor's claim.
- After the press, the design is on screen and selected; no "Authored design" click is needed.

**What it does:** the same as `show_design_in_model` (`src/studio/showDesignInViewer.ts`):
- the same refusals and words: workspace not restored, a pending trace or calibration, a design still being recovered, a pending draft,
  a design of another project, the drawing changing meanwhile;
- the same scene (`buildDesignedScene`);
- the same mount (`setDesignedBuilding`, only while the project and drawing are the ones it started with).

It reads the open Design workspace's live design when Design is open, otherwise the design the Design workspace keeps on this device,
which is what the workspace would load.

**When it shows** (`src/studio/ShowDesignButton.tsx`):
- only while there is a design with something to show and the viewer does not already show that revision;
- after the design is edited it reads "Show my latest design";
- with no design there is no button (checked in `button-capture.mjs`).

**The viewer** (`SourceBuildingViewer.tsx`): the model source row also shows when a design is offered. The button is one line there,
and its press selects the design.

## 2. The source-linked components record a view

A snapshot applies there: it is a full 3D viewer with a camera, a selected component, Isometric and Plan, and Wireframe. So it now
records like the plan trace, through the same machinery:
- `src/studio/traceRecord.ts`: a "components" mode with its own scene id, `source-components`. A trace viewer never takes a
  components record, and the components viewer never takes a trace record.
- `src/studio/componentsRecord.ts`:
  - the record belongs to the open CAD drawing (project, document and SHA-256), and only while the model on screen is that drawing's;
  - its model revision is what the engine read from the bytes (part identities, kinds, boxes, bounds, height basis). The same reading
    gives the same scene SHA-256; a different reading makes a record stale instead of restoring it onto different parts.
- `src/studio/SourceModelViewer.tsx`: with no `recordBinding` prop (the components), it takes that binding and publishes and restores
  views as the trace does.
- `src/studio/modelViewSnapshot.ts`: the Render page's off-reason no longer says the source-linked components cannot be recorded. It now
  says a view cannot be recorded until the model is on screen.
- `modelViewRecords.test.ts`: two regexes follow that sentence.

No change was needed in `Studio.tsx` (T-01, T-09 and D-02 are not expired):
- a CAD drawing opens on Source-linked components by default;
- the pane remounts on Restore;
- the existing "not recordable" mark is lifted by the components' first published view, as it is for the plan trace.

## 3. Found on the way: a flat CAD drawing took the whole page down

A DXF of lines with no placed components (the synthetic `synthetic-shed-outline.dxf`) on Source-linked components showed "Something
went wrong / Invalid model section bounds". The viewer built a section box from flat bounds.

`src/studio/viewerSectionBounds.ts` gives no section box for a model with no parts or a flat axis. The viewer now says "No placed CAD
components to show", as it was meant to.

## Tests (`tests/`)

New suites (not in `scripts/src-test-files.json`; please register at merge):

- `src/studio/showDesignInViewer.test.ts` (5):
  - the scene equals `buildDesignedScene`'s, from the saved design;
  - the live Design state is read first;
  - every refusal, with the tool's own sentences (read from `appTools.ts`), mounting nothing;
  - when the button is offered;
  - the viewer's row and button wiring.
- `src/studio/componentsRecord.test.ts` (4):
  - the binding (other bytes, another project's bytes, another drawing, no model);
  - the record is valid and has its own scene id;
  - restore actions (apply, stale, wait, and ignore across trace and components);
  - the model revision changes when the reading changes;
  - the viewer wiring.
- `src/studio/viewerSectionBounds.test.ts` (3): normal bounds, and none for empty, flat or non-finite models.

Results:
- Red on the integration code: `tests/red-integration.txt`.
- Nine deliberate breaks, each red, with the files put back after each (`tests/break-*.txt`):
  1. button never offered;
  2. no pending-trace refusal;
  3. live design ignored;
  4. row without the button;
  5. binding ignores the bytes;
  6. components viewer takes trace records;
  7. components not recorded;
  8. model revision ignores the parts;
  9. flat model section bounds.
- Green: `tests/green.txt`, 12 of 12.
- The 22 suites that read the changed viewers and records: 307 of 307.

## Browser (`browser/`), headless Chromium, desktop 1280x800 and tablet 834x1112, real input

- `button-capture.mjs` (`button-capture.json`), PASS:
  - with only a drawing there is no button;
  - with the demonstration design in Design the row shows "Show my design" (capture 00);
  - one press shows and selects the Authored design, and the button goes (00b).
- `design-views-button.mjs` (`design-views-green.json`), PASS, 46 checks, 14 captures, 2 exports.
  - It is the wave-25 design-views journey with the design shown by the button instead of the function, both at the start and after
    the reload.
  - It covers the camera, selection, options, 11 Visual settings, scene SHA-256 and note, restore with identical pixels, the PNG model
    area equal, and the record read back after a reload.
- `r11-design-option-button.mjs` (`r11-button-green.json`), PASS at both sizes: w-services' R-11 journey with the design shown by the
  button instead of the function.
  - The first press says "Show my design".
  - After the edits in Design it says "Show my latest design".
  - The comparison lists the added, removed and changed walls as before (captures `runs-r11/`).
- `components-views.mjs` (`components-views-green.json`), PASS, 32 checks, 12 captures, 2 exports. Drawing: the engine's synthetic
  fixture `engine/fixtures/cad/demo-house.dxf` (13 doors and windows).
  - A component is picked on the canvas (desktop A4, tablet A2, door), with wireframe on and the camera orbited and zoomed.
  - Recorded with "  Check   the front   door ": the record shows "Selected part: A4 | Note: Check the front door" and "Scene
    source-components ... saved with this project on this device", with the camera and scene SHA-256 equal to the viewer's.
  - Everything is changed (camera, Plan, selection, wireframe), then Restore puts the camera back to within 0.001, with the component,
    wireframe and Isometric. The pixels are identical (desktop 207348896, tablet 667963634).
  - PNG `demo-house-dxf-recorded-view.png`: its model area equals those pixels, and its footer has the note.
  - After a reload the record is read back and restores the same pixels.
- `flat-dxf.mjs` (`flat-dxf-green.json`), PASS: the flat outline shows "No placed CAD components to show", the app is usable, and there
  is no page error.

Reds:
- With `SourceBuildingViewer.tsx`, `SourceModelViewer.tsx`, `modelViewSnapshot.ts` and `traceRecord.ts` as `b614b730` has them:
  - `design-views-red-integration-*.json`: FAIL at both sizes, "the Show my design button is on Visualise > 3D viewer".
  - `components-views-red-integration-*.json`: FAIL at both sizes, "the-viewer-publishes-the-components-view: {}".
  - `flat-dxf-red.json`: FAIL, "Something went wrong Invalid model section bounds" (capture `runs-flat-red/`).
- With the components viewer made to ignore its own records (`red-break-components-restore-ignored.diff`):
  `components-views-red-restore-*.json`, FAIL at both sizes at "restore-puts-the-camera-back".

Captures read:
- the button before and after, both sizes;
- all components captures and both components PNGs;
- design 01, 03b and 04 at both sizes and both design PNGs;
- R-11 03 at tablet;
- flat green and red.

## Ticked rows expired, re-run here (harnesses copied unchanged, all on `18612d62`)

- `SourceBuildingViewer.tsx` is listed by R-01, R-02 and R-05, and `SourceModelViewer.tsx` by R-01 and R-05:
  - **R-01**: `proof/growth/2026-10-30-design-button-reprove-R-01`. PASS, 8 walks, 138 checks, 48 captures, the same step ids as the
    pin; orbitKeyboard 8/8.
  - **R-02**: `proof/growth/2026-10-30-design-button-reprove-R-02`, run on the branch merged with integration `9253473d` (wave 26),
    because R-02 also lists `architect.css`, which wave 26 changed; navigation suites 58/58. See its README.
  - **R-05**: `proof/growth/2026-10-30-design-button-reprove-R-05`. Both harnesses PASS. The 12 pointer picks, their references and
    regions are identical to the pin at both sizes, and w-services' three roof picks are the same.
- R-07 and R-08 (partial), the reconstruction harnesses:
  - `proof/growth/2026-10-30-design-button-reprove-R-07`: PASS, pixel hashes 359024024 and 985744714 as pinned.
  - `proof/growth/2026-10-30-design-button-reprove-R-08`: PASS, 48 checks.
- No other ticked row lists a file this branch changed.

## Gates on `18612d62` (`gates/`)

- `node scripts/run-src-tests.mjs` (the three new suites added locally): 14 batches, 5531 tests, 5530 pass, 0 fail, 1 skipped.
- `npx tsc --noEmit`: exit 0. `npm run build`: exit 0.
- Planning suites: 34 pass, 0 fail.
- `proof-expiry --register`: exit 1, as expected. R-01, R-02 and R-05 are expired by `SourceBuildingViewer.tsx` and
  `SourceModelViewer.tsx`; they are re-run above. Every other ticked row is current (16 of 18 verified-pricing rows, 50 of 51 others).

## Proposed register wording

See the delivery message (R-07, R-08 and R-11).

## Limits

- The button shows the design kept on this device when Design is not open. Edits in Design are saved as they are made, so that is the
  current design; a save that failed is named in the header (B-02).
- `show_design_in_model` is unchanged; the button repeats its steps in its own module, and the test keeps the sentences the same.
- The components are proved on the engine's synthetic `demo-house.dxf`, through the local development CAD engine (`/api/cad-view`, a
  development host only). There is no production or native claim.
- The components viewer has no Visual settings panel, so its record keeps the camera, component, Plan/Isometric, wireframe and filters.
  That is all the material and display settings it has.
- The modelViewRecords test named "the plan trace and the source-linked components mark themselves as not recordable" still passes: the
  mark is set and then lifted by the first published view. Its name now describes the moment before a model is on screen.
- Headless Chromium on a development server. Synthetic fixtures only. Jev review pending.
