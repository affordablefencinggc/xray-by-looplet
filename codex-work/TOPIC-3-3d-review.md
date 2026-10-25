# Topic 3: reviewing the 3D model (R-01 to R-14, plus the Visualise first screen)

Why: Daniel's first priority is that a PDF plan produces a 3D model he can trust and look around. The chain from PDF to model exists and works on synthetic plans (and on his own plan, which is
never committed): the tracer finds walls, openings and a roof, the Visualise screen draws them, a picked object names its source, "Show on the plan" opens the page region it came from, and as of
2026-10-25 the header has Walls / Openings / Roof toggles so an opening can be picked with the roof out of the way. What is missing is everything a reviewer does next: saved visibility, sections,
measuring, issues, comparing options, presenting. That is category R of the register, and it is the whole of this topic.

## The rows (register acceptance text, and what the register says is missing)

| Row | Acceptance | State | Missing (summarised from the register) |
|---|---|---|---|
| R-01 Orbit, pan, zoom and fit | Model remains reachable at different scales and aspect ratios | partial | the proof never loaded a 3D model, so the canvas controls were not walked |
| R-02 Walk and fly navigation | Movement direction, collision and floor levels match visible controls | partial | same: not walked with a model loaded |
| R-03 Section boxes and clipping | Clipped geometry and caps reveal intended interior sections | gap | nothing exists |
| R-04 Visibility by discipline and phase | Saved views reproduce selected object sets | partial | no visibility control by discipline or phase, so a saved view cannot reproduce an object set. Walls/Openings/Roof toggles exist for plan-trace models only (`src/studio/planTraceVisibility.ts`) |
| R-05 Source-linked 3D inspection | Picked object opens matching source evidence and assumptions | partial | done for the plan-trace model (Show on the plan). The catalogued reconstruction (`SourceBuildingViewer.tsx`) and the designed scene cannot open a source page region |
| R-06 Roof and facade integrity | Gables join roof slopes without floating faces or hidden duplicate surfaces | partial | no general duplicate-surface or floating-face detector runs across an arbitrary imported model |
| R-07 Materials, lighting and render views | Export matches saved camera and material settings | partial | rendering is web-only (the native build refuses it); export matching a saved camera is not asserted |
| R-08 Viewpoint snapshots | Snapshot retains camera, selection, model revision and annotation | partial | recording a view with its selection and note was not exercised in a browser; Record camera only works for a model matched to a source drawing |
| R-09 Measurement in 3D | Picked distance reports coordinates and units with known accuracy | gap | nothing exists |
| R-10 Markups and threaded issues | Issue preserves author, status, due date and model references | gap | nothing exists |
| R-11 Design options and comparisons | Alternative model changes are inspectable against baseline | gap | nothing exists |
| R-12 Federated model coordination | Different origins, versions and disciplines align explicitly | gap | nothing exists |
| R-13 Client presentations and approval | Viewer comments bind to the exact presented revision | gap | nothing exists |
| R-14 Image/video export and accessibility | Output is legible and controls support keyboard operation | partial | the 3D canvas (orbit, fly, walk, picking, on-canvas controls) was not walked with a model |

## What exists (checked 2026-10-25; re-check in your review)

Three viewers draw 3D. `src/studio/SourceModelViewer.tsx` (the plan-trace model, with search, pick, Show on the plan, Ctrl+wheel zoom guard, and the kind toggles),
`src/studio/SourceBuildingViewer.tsx` (the catalogued reconstruction; it also has the R-08 Record camera), and `src/studio/architect/Architect3D.tsx` with `src/studio/architect/designedScene.ts`
(the designed model). `src/studio/RenderStudio.tsx` and `src/lib/renderAi.server.ts` do renders. `src/studio/FirstPersonNavigation.ts` is walk/fly. `src/studio/modelViewSnapshot.ts` is the view record
(camera, selection, model revision, annotation; scoped by project, document and source hash). Phases already exist as alteration stages in `src/studio/architect/alterationStage.ts`
(`"before"` or `"proposed"`), which is the natural source for the "phase" half of R-04. Saved plan-sheet views are in `src/studio/sheetLifecycle.ts` (D-14, verified:
`proof/growth/2026-10-21-d14-saved-views/verify.mjs`); do not break that verifier.

Recent proof you should read to learn the harness style and the traps: `proof/growth/2026-10-25-trace-visibility/`, `-r05-show-on-plan/`, `-r05-polish/`, `-visualise-wheel-guard/`,
`-visualise-scroll-reach/`, `-visualise-canvas-room/`. The synthetic fixture with a printed scale is
`proof/growth/2026-10-25-plan-trace-always-ask/fixture/Synthetic-Printed-Scale-Plan.pdf` (open it with "Open drawing", then Visualise, then "Existing building visualisation").
Never use a customer plan.

Design advice: there are three viewers and every R row would otherwise be built three times. Create one small view-state module (hidden set, section box, camera, selection) that all three read
and write, keep the viewers thin, and put the saved shape in `modelViewSnapshot.ts` (extend it with a version bump and a reader that accepts the old shape). Do not change the architect project
schema in `src/studio/architect/model.ts` for visibility: Topic 1 owns schema changes there. Store visibility in the view record.

## Waves

