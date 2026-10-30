# R-12 Federated model coordination: two models with different origins, versions and disciplines aligned explicitly and measured (w-services, 2026-10-29 and 2026-10-30)

Acceptance: "Different origins, versions and disciplines align explicitly."

Branch `feature/review3d-r12-federation` in `C:\repos\xray-engine-w-services`. The register row says gap ("not implemented"). Before this
work codex-b's Topic 3 code had "Federate model extents" (`src/studio/modelFederation.ts`, `src/studio/ModelFederationControls.tsx`): two
models, a typed version and discipline, an origin and XYZ rotation each, and a top-down drawing of the two transformed boxes. Missing: a
version that is the model's identity rather than a typed word, a view of the two models themselves together, any statement of where they sit
against each other, any way to check a known point, and any record of an alignment.

## Code

| Commit | What |
|---|---|
| `58f24459c` | Identity (scene SHA-256) beside the typed version and discipline; whole meshes placed in one shared frame (`placeFederatedPositions`, `federatedScene.ts`) and drawn together (`FederatedModelView.tsx`, A teal, B amber, orbit, keyboard, Fit both models); the placed extents' overlap or gap stated (`federationExtentRelation`); a saved alignment per project (`xray:model-federation:v1:<project>`: each model's id, title, source and scene SHA-256, version, discipline, units, origin, rotation) that refuses unreadable or foreign bytes and never overwrites them, and says per model "matches", "has changed since this alignment was saved" or "is not the model loaded in its place now"; the store under the standing adversarial suite. |
| `1b4068804` | Merge of the integration branch at `b614b730c`. |
| `42831965c` | Check a point: a point typed in one model's own coordinates and units is placed by that model's stated units, rotation and origin (`transformFederatedPoint`), stated in the shared frame, and marked in the federated 3D view (a ring always drawn on top) with the distance from it to that model's nearest drawn vertex (`nearestPlacedVertex`, new in `federatedScene.ts`). The canvas reports the marker's point, that vertex, the distance and the marker's pixel (`data-federated-probe`), after every render. |
| `7b0ed6024` | Merge of the integration branch at `7683fbe5d` (waves 26 to 29; contains `9253473d`). |
| `3861c6b5d` | The origin, rotation and point fields shrink to the narrow desktop column instead of running past the panel's edge (seen in the first desktop capture of Check a point). Last source change: the code commit. |

