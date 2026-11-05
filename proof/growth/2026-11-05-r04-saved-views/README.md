# R-04 Visibility by discipline and phase: a saved view of an authored design reproduces layer and phase object sets (wk-r04, 2026-11-05)

Requirement: **R-04 Visibility by discipline and phase** - "Saved views reproduce selected object sets."

Earlier proof this builds on: `proof/growth/2026-10-29-review3d-R-04/README.md` (plan trace and prepared reconstruction: hide a kind, record, restore after reload; authored design: phase filters
kept per revision). Its own remaining boundary: "sets are filter-defined, not hand-picked; the authored viewer has no saved-view record; layers are not disciplines." Its readings were the
viewer's own list of drawn object ids.

## Short answer

- **One source change was needed and was made** (H0 `85b005cbbaa785794d9cb619122d85564de4beed`, 4 files: 84 lines of code and a 147 line test): the Model viewer listed an authored design's parts by kind only
  ("No discipline or layer labels are assigned to this model. No alteration-phase tags are assigned to this model."), so the view a person records on the Render page could not carry a
  layer or before/proposed set; those filters existed only in the Design workspace's own 3D view, which has no recorded view. A design shown in Model now carries the layers of each wall and
  the lifecycle phase of each wall, door, window, slab and roof, so Record camera / Restore camera in Model keep and reproduce them.
- **Green: 86 of 86 checks at desktop 1280x800 and 86 of 86 at tablet 834x1112** (`evidence-green.json`, `source.commit` above, `source.changes` empty). The object set on screen is read from the
  rendered pixels against an independent geometry written as plain numbers (no app code), and compared with the set the typed design implies. The viewer's own list, the on-screen controls
  and the stored record are read too and must agree. **Self-walk 18 of 18 per size. Seven expected-red runs**, one deliberate source break each at a different layer, each failing exactly its
  predicted checks at both sizes, restored byte for byte (two of the seven plans were amended after their first run showed a cascade I had not named; both were run again; see What I ran).