Wave 0, review. Re-read every R row against the code and the register. Write `proof/growth/<date>-r-review/REVIEW.md` and fix stale register text. Branch `feature/review-3d-review`.

Wave 1, close the proof-only rows (R-01, R-02, R-08, R-14, R-07 where possible). Load a real model (the plan-trace model from the synthetic plan, and the demonstration designed model) and walk it in the
browser at both viewports with real pointer and keyboard events: orbit, pan, zoom, fit at two aspect ratios; fly and walk with collision and floor level; Record camera with a selection and a note, reload,
restore; on-canvas controls by keyboard; PNG export of the saved camera compared with the live canvas (assert the export uses the saved camera, not the current one). Fix what is broken. Rows land as the proof
supports. Branch `feature/review-navigation-proof`.

Wave 2, visibility and saved views (R-04). Generalise the kind toggles into a visibility set that covers discipline (the object's discipline or layer as the model gives it) and phase (alteration stage), for all
three viewers; save it in the view record; restoring a view reproduces the exact visible set (assert by identity, not by a screenshot). Show a "hidden: 2 kinds" note so a hidden object is never mistaken for a missing one.
Keep `planTraceVisibility.ts` working (its tests stay). Branch `feature/review-visibility`.

Wave 3, section boxes and clipping (R-03). A section box (six faces, drag handles and numeric entry in project units) and single section planes using clipping planes, with caps so the cut is solid, per viewer. The box is part of
the saved view. Proof: a journey sets a box that removes half the model; a pixel or geometry probe shows the cut and the cap; reload restores it; keyboard operation works. Branch `feature/review-sections`.

Wave 4, measuring (R-09). Pick two points on the model, report both coordinates, the distance and its components, in project units, and the accuracy: the figure must come from the scale source (an engine-verified
printed scale, a locked takeoff scale or a calibration) and from the mesh precision, and a model with no scale refuses to measure with the existing needs-scale wording. Measurements can be saved to a markup (Wave 5).
Proof: measure a known synthetic wall and compare with the drawn dimension within the stated accuracy. Branch `feature/review-measure`.

Wave 5, markups and threaded issues (R-10). An issue holds title, author (a typed name: there are no accounts, so say so), status, due date, the objects it refers to, the model revision, the saved view it was raised from,
and a thread of comments. List, filter and sort; survives reload and project backup/restore (check `ProjectBackups.tsx`); export as CSV and as JSON. Do not call the export BCF unless you implement and validate BCF.
Branch `feature/review-issues`.

Wave 6, source and integrity (R-05 remainder, R-06). Open the source evidence from a picked object in the catalogued reconstruction and the designed scene (what each can honestly open: a source page region, a takeoff
item, a designed element's parameters). Add an integrity check that runs on any model's mesh set and lists floating faces and hidden duplicate surfaces (coplanar overlapping faces within a tolerance) with an isolate-and-highlight
action; prove it with synthetic models that contain a deliberate floating face and a duplicate wall, and with the gable/roof case in `src/studio/architect/geometry.ts`. Branch `feature/review-integrity`.

Wave 7, options, federation, presentation (R-11, R-12, R-13). R-11: compare two model revisions and highlight added, removed and changed objects against the baseline (identity-based). R-12: load two models with explicit
origin, rotation, version and discipline and align them with the numbers shown. R-13: a presentation view bound to one exact revision where comments are recorded against that revision; an approval is a recorded
decision with a typed name and a date, never a signature or a legal acceptance. Expect partial. Branch `feature/review-options` (and `-federation`, `-presentation` if large).

Wave 8, the Visualise first screen (a defect, not a register row). At desktop 1280x800, after a plan is traced, the 3D canvas starts at about y=560 and is 480 px tall, so only about 195 px of it is on the first screen
and the person must scroll to see the model; above it sit the app bar, the tab rows, the source tabs, an "Active job" bar and the viewer header with its source page, buttons, summary and notes. Make the model the first
thing on the screen: compact or merge the rows above the canvas, collapse the long framing message into the existing notes `<details>`, and keep the header controls reachable. Measure first (canvas top and visible height at
both viewports, before and after), keep `proof/growth/2026-10-25-visualise-canvas-room` and `-visualise-scroll-reach` passing, and inspect every capture. This wave may edit `src/studio/LiveWireframeViewer.tsx` and
`src/studio/liveWireframe.css` (claim them first; the chief has released them). Other screen-space candidates are listed in `proof/growth/2026-10-25-panel-sizes/SURVEY.md`. Branch `feature/visualise-first-screen`.

## Browser proof that every wave needs

Desktop 1280x800 and tablet 834x1112, real pointer and keyboard events, the synthetic plan above, a green run and an `--expect-red` run, every capture opened and looked at by you. Say plainly in each steps file what a
click actually picked (the last wave found that scans picked walls but never openings until the roof was hidden; do not claim a pick you did not observe). Reload once in each journey to prove saved state survives.

## Exit checklist

- Every R row has a fresh review and an honest state; R-04, R-05, R-08 and R-14 are closed or their remaining boundary is one sentence.
- Visibility, sections, measuring and issues each work in the browser at both sizes, and a saved view reproduces them exactly.
- The first screen of Visualise shows the model without scrolling at 1280x800.
- Nothing claims native or hardware support; the native build still refuses rendering and says so.