Files: `src/studio/modelFederation.ts`, `src/studio/federatedScene.ts` (new), `src/studio/FederatedModelView.tsx` (new),
`src/studio/ModelFederationControls.tsx`, `src/studio/modelFederation.test.ts`, `src/studio/persistence/adversarialStores.test.ts`.
`SourceBuildingViewer.tsx`, `SourceModelViewer.tsx`, `modelViewSnapshot.ts` and `traceRecord.ts` (w-field's claims) are not changed.
No new test file: the new tests are in `src/studio/modelFederation.test.ts`, already in `scripts/src-test-files.json`.

## Unit tests (`tests/`)

- `red-before-code.log` (58f24459c): the R-12 tests on the earlier code: red, the module functions did not exist.
- `red-store-not-covered.log`: the store suite without the federation adapter: red, "a persisted key family has no adversarial adapter ...
  xray:model-federation".
- `red-break-identity-ignored-unit.log` (`red-break-identity-ignored.diff`): the identity comparison removed: red.
- `red-point-check-before-code.log` (42831965c, test written first): red, `federatedScene.ts` "does not provide an export named
  'nearestPlacedVertex'".
- `red-break-wrong-drawn-offset-unit.log` (`red-break-wrong-drawn-offset.diff`: the drawn Z offset subtracted instead of added in
  `placeFederatedPositions`): red, 2 of 9 (the array-equals-points test and the known-point test).
- `red-break-nearest-ignored-unit.log` (`red-break-nearest-ignored.diff`: the nearest-vertex search keeps the first vertex): red, 1 of 9.
- `green-unit.log`: `modelFederation.test.ts` and `adversarialStores.test.ts`, 102 of 102.

The known-point unit test: a slab corner (7.3152, -0.254, 0) in a model turned 90 degrees about Y and placed at (30, 0.5, -8) lands, by
hand, at (0 + 30, -0.254 + 0.5, -7.3152 - 8) = (30, 0.246, -15.3152); the same corner given in millimetres in a millimetre model lands in
the same place; the drawn mesh's nearest vertex to it is that corner (under 1e-5 m); a point 2 m above it is 2 m away.

## The journey (`browser/r12-federation.mjs`)

Headless Playwright Chromium, a fresh context per viewport, desktop 1280x800 and tablet 834x1112, my own dev server on 127.0.0.1:8131
(restarted after the merges), real clicks, real key presses (every value is typed into its field after a click and Ctrl+A; Shift+ArrowLeft
and Home on the 3D view), pointer drags; the two selects are chosen with Playwright's selectOption. Model A is the demonstration design
(synthetic), shown with Visualise > 3D viewer > Show my design. Model B is the bundled Caroline reconstruction
(`public/models/caroline/source-building.json`, CC BY-SA 4.0, SHA-256 `951b39bc2440...`).

1. Federate model extents, Model B = Caroline. Both identities are read (B's equals the SHA-256 of the Caroline file). With both origins 0,
   Calculate alignment and read A's own extents. Then type: A version "Design rev A", Architecture, origin (-6, 0, 4) m; B version "Caroline
   issue 1", Structure, origin (30, 0.5, -8) m, Rotation Y 90 (a plan turn). Calculate alignment.
   - Stated: both versions, disciplines, revisions, origins and rotations; "B-A origin delta 36.000 m, 0.500 m, -12.000 m".
   - A's stated extents are its own moved by exactly (-6, 0, 4): -7.085, -0.650, 2.915 m to 4.085, 4.443, 11.085 m.
   - B's stated extents equal the hand transform of the file's bounds (a turn of 90 degrees about Y sends (x, y, z) to (z, y, -x), then
     + (30, 0.5, -8)): 26.758, -0.140, -17.321 m to 37.214, 7.525, -5.994 m.
   - The stated gap equals the gap between those hand-calculated boxes: 22.673 m, 0.000 m, 8.909 m along X, Y, Z.
   - Known point: vertex 1 of Caroline's object `ground-main` (the main ground slab) in the model file, (7.3152, -0.254, 0) m, typed into
     Check a point for B. By hand it lands at (30, 0.246, -15.3152) m. The panel: "B point 7.315 m, -0.254 m, 0.000 m in its own
     coordinates lands at 30.000 m, 0.246 m, -15.315 m in the shared frame." (the full-precision value equals the hand value to 1e-9). The
     3D view: "The nearest drawn vertex of B is 0.000 m from the checked point" (measured 1.5e-7 m, single-precision drawing); the marker
     colour is at the marker's reported pixel and 1,562 Caroline (amber) pixels lie 16 to 40 px round it.
   - The federated view: all 10,079 Caroline vertices drawn, inside B's stated extents (1 mm); every design vertex inside A's stated extents;
     amber 2,191, teal 1,115 and marker 75 pixels. A pointer drag turns the view and the marker moves with the model (still on amber); Fit
     both models gives back exactly the first picture (pixel hash); Shift+ArrowLeft three times turns it; Home gives back the first picture.
2. Save alignment; reload the page; Show my design; open the panel; "Use saved alignment". The saved alignment lists A "version Design rev A
   . Architecture . origin -6.000 m, 0.000 m, 4.000 m" and B "version Caroline issue 1 . Structure . origin 30.000 m, 0.500 m, -8.000 m .
   rotation 0, 90, 0", each with its revision and "matches the model loaded now"; both identities are the ones aligned before the reload;
   the fields hold the saved versions, disciplines, origins and rotations; Calculate alignment and the same known point lands at the same
   point, 0.000 m from the drawn corner, the marker again on Caroline.
3. In Design, Wall 2's height is typed from 2700 to 3000 mm; Show my latest design; the saved alignment says model A "has changed since
   this alignment was saved (saved revision x, now y)" and "Out of date: align again and save, or load the models it was saved with."; B
   still matches.

## Runs

| Run | Code | Result | Evidence |
|---|---|---|---|
| Green | `3861c6b5d`, clean source tree | PASS at both sizes, 0 browser errors, 10 checks per size, 14 captures | `browser/r12-green.json`, `r12-green.log`, `runs/` |
| Expected red: wrong drawn offset (`red-break-wrong-drawn-offset.diff`) | `3861c6b5d` plus the break, restored after | RED-AS-EXPECTED at both sizes: "B's drawn slab corner is at the hand-calculated point (nearest drawn vertex [30, 3.1197, -1.3214], 14.286 m away)" | `browser/r12-red-wrong-drawn-offset.json`, `r12-red-wrong-drawn-offset.log`, `runs-red-wrong-drawn-offset/` |
| Expected red: identity not compared (`red-break-identity-ignored.diff`) | `3861c6b5d` plus the break, restored after | RED-AS-EXPECTED at both sizes: "model A has changed since the alignment was saved" read "matches" | `browser/r12-red-identity-ignored.json`, `r12-red-identity-ignored.log`, `runs-red-identity-ignored/` |

In the wrong-offset red the stated numbers stay right (the stated transform is a separate function) while the drawing is wrong, and the
browser shows it: the marker floats beside Caroline, not on it, and the panel says "The nearest drawn vertex of B is 14.286 m from the
checked point: the drawing does not put the point where its stated placement does."

### Captures read

- `runs/desktop-1280x800/01-aligned-known-point.png`: Visualise > 3D viewer with the authored design selected; in the right-hand column the
  federated view: the teal design at the left, amber Caroline at the right with the magenta ring and dot on it; the legend starts
  "A . Courtyard studio / demonstration" at the bottom edge.
- `runs/desktop-1280x800/01a-stated-versions-origins-extents.png`: the column scrolled to the summary: A and B with versions, disciplines,
  revisions, origins (-6.000, 0.000, 4.000 and 30.000, 0.500, -8.000 m), rotation 0, 90, 0 for B, the origin delta, both extents and "the gap
  is 22.673 m, 0.000 m, 8.909 m"; the top of the top-down drawing (box A).
- `runs/desktop-1280x800/01b-stated-known-point.png`: Check a point: B . Caroline's Farmhouse, Point X 7.3152, Y -0.254, Z 0, Place point,
  and "B point 7.315 m, -0.254 m, 0.000 m in its own coordinates lands at 30.000 m, 0.246 m, -15.315 m in the shared frame."; the three
  fields fit inside the panel (in the first run, before `3861c6b5d`, Point Z ran past its edge).
- `runs/desktop-1280x800/02-after-reload-known-point-again.png`, `02b-after-reload-stated-known-point.png`: after the reload, the same view
  with the marker on Caroline, and the same stated point.
- `runs/desktop-1280x800/03-saved-alignment-matches-after-reload.png`: the saved alignment with both models' versions, disciplines, origins,
  rotation and revisions, each "matches the model loaded now", and "This saved alignment still describes both loaded models."
- `runs/desktop-1280x800/04-design-changed-alignment-out-of-date.png`: A in bold "has changed since this alignment was saved (saved revision
  31e29998105b, now c4360637d8c3)", B matches, "Out of date: ...".
- `runs/tablet-834x1112/01-aligned-known-point.png`: the full-width federated view (teal design, amber Caroline, the ring on Caroline), the
  legend with "Checked point" and Fit both models, "The nearest drawn vertex of B is 0.000 m from the checked point: the point is drawn on the
  model where its stated placement puts it.", and Check a point with B and the typed corner.
- `runs/tablet-834x1112/01a-stated-versions-origins-extents.png`: the summary text and the top-down drawing (A's teal box at the upper left,
  B's amber box at the lower right, apart).
- `runs/tablet-834x1112/01b-stated-known-point.png`, `02-after-reload-known-point-again.png`, `02b-after-reload-stated-known-point.png`: the
  view, the 0.000 m line and the stated landing point, before and after the reload.
- `runs/tablet-834x1112/03-saved-alignment-matches-after-reload.png`, `04-design-changed-alignment-out-of-date.png`: as on desktop
  (revision 999de8a3df8a, then "now 76d3ddd88af6").
- `runs-red-wrong-drawn-offset/desktop-1280x800/01-aligned-known-point.png` and the tablet one: Caroline drawn away from the ring; the ring
  floats on the empty grid to its right; on the tablet the line reads "14.286 m ... the drawing does not put the point where its stated
  placement does."
- `runs-red-identity-ignored/desktop-1280x800/04-design-changed-alignment-out-of-date.png`: after Wall 2 was raised the saved alignment
  wrongly reads "matches the model loaded now" for A and "This saved alignment still describes both loaded models."

The design's revision differs between the two viewports and between runs: each run starts a fresh profile and loads the demonstration
design anew; within a run it is the same before and after the reload, and changes after the wall edit.

## Rows this change expires, re-run here

`node scripts/proof-expiry.mjs` on this branch lists R-07 and R-08 as expired ("changed since ba07277b:
src/studio/persistence/adversarialStores.test.ts"): the federation store's adversarial adapter and its key family in the suite's coverage
guard (commit `58f24459c`). The guard fails for any uncovered persisted key family, so the change cannot live in another file. Both rows
were re-run here with their package's journey copied unchanged: `proof/growth/2026-10-30-r12-reprove-R-07-R-08/README.md` (PASS at both
sizes, 40 captures, 6 exports, 0 browser errors, the same figures as the pin). No other ticked row is expired (54 ticked rows outside the
pricing-rows package current). Partial rows that list the same test file (Q-12, Z-09) were already stale and stay partial.

## The R-13 harness

R-13 (verified) does not list these files, so proof-expiry keeps it current, but its journey drives this panel (typed version
and discipline, Origin X, Rotation Z, the extents drawing). It was run unchanged at `3861c6b5d` for compatibility: PASS, 2 runs, 18
captures, 0 browser errors (`compat-r13-harness/r11-r13-review-proof.json`, `run.log`, and its two R-12 captures). It writes into its own
package; that package was restored with `git checkout` afterwards and is unchanged on this branch. Capture read:
`compat-r13-harness/tablet-834x1112-r12-two-model-alignment.png`: the federated view with the Crown Wharf tower (amber) as model B, the
legend, and the new Check a point panel below it, empty.

## Gates

At code commit `3861c6b5d` (`tests/gates.log`):

- `node scripts/run-src-tests.mjs`: exit 0; 14 batches, 544 files, 5,612 tests, 5,611 pass, 0 fail, 1 skipped (`tests/src-tests.log`).
  No new test file, so the manifest was not touched.
- `npx tsc --noEmit`: exit 0.
- `npm run build`: exit 0 (`tests/build.log`).
- Planning suites (assessment, audit-crosswalk, audit-reference-lock, evidence-paths, coordination): 34 of 34 (`tests/planning.log`).
- `node scripts/proof-expiry.mjs`: exit 1, R-07 and R-08 expired (re-run above; the chief's pin clears them); 18 other verified rows
  current (`tests/proof-expiry.log`). `--register`: 54 ticked rows outside the pricing-rows package, 54 current
  (`tests/proof-expiry-register.log`).
- Python engine suite not run: engine/python not touched.

## Limits

- Two models at a time: the current model (here the authored design) and one bundled catalogue model. No import of an outside model file,
  no IFC, no survey or georeferenced coordinate system: origins and rotations are stated by the person, not read from the files.
- The federated view draws meshes for review; it does not merge, clash-detect or edit them. The overlap or gap is of bounding boxes.
- The point check measures against drawn vertices: a point on a face between vertices reads its distance to the nearest vertex, not to the
  face. The known point here is a vertex; the ground-slab corner sits under the building, and the ring is drawn on top of what hides it.
- The saved alignment is local to the device (one per project); it is not in the project backup and is not shared.
- The two selects (Model B, Point in model) are chosen with Playwright's selectOption, not pointer clicks on the native list.
- The desktop federated view is in the narrow evidence column (357 px wide).
- Jev review is pending; no production, native or hardware claim.

## Proposed register wording (R-12): gap to partial

My honest view is partial: what the acceptance sentence asks is shown end to end on two models, but only the current model and the
bundled catalogue can be federated, so a person cannot yet bring a second discipline's own model file. Verified only if the chief reads the
row as "stated offsets, versions and disciplines, aligned and checked", without import.

"State: partial (w-services 2026-10-30; Jev review pending). Federate model extents places two models in one shared metre frame, each by
its own stated units, origin and XYZ rotation, with a typed version and discipline beside the model's identity (the SHA-256 of the scene it
draws); both meshes are drawn together in one 3D view, the placed extents and their overlap or gap are stated, a point typed in either
model's own coordinates is stated in the shared frame and marked in the view with its distance to that model's nearest drawn vertex, and a
saved alignment per project keeps both models' identities, versions, disciplines, origins and rotations and says when a model has changed
since it was aligned. At desktop 1280x800 and tablet 834x1112 with typed values, pointer drags and keys: the demonstration design at origin
(-6, 0, 4) m (Design rev A, Architecture) and the bundled Caroline reconstruction at (30, 0.5, -8) m turned 90 degrees in plan (Caroline
issue 1, Structure); A's extents move by exactly its origin, Caroline's equal the hand transform of its model file, the stated gap is the
gap between the hand-calculated boxes, and Caroline's ground-slab corner (7.3152, -0.254, 0) lands at the hand-calculated (30, 0.246,
-15.3152) m, 0.000 m from the drawn corner, with the marker drawn on the model; after a reload the saved alignment brings back both
identities, versions, disciplines, origins and the rotation, and the same point lands in the same place; after a wall is raised in Design it
says the design has changed and the alignment is out of date. Red when the drawing's offset is wrong (the marker floats 14.286 m from the
model) and when the identity is not compared. Code commit `3861c6b5d`. Code: `src/studio/modelFederation.ts`;
`src/studio/federatedScene.ts`; `src/studio/FederatedModelView.tsx`; `src/studio/ModelFederationControls.tsx`;
`src/studio/modelFederation.test.ts`. Proof: `proof/growth/2026-10-29-review3d-R-12/README.md`. Remaining: only the current model and the
bundled catalogue can be federated (no outside model file, no IFC); origins are stated by the person, not read from a georeference or survey
point; the overlap is of bounding boxes and nothing is clash-checked; the point check measures to vertices; the saved alignment is on this
device only and not in the project backup."
