# I-13 Import preview and cancellation

Worker `w-exchange`, branch `feature/exchange-imports-exports`, own clone `C:\repos\xray-engine-w-assistant`. The register was not edited: the wording at the end is a proposal for the chief. Synthetic files only (`fixtures/`, a 6000 x 4000 mm outline with one circle, one arc, a TEXT and a POINT, and the same file without units). Development browser only: no production, native or hardware claim. Jev review is pending; nothing here is an approval.

## The named boundary

"There is no import preview step before commit for every format." The design's CAD import (Import DXF, and DWG in the desktop app) asked "Replace the current design?" with one sentence of counts; nothing showed what the file would put in the design.

## What changed

- `src/studio/architect/importPreview.ts` (new, `a1a231b1`): from the candidate design `importDxf` builds (it never touches the current design), a preview: whether the file restores an X-Ray design or becomes reference geometry, what it holds in words ("4 lines", "1 circle", "1 arc"; or levels, walls, doors and windows, slabs, roofs, room tags and dimensions), its extent in millimetres, what was not imported (skipped entity types, bulged polylines), what of the current design it replaces, and the drawing itself: only what the file brought (not the empty project's default section line or grids).
- `ImportPreviewFigure.tsx`, `importPreview.css` (new): the drawing and those lists, inside the existing "Review design change" dialog, sized so the two choices stay in view at 1280x800 and 834x1112.
- `useDesignConfirmation.tsx`: the dialog takes an optional detail to show under its sentence (a compatible change: every other caller passes text only).
- `ArchitectCadExchange.tsx`: the import passes the preview to the confirmation; the sentence no longer repeats the counts and skipped list the preview shows; the preview lists what the file could not bring, not the DWG converter's own notes (`a1a231b1`, `09bccde0`).
- A fix found by the journey (`09bccde0`): after a confirmed import the CAD footer stayed on "Converting CAD..." with Export DXF, Export IFC and Import disabled until a reload, because its busy state was cleared only while the design revision was the one the operation started from, and the import itself changes the revision. It is now cleared by identity.
- Tests: `src/studio/architect/importPreview.test.ts` (new, 8 tests; register it in `scripts/src-test-files.json`): the external DXF preview (holds, 6000 x 4000 extent, TEXT and POINT skipped, what it replaces, only the file's own drawing), the X-Ray DXF preview (the design it restores), previewing changes neither design, a circle's extent is its diameter, counts in words, the dialog and import wiring, the busy-state clear, and the sentence.

## Evidence

Headless Chromium, fresh context per viewport, real pointer and keyboard events (file chooser through the Import DXF label, button clicks, Escape), at 1280x800 and 834x1112, on the app's own dev server (port 8133, started and stopped by the harness). Journey `browser/i13-import-preview.mjs`, evidence `browser/i13-import-preview.json`. What the file holds and its extent are read by the harness from the fixture's own group codes; what the import replaces from the design record the app saved; "unchanged" means the saved design record is byte-identical.

Green, on code commit `09bccde0` with no uncommitted change to the source paths it exercises (the later `d86e0854` adds a test only): **28 checks, 10 captures, PASS at both viewports**, zero browser errors.

At each viewport, with the demonstration design open: Export DXF (a real click) to have an X-Ray DXF; Import the external DXF: the dialog shows the drawing, "This DXF becomes reference geometry, not walls or rooms. Extent 6,000 x 4,000 mm.", "4 lines 1 circle 1 arc", "Not imported: TEXT ... POINT ...", "It replaces the current design (5 walls, 3 openings, 1 slab, 1 roof). Undo remains available.", both choices inside the viewport, and nothing saved while it is open; Cancel change: the saved design byte-identical; Import the no-units DXF: "Error: DXF must declare millimetres, centimetres, metres, inches or feet ($INSUNITS).", no dialog, byte-identical; Import the external DXF again and press Escape: closed, byte-identical; Import the X-Ray DXF: "This DXF restores an X-Ray design. Extent 11,160 x 8,960 mm." with 1 level, 5 walls, 3 doors and windows, 1 slab, 1 roof, 2 room tags, 4 dimensions and nothing skipped; Cancel change: byte-identical; Import the external DXF and Confirm design change: the saved design is "Imported DXF reference geometry" with 0 walls, 4 lines, 1 circle and 1 arc, exactly what the preview said, and the CAD footer is usable again (no "Converting CAD...", Export DXF enabled).

Captures (`runs/<viewport>/`), each opened and read: `01` the external DXF preview; `02` after Cancel change, the demonstration design as it was; `03` the no-units refusal; `04` the X-Ray DXF preview; `05` after Confirm, the imported outline and the footer ready.

### Red runs

Each fails at BOTH viewports. Reproduce by applying the edit by hand, running the journey with `--expect-red --tag=<tag>`, then `git checkout` the file. `tests/breaks.mjs` applies each break, runs the guard and restores the file (`tests/breaks.json`).

| Tag | Break | What failed |
|---|---|---|
| `no-preview` | `ArchitectCadExchange.tsx` passes no preview | the dialog opens without a preview (the check waits 60 s for it) |
| `dialog-drops-detail` | `useDesignConfirmation.tsx` does not render the detail | the same: the dialog shows only its sentence |
| `saves-before-confirm` | the import is applied before the person confirms | nothing-is-saved-while-the-preview-is-open: the saved design already changed |
| `busy-after-import` | the busy state cleared only while the revision is unchanged (the code before `09bccde0`) | after Confirm the footer still shows "Converting CAD..." with the exports disabled |

Each red run keeps only `runs-red-<tag>/<viewport>/red-at-the-failed-check.png` (all eight opened: in `saves-before-confirm` the inspector behind the open dialog already reads "Imported DXF reference geometry") and `browser/i13-import-preview-red-<tag>.json`.

Unit breaks, against `importPreview.test.ts`: the empty project's section line drawn, circles counted as lines, the extent ignoring circle radii, no "replaces" sentence, counts not in words, the preview changing the current design, the busy-state clear, the dialog detail and the DWG notes listed as not imported. The first run left one green (the radius break: the fixture's circle lies inside its outline); a test with a circle alone was added (`d86e0854`) and the nine re-run: 9 of 9 red. With the four browser reds, 13 of 13.

### Regressions on this tip (`d86e0854`)

- I-14's journey (`ArchitectCadExchange.tsx` changed again): PASS, 34 checks (`tests/regression-I-14.json`; the I-14 package keeps its own evidence at `c34ff1db`).
- Q-07's harness (`proof/growth/2026-10-22-q07-cad-exports/browser/q07-cad-exports.mjs`, partial row, lists `ArchitectCadExchange.tsx`): FAILS, and not because of this branch: it expects the export log to say "the architectural design as DXF, DWG or IFC", and that sentence left the source in `1d2f3f20` (N-14, electrical handover exports), which is already on integration `9c388764` (`git grep` finds it nowhere in `src` there). Reported, not fixed (`tests/regression-Q-07.json`; the Q-07 package was put back as it was).

## Gates

Logs in `tests/`, each headed with the tip it ran on (`d86e0854`).

| Gate | Result |
|---|---|
| Source tests | the repo runner logic with the manifest plus this branch's three unregistered files (`conversionReport.test.ts`, `informationRequirements.test.ts`, `importPreview.test.ts`): 515 files, 5,076 tests, 5,075 pass, 0 fail, 1 skipped as before (`src-tests.log`) |
| `npx tsc --noEmit` | exit 0 (`tsc.log`) |
| `npm run build` | exit 0; 3,034 client modules transformed (`build.log`) |
| Planning suites (five files) | 34 of 34 (`planning.log`) |
| `node scripts/proof-expiry.mjs` and `--register` | no ticked row newly expired by this row; the five D rows expired by I-14 are re-run in that package (`proof-expiry.log`) |

## Proposed register wording (I-13 stays partial)

Remaining: Partial. The design's CAD import now shows, before anything is replaced, a drawn preview of what the file would bring: whether it restores an X-Ray design or becomes reference geometry, what it holds in words, its extent in millimetres, what was not imported and what of the current design it replaces. Cancel and Escape leave the saved design byte-identical, an invalid file is refused in words with no change, and Confirm imports exactly what was previewed; the CAD footer, which stayed busy with its exports disabled after a confirmed import, is usable again. Browser run at 1280x800 and 834x1112 with real input; red when the preview, the dialog's detail, the ordering (apply only after Confirm) or the busy fix is removed (`a1a231b1`, `09bccde0`, `proof/growth/2026-10-29-exchange-i13/README.md`). Already previewed before this change, not re-proved here: supplier price sheets, the materials CSV and takeoff backup, the material register backup, the project backup and the portable archive. Still open: the design backup Restore in the architectural workspace confirms with a sentence only (that file is held by the editor's lane); the electrical CSV boxes apply on their button with the pasted text as the only preview; a DWG import was not run (desktop app only).

## Limits

- DWG: the preview path is the same as DXF after conversion, but the desktop translator was not run.
- The preview draws the plan of every level of a restored design on top of each other; a multi-level design is not split by level.
- Design backup Restore (`ArchitectWorkspace.tsx`, claimed by w-editor) is unchanged: it still replaces the design after a one-sentence confirmation.

## Commits

- `a1a231b1` code and tests; `09bccde0` the busy-state fix, counts in words, the sentence; `d86e0854` the extent test.
- The proof commit that adds this package.