- **Whole sentence?** For the sets the app can express (object kind, material layer, alteration phase), yes: a view saved with a set restores exactly that set, after other visibility
  changes, after a reload and after leaving the page, in both viewers that offer the filters, at both sizes, read from pixels. **The row should still read partial**, narrowed: the app has no
  per-object discipline (the "Discipline or layer" group lists the wall's material layer names), a project backup does not carry the authored design's recorded view or the Design workspace
  filters, and an edit to the design drops them (see Defects and observations; none fixed, all outside the small change). Proposed wording at the end.

## Step 1: what "Saved views reproduce selected object sets" needs, what existed, and where the boundary sits

| # | What has to be shown | Before this package | Now |
|---|---|---|---|
| a | A view saved with a chosen set (by discipline or layer, phase and kind) restores EXACTLY that set: the same objects shown, the same hidden | Drawings' models (plan trace, prepared reconstruction): kind filters, restored, read by the app's own id list (10-29). Authored design in Model: kinds only. Design workspace 3D view: kind, layer and phase, kept automatically per design revision, not a recorded view | The authored design in Model lists kind, layer and phase; Record camera keeps the filters that are off; Restore camera in Model puts the same set back: checks `M3`, `M5`, `M7` (pixels, app list, controls), and `M1`/`M6` (the stored record) |
| b | ... after other changes to visibility | 10-29 (drawings) | `M2` changes the set (not recorded), `M3` restores the recorded one; `M6` records a second set, hides nothing, restores it (`M7`) |
| c | ... after a reload | 10-29 | `M5` (Model, recorded view read back from the device and restored), `D3` (Design workspace) |
| d | ... after navigating away | not walked for a recorded view | `M4` (Visualise to Takeoff and back), `D4` (Design to Visualise and back) |
| e | ... in a backup and restore (the app has one for views) | drawings' views travel in a backup (T7) | **No**: the backup holds 0 recorded views for an authored design and no Design workspace filter record (`B1` observation, read from the downloaded file) |
| f | An edit that adds or removes objects: a removed object is reported rather than silently dropped; a new object is handled in a stated way | nothing said anywhere | The Model viewer now says, before any edit, that a recorded view keeps its filters for this version of the design and that after a change the design is shown again and a new view recorded. After the edit the old view is gone (a view is never applied to a changed design: `E2:no-stale-view-offered`), the added wall is drawn and the deleted one is not (`E1`). The Render page does not say the view was removed (observation). The Design workspace's filters reset on every edit without a word (observation) |
| g | The object set is read independently of the app's own saved record | the app's own list of drawn ids | rendered pixels vs plain-number geometry; the stored record read from storage; the app's list and the controls read as cross-checks |
| h | The set is chosen by discipline and phase | phase only in the Design workspace; layers raw labels | layer (the wall's material layer) and phase in both viewers; **discipline is not an object attribute** |

**Which of the row's three remaining boundary items are inside the sentence.**
1. *Sets are filter-defined, not hand-picked*: outside. The row's own title says the selection is "by discipline and phase", so a set chosen by those attributes is the thing the sentence
   speaks of. (A recorded view also keeps the one part selected with a click: R-08.) Nothing in the app hides individually picked objects.
2. *The authored viewer has no saved-view record*: inside, and now closed for the Model viewer. An authored design shown in Model records and restores its view since R-07/R-08; what it
   could not record was a layer or phase set, and now it can. The Design workspace's 3D view still has no recorded view (its filters are kept per design revision, automatically).
3. *Layers are not disciplines*: in the title, not in the literal sentence, but it is the first thing a reviewer of the row will ask. Not closed: the authored design has no discipline field.
   The nearest things are the wall's material layers (what the "Discipline or layer" group lists) and the drawing layers of C-06 (which the plan hides but the 3D views ignore). A real
   discipline needs a tag on each object and an owner decision on the list of disciplines; that is more than a small change and was not built.

## What I changed (H0, `85b005cbb`) and how the test was red then green

| File | Change |
|---|---|
| `src/studio/designedFacets.ts` (new) | `designedPartFacets(project, owners)` reads the layers of a wall and the lifecycle phase of a wall, door, window, slab or roof (the same `alterationStageFacets` rule the Design workspace uses); `registerDesignedFacets` / `designedFacetsFor` keep them by scene digest (the design revision's digest, also the recorded view's source identity), at most 24 scenes |
| `src/studio/architect/designedScene.ts` | `buildDesignedScene` notes the design object each part belongs to and registers the facets once the scene is parsed (8 lines; the assistant's `show_design_in_model`, the Show my design button and the viewer's own mount all go through it) |
| `src/studio/SourceBuildingViewer.tsx` | the facet list adds the registered facets next to the part kind (one line) and, when the design offers layer or phase filters, one sentence saying what a recorded view keeps (`data-testid="designed-filters-note"`) |
| `src/studio/designedFacets.test.ts` (new, 8 tests) | facets of each part by owner (a two-layer new wall, a demolished wall, an untagged wall, door and frame, window, slab, roof); the object sets the Model viewer's filters imply (`visibleObjectIds` over kind plus registered facets); the facet list; digest scoping and the registry bound; a recorded view holding a layer and a phase is stored and read back with exactly those filters (`recordModelView`, `parseStoredModelViewRecord`, `readStoredModelView`); source checks that the viewer and the scene builder use the registry |

How I saw it red: the test was written first against a stub module whose three functions returned nothing. It failed on 5 assertions (the existing brick wall's facets read `[]` where
`["layer:Brickwork","phase:before","phase:proposed"]` was expected; the set with Proposed off kept the new slab; the facet list had no layers; the digest and bound tests; `designedPartFacets`
returned an empty map) and on the source-text check for the viewer. The real module then made all 8 pass. Then a deliberate break (the `registerDesignedFacets(...)` call in `buildDesignedScene`
commented out) turned 5 of the 8 red again (`tests/unit-red-break.log`); restored, 8 of 8 (`tests/unit-green.log`). Neighbouring suites (designedScene, SourceBuildingViewer.scope, modelViewSnapshot,
modelViewRecords, renderViewTarget, Architect3D.scope, renderTool, showDesignInViewer): 88 of 88. `npx tsc --noEmit`: clean (`tests/tsc.log`).
`scripts/src-test-files.json` was not edited: **the chief needs to register `src/studio/designedFacets.test.ts`** before `node scripts/run-src-tests.mjs` will accept the tree.

### Rows that expire

`node scripts/proof-expiry.mjs --register` after the H0 commit: the ticked rows **R-01, R-02, R-05, R-07 and R-08** expire (each lists `src/studio/SourceBuildingViewer.tsx`; the edit is 4 lines
and none of their behaviour is touched, but their proofs are no longer pinned to the code). R-14 (partial) goes stale for the same file. `designedScene.ts` is listed by R-04 (partial) and R-05 (already in the list
above). `designedFacets.ts` and its test are new files no row lists. Nothing under `src/studio/pricing/` was touched.

## What I ran

All in my own clone `C:/repos/xray-engine-w-services`, branch `feature/proof-r04-1105` from `132fbacd4`, dev server `vite dev` on 127.0.0.1:8121, headless Chromium (Playwright, a fresh
profile per size), desktop 1280x800 and tablet 834x1112, real pointer and keyboard events (file chooser for Restore, clicks on the filter buttons, the + key and the divider's arrow keys,
reload, tab clicks, Record camera, Restore camera in Model, Project > Backups > Save and Download).

1. **Baseline**: `browser/r04-visibility-baseline.mjs`, a copy of `proof/growth/2026-10-29-review3d-R-04/browser/r04-visibility.mjs` (`cmp` identical, SHA-256
   `cde2d6df62936b335dc18006e505313e4d63990ea9464bc0bf5bfadaf92e7102`), `--model=plan|reconstruction|design`, both sizes: **PASS** at the base code (plan 12 / 11 / 3 ids,
   reconstruction 272 / 262, design phase set restored; `browser/baseline-*.log`, captures in `runs-baseline/`). Run before the H0 edit. Re-run at the H0 code on a fresh dev server (`browser/baseline-after-h0-*.log`, captures in `runs-baseline-after-h0/`): **PASS**, the same
   numbers at both sizes, so the older proof of the plan trace, the reconstruction and the Design workspace still holds on the changed code.
2. **Journey** `browser/r04-journey.mjs` (green): **86 of 86 at desktop, 86 of 86 at tablet** (`evidence-green.json`; 70 captures in `runs/`, two downloaded backups in `exports/`).
   Stages (check ids are `stage:what`; `pixels` = the set read from the rendered pixels, `app-ids` = the viewer's own list, `controls` = filter buttons and the "hidden: N kinds" line,
   `stored` = the stored record read from storage):
   - **D0** a drawing (synthetic SVG) is opened, the synthetic design is restored through Design > Restore (6 walls, a door, a window, 2 slabs, a mono-pitch roof; layers Brickwork,
     Face brick, Timber cladding; tags existing, new, demolished, repaired and none), the 3D view is given the room the divider allows (desktop) and zoomed with the + key. The independent
     camera is checked against the picture (`camera-model`: every object has at least 40 pixels that differ between everything-shown and everything-hidden; fewest 248 at desktop, 134 at tablet),
     everything hidden is the ground (`hidden-is-ground`: 0 of 12,757 pixels at desktop differ from the ground colour by more than 36), everything shown again is the first picture
     (`shown-again`, mean difference 0.00). `facets-listed`: kinds, layers and phases as the typed design implies.
   - **D1 to D6** Design workspace: set 1 (Proposed off), set 2 (Slabs and layer Brickwork off), after a reload, after leaving the Design tab for Visualise, set 1 again by clicking, set 3 (Before
     and Unassigned off): `pixels`, `app-ids`, `controls`, `stored` at each.
   - **M0** Model viewer, Visualise > 3D viewer > Show my design: `facets-listed` (door, roof, slab, wall, window; the three layers; before, proposed, unassigned), the two "No ... assigned"
     sentences are gone (`no-missing-label-sentences`), the new note is there (`filters-note`), then the same reference pictures as D0.
   - **M1** set 1 (Proposed off) on screen, then Renders > Record camera: the Camera brief card says Recorded for the authored design (`recorded-says`) and the stored view holds exactly
     `phase:proposed` for the design's digest (`stored`). **M2** the set is changed to Roof and layer Brickwork off, not recorded. **M3** Renders > Restore camera in Model: set 1 is back
     (pixels, list, controls). **M4** Visualise > Takeoff > Visualise: set 1 still shown. **M5** page reload, Show my design starts with everything shown (`default-after-reload`), the Render page
     says Recorded and the stored view is byte for byte the one recorded (`record-still-there`), Restore brings set 1 back. **M6** a second set (layer Face brick and Before off) recorded: one
     record, different bytes (`replaces`: the app keeps one recorded view per design). **M7** everything shown, Restore: set 3 is back.
   - **B1** Project > Backups > Save, Download, read the file: it holds the design (`backup-carries-the-design`); observation of what it does not hold.
   - **E1, E2** the design is edited through Restore of an edited design (wall D deleted, wall G added): `revision-moved`, fresh references, `deleted-object-gone` (the 1,907 pixels where wall D
     stood show the ground), `added-object-shown` (wall G drawn where the edited design puts it), the Model offers "Show my latest design", `no-stale-view-offered` (the Camera brief card says
     Not recorded, Restore is off, the earlier view is no longer stored).
   `M2ref` and `M4ref` are the same reference checks taken at the camera the Model viewer starts from when it is opened again (it fits to the objects that are shown when it opens, so the camera
   is not the first one): the picture of the state under test is taken first, its references afterwards at the same camera.
3. **Self-walk** `browser/self-walk.mjs` (`evidence-self-walk.json`): **18 of 18 per size** (see Self-walk).
4. **Expected red**, one deliberate source break per run (`browser/breaks.mjs`), both sizes, run on the final harness; the harness refuses to start if `git status -- src` is dirty, applies the
   break, runs, restores from the bytes it read, and checks SHA-256 equality and `git diff -- src` empty. The plan of which checks must go red was written in `RED_PLAN` before the red runs.

| Break (file) | The one change | Must go red (each at both sizes) | Result (desktop and tablet each) |
|---|---|---|---|
| `facet-registry-off` (`designedFacets.ts`) | `designedFacetsFor` returns nothing: the Model viewer is offered no layer or phase filters (what it did before H0) | `M0` facets-listed, no-missing-label-sentences, filters-note; pixels, app-ids, controls at `M2` `M3` `M4` `M5` `M7`; those three and `stored` at `M1` `M6` (26 checks) | exact: 26 of 26, 0 unpredicted |
| `record-save-truncates` (`modelViewSnapshot.ts`) | the stored view drops the last filter of its set | `M1:stored`, `M6:stored`, pixels, app-ids, controls at `M5` (5 checks) | exact: 5 of 5, 0 unpredicted |
| `restore-wrong-set` (`SourceBuildingViewer.tsx`) | Restore camera in Model puts the camera back and applies no filters | pixels, app-ids, controls at `M3` `M4` `M5` `M7` (12 checks; `M4` follows `M3`: the viewer keeps what the broken restore left on screen) | exact: 12 of 12, 0 unpredicted |
| `phase-filter-ignored` (`modelVisibility.ts`) | an alteration-phase filter hides nothing, in both viewers | pixels and app-ids at `D1` `D5` `D6` `M1` `M3` `M4` `M5` `M6` `M7` (18 checks); either: `M2:pixels` (see below) | exact: 18 of 18 plus the either, 0 unpredicted |
| `record-lost-on-reload` (`modelViewSnapshot.ts`) | a recorded view stored on the device is never read back | `M5` record-still-there, restore-available, pixels, app-ids, controls; `M6:pixels`, `M7:pixels` (7 checks; the last two follow the first-Fit camera the failed restore leaves) | exact: 7 of 7, 0 unpredicted |
| `design-store-read-empty` (`modelVisibility.ts`) | the Design workspace starts every load with no filters, whatever is stored | pixels, app-ids, controls, stored at `D3` `D4` (8 checks) | exact: 8 of 8, 0 unpredicted |
| `design-store-write-drops` (`modelVisibility.ts`) | the Design workspace's stored filters drop the last filter of the set | `D1:stored`, `D2:stored`, pixels, app-ids, controls, stored at `D3` `D4`, `D5:stored`, `D6:stored` (12 checks) | exact: 12 of 12, 0 unpredicted |

   Every break was restored from the bytes read first: SHA-256 equal and `git diff -- src` empty after each run (`restore` in each `evidence-expect-red-*.json`). In every run every check not listed
   stayed green. Evidence: `evidence-expect-red-<break>.json`, logs `browser/red-<break>.log`, captures `runs-expect-red-<break>/`.

   **Two plans were amended after their first run, and both breaks were run again.** The first run of `phase-filter-ignored` failed exactly its 18 predicted checks plus `M2:pixels` at both sizes (the
   set read was exactly the expected one except that wall A, hidden by its layer, came out "unreadable": with phases ignored the Model viewer's first Fit takes in every object, so M2 is read from another
   camera than in the green run; I could not show why wall A fell between 15 and 85 percent there, probably shadows, not measured); that entry was added as `either`. The first run of
   `record-lost-on-reload` failed its 6 predicted checks plus `M7:pixels` (the view recorded at `M6` kept the first-Fit camera the failed restore left, so Restore at `M7` returns to it; I had named
   only `M6:pixels`); that is deterministic and was added to the plan. The first-run records are kept: `evidence-expect-red-*-first-run.json`, `browser/red-*-first-run.log`. The other five breaks
   were exact on their first run.

## What I read myself

I opened these captures with the image reader and looked at them.

- `runs/D1-proposed-off-desktop-1280x800-controls.png`: Design workspace, Object kind (Openings, Roofs, Slabs, Walls), Discipline or layer (Brickwork, Face brick, Timber cladding),
  Alteration phase (Before, Proposed shown off, Unassigned) and "hidden: 1 kind"; above them the 3D view with the existing blue wall A and door, the red demolished wall D, the amber repaired wall E,
  the grey untagged wall F and the blue existing slab; none of the green "new" objects.
- `runs/D1-proposed-off-desktop-1280x800-view.png`: the whole 3D view of the same stage: blue wall A with its door, red wall D, amber wall E, grey wall F and the blue slab; the lifecycle legend
  over its lower part reads Unassigned 1, Existing 3, Demolished 1, New 5, Repaired 1 (it counts the design, not what is drawn).
- `runs/E1-design-after-edit-desktop-1280x800-view.png`: after the edit the legend reads Demolished 0, New 6; the red wall D is gone and a large green wall G stands at the right; the filters are
  all on again.
- `runs/D3-after-reload-tablet-834x1112-controls.png`: after a reload at tablet size, Slabs and Brickwork off, "hidden: 2 kinds", "Filters are saved on this device for project revision 2."
  (at tablet size the 3D view sits under the plan; this capture shows the controls and the strip of the view above them; the `-view` capture of the same stage shows the view).
- `runs/M3-restored-set-1-desktop-1280x800-controls.png` and `...-view.png`: the Model viewer after Restore camera in Model: Object kind (Door, Roof, Slab, Wall, Window), Discipline or layer
  (Brickwork, Face brick, Timber cladding), Alteration phase (Before, Proposed off, Unassigned), "hidden: 1 kind", the sentence about what a recorded view keeps, and the 3D view with the five
  non-"new" parts and the slab.
- `runs/M5-restored-after-reload-tablet-834x1112-view.png`: the same set after a reload at tablet size (Proposed off, "hidden: 1 kind", the note, the 3D view with wall A, D, E, F and the slab).
- `runs/M0-model-all-shown-tablet-834x1112-view.png`: Model viewer at tablet size with everything shown (all eleven objects, the note).
- `runs/M0-model-all-shown-desktop-1280x800-canvas.png`: the Model viewer's canvas with everything shown (the toolbars sit over the top left; the walls, slabs and the grey roof sheet are there; "13 preview
  parts" = the eleven objects plus the door's and window's second parts).
- `runs/D2-slabs-brickwork-off-tablet-834x1112-canvas.png`: set 2 at tablet size: the green timber wall C with its window, the amber wall E, the grey wall F, the roof, and the existing door D1 standing alone
  where Brickwork wall A is hidden; no slab, no brick wall.
- `runs/M1-recorded-render-page-tablet-834x1112-view.png`: the Render page after Record camera: Camera brief **Recorded** ("Authored design . perspective ..."), Restore camera in Model on, "Model camera
  recorded: perspective . position 17.01, 12.21, 13.93 . zoom 1.00", "Selected part: none . No note". It does not say which objects the view shows or hides.
- `runs/E2-render-page-after-edit-desktop-1280x800-view.png`: after the edit the Camera brief card says **Not recorded**, Restore camera in Model is greyed out, and nothing on the page says the earlier
  view was removed.
- Red captures: `runs-expect-red-facet-registry-off/M0-model-all-shown-desktop-1280x800-controls.png` (the Model viewer as it was before the change: Object kind only, and "No discipline or layer
  labels are assigned to this model. No alteration-phase tags are assigned to this model."); `runs-expect-red-restore-wrong-set/M3-restored-set-1-desktop-1280x800-canvas.png` (after Restore camera in
  Model everything is drawn, the green new slab and the grey roof sheet included, where set 1 should have hidden them); `runs-expect-red-design-store-read-empty/D3-after-reload-desktop-1280x800-controls.png`
  (after the reload every chip is on and the green new walls are drawn, though set 2 was set before the reload).
- Not opened one by one (their numbers are in `evidence-green.json` and they are the same views as the ones opened): the other `-canvas` crops, the other stages' `-view` and `-controls` captures at the
  other size, `runs-baseline/`, and the `runs-expect-red-*` captures other than the three opened above.

## What I relied on

- The independent geometry and camera in `browser/design-model.mjs`: the design as plain numbers (millimetres on the plan), convex pieces for every wall (cut round the door and window), door
  frame and leaf, window frame and glass, slab and roof, a textbook pinhole camera, and a ray caster that says which object owns each pixel. It is checked against the picture first:
  with the camera position the page reports (the Design workspace looks along its fixed Fit direction, 0.85 / 0.85 / 1.15, field of view 38 degrees; the Model viewer reports its target, field of
  view 36 degrees) every object has hundreds of pixels where "everything shown" and "everything hidden" differ, and everything hidden is the ground colour. A wrong camera or axis would put the
  pixels somewhere else and fail `camera-model`.
- The reading rule: for each object, among the pixels only that object can own (inner pixels, two pixels clear of any edge), count those nearer the everything-shown picture than the
  everything-hidden picture; at least 85 percent shown means drawn, at most 15 percent means not drawn, anything between is unreadable and fails. Nothing is read from the app's list for this.
- The object sets the rules imply are written in `design-model.mjs` (`expectedVisible`) from the sentences the viewers print: an object goes if its kind or any of its layers is off, or if every phase
  it belongs to is off; new = proposed, demolished = before, existing and repaired = both, untagged = unassigned.
- Real input only: file chooser for Restore, real clicks on every filter button, real key presses for zoom and the divider, reload, tab clicks, Record camera, Restore camera in Model.
- The stored records are read from `localStorage` (`xray.model-visibility/v1:...`, `xray:model-view-record:v2:...`) and the backup from the file the page downloads.

## Limits

- One synthetic design in the authored viewers. The plan trace and the prepared reconstruction are not read independently here (no geometry to compare with); they are covered by the baseline
  re-run and the 10-29 package (kind filters, the app's own list).
- "Discipline" is not an object attribute; the group is labelled "Discipline or layer" and lists the wall's material layer names. Only walls have layers, so a layer filter never hides a door, window,
  slab or roof, and it hides a whole wall (the viewers draw each wall as one solid).
- A recorded view is one per design (and one per drawing): there is no list of saved views and no object count on the Render page; the set a view holds is visible only after Restore.
- Pixel reading needs the reference pictures at the same camera, so the first stages after a reload or a return to the Model viewer read the app's own list and controls and take their references
  afterwards (`M2ref`, `M4ref`); the Design workspace's references are taken once per page load.
- Axis-aligned walls and a mono-pitch roof only; a hip or gable roof, a curved wall or a mitred corner are not in the independent geometry.
- The tablet Model viewer draws its toolbars over the top left of the 3D view; the pixel reading reads the canvas, not the page, so it is not affected, but some objects are partly covered in the
  page captures.
- Desktop and tablet only (the project's rule for this evidence). No phone-size frame, no native, hardware or Jev review claim.

## Self-walk

`browser/self-walk.mjs`, `evidence-self-walk.json`, both sizes, **18 of 18**:

- **Empty**: a design with nothing drawn: the Design workspace shows its 3D view and the two sentences "No discipline or layer labels are assigned to this model. No alteration-phase tags are assigned
  to this model." and offers no filter button; Visualise offers no Show my design button (nothing to show), so nothing is invented and nothing fails.
- **Duplicate**: Proposed clicked twice in a row: it is on again, the status line is gone, 11 of 11 objects drawn, the stored record holds `[]`.
- **Odd names** (a layer called `Brick "A" : <1> & caf` plus e-acute, one 120 characters long, one with a slash and a backslash): the three filters are listed with their exact words, hiding one hides
  exactly the walls with that layer in the Design workspace and in the Model viewer, the stored record holds the exact key, the filter survives a reload, a view recorded in the Model viewer with it
  off is restored after a reload.
- **Huge**: 150 walls of three layers: one click hides exactly the 50 walls with that layer, in under 10 seconds, and it survives a reload.
- **Reload**: also the main journey (`D3`, `M5`).
- Browser errors: none.

## Defects and observations (none fixed)

1. **A project backup does not carry a recorded view of an authored design, nor the Design workspace's filters** (`B1`, read from the downloaded `exports/project-backup-green-*.json`: format
   `xray.workspace-backup/v4`, `records.modelViews` empty while a design view was recorded; no `xray.model-visibility` record). The backup lists recorded views by the project's drawings; the design's
   view is bound to the design revision's digest, not a drawing. A restore on another device brings the design back without its saved view or filters. Closing it touches
   `projectBackup.ts`, `projectBackupStorage.ts`, `backupRestorePreflight.ts` and `workspaceRestorePlan.ts` (the backup rows), which is more than a small change.
2. **An edit takes a recorded design view away without a word on the Render page** (`E2:model-view-after-edit`): the stored view of the earlier revision is pruned once the later revision is shown;
   the Camera brief card says "Not recorded" and Restore is off; nothing says a view existed. (The Model viewer's new sentence says it beforehand.) A view is never applied to a changed design
   (`E2:no-stale-view-offered`), which is the safe half.
3. **The Design workspace's filters reset on every edit**: each edit makes a new design revision and the filters are kept per revision (`E1:design-filters-after-edit`: revision 2 to 3, nothing off,
   "Filters are saved on this device for project revision 3."). The old revision's records stay in storage and are never removed (keys for revisions 1, 2 and 3 after one session). The same holds for
   the section settings (R-03).
4. **The Model viewer fits to the objects that are shown when it opens**, so coming back to it with a set hidden puts the camera somewhere else than where it was (`M2ref`, `M4ref`). Not a defect of
   this row; it is why the reading takes its references afterwards.
5. **The filter chips push the 3D view below the first screen at desktop size in the Model viewer** (the controls capture shows the chips, the view capture shows the 3D): the same complaint the
   owner raised on 2026-11-05, being worked by `xray-engine-dd` (`ModelVisibilityControls.tsx`, `modelVisibilitySummary.ts`). My captures are paired (controls, then view) for that reason, and the
   harness selectors will need a look when that change lands.
6. **A layer filter hides the wall and leaves its door and window standing**: an opening has no layer, so with Brickwork off the existing door D1 stays drawn with no wall around it (visible at the
   left of `runs/D2-slabs-brickwork-off-tablet-834x1112-canvas.png`, which I opened). It follows the stated rule ("Layer filters hide the owning wall assembly") but is what a person will see.
7. **Drawing layers (C-06) do not reach the 3D views**: hiding a drawing layer hides its objects in the plan, picks and sheets, not in either 3D viewer; the "layer" filters are the wall's material
   layers. This is the nearest thing to disciplines the design has, and it is not wired to 3D.

## Files (SHA-256 of what was run)

`browser/r04-journey.mjs` `cc374cd455ab6b326c371a98896acea3baa399d3359a17ed28c2201d23472b19`; `browser/r04-lib.mjs` `5f4402ea3b5e2cfb5a7afb9db061759181e80b2f408d0d215272eeeb56afbe35`;
`browser/design-model.mjs` `7204c6e535dae98165f997cde857bc33e0326c8e6a08944de505fc991fa9deae`; `browser/breaks.mjs` `076fa0a903f44466e347f712095865153d5b9c5b12e99b7eb14ad3595107c076` (its two
amended red plans are described above; it does not affect the green run); `browser/self-walk.mjs` `8e900a4dbe2d456edca5a2fc46fdc35ccd90465a4d43789b231747ae4ab40b26`;
fixtures `fixture/r04-design.json` `7a479be293733f969333391391fba57ec81d60d24865e04a5f7ce6f2f875fe34` and `fixture/r04-design-edited.json`
`fab50139fc1f627b04097a462356963804841f4f037dac52c555d4a88fdf8b9b` (made by `browser/make-fixture.mjs` from the plain numbers in `design-model.mjs`, accepted by the app's own `validateProject`;
synthetic, no customer plan, address or imagery), the self-walk fixtures `fixture/r04-selfwalk-odd.json` and `fixture/r04-selfwalk-huge.json` (`browser/make-selfwalk-fixture.mjs`).
`exports/` holds the project backup each run downloaded (one per run and size); `tests/` the unit logs; `browser/run-red-all.sh` runs the seven breaks in turn.

## Proposed register wording (R-04)

partial (narrowed). "A view recorded with a set of objects hidden by kind, material layer and alteration phase restores exactly that set on an authored design shown in Model (Record camera, Restore
camera in Model), after other visibility changes, after a reload and after leaving the page, at desktop 1280x800 and tablet 834x1112; the set is read from the rendered pixels against an independent
plain-number geometry of a synthetic design (86 of 86 checks per size, seven expected-red runs), with the stored record, the controls and the viewer's list agreeing; the Design workspace's filters
do the same per design revision. Code commit 85b005cbbaa785794d9cb619122d85564de4beed. Remaining: the design has no per-object discipline (the group lists material layer names); a project backup
carries neither the authored design's recorded view nor the Design workspace filters; an edit drops them without a word on the Render page; there is no list of saved views and no hand-picked sets."

Pin: Code commit `85b005cbbaa785794d9cb619122d85564de4beed`. Code: `src/studio/designedFacets.ts`; `src/studio/architect/designedScene.ts`; `src/studio/SourceBuildingViewer.tsx`; `src/studio/modelVisibility.ts`; `src/studio/ModelVisibilityControls.tsx`; `src/studio/modelViewSnapshot.ts`; `src/studio/architect/Architect3D.tsx`; `src/studio/RenderStudio.tsx`; `src/studio/renderViewTarget.ts`; `src/studio/ShowDesignButton.tsx`; `src/studio/showDesignInViewer.ts`. Re-proof: proof/growth/2026-11-05-r04-saved-views/README.md.
