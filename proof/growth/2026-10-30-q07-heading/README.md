# Q-07: free dimensions "not measured" for an issue without the list; the inspector heading names a free dimension, a wall dimension and an arc

Rows: Q-07 (the issued-versus-model check, `src/studio/consistency.ts`, listed by no ticked row; partial row, stays partial) and C-12 (free dimensions; partial, stays partial); D-07 is re-run (its pin line is in `../2026-10-30-w-editor-reprove-D-07-c/README.md`).
Run date: 2026-10-30 (local). Code under test: `2b5a2b9b125d7121592dfb829079545e4f9d400e` on `feature/editor-q07-heading` (clone C:/repos/xray-engine-w-editor), based on the integration tip 9d7f6deb (wave 32). Source commit: 87c4b9f73; 2b5a2b9b1 changes a test only. Nothing under engine/python changed and nothing was installed.
Result: the new tests, written first, are red on the previous code and green; 15 deliberate breaks all turn a test red; the browser journey passes at desktop 1280x800 and tablet 834x1112 (32 checks, 0 browser errors) and fails against each of its 5 breaks; D-07 is re-run and passes.

## What was decided and done (the chief, 2026-10-30)

- Q-07: an issue that did not record the free-dimension list gets "not measured", never "added". `consistency.ts` skips the free-dimension collection for such an issue and adds one note (code `issue-free-dimensions-not-measured`, state note, so the panel does not count it as a difference): "Free dimensions were not measured: this issue did not record its free-dimension list." The note is made whenever the issue lacks the list and the model revision has moved on (also when nothing else changed, next to the "geometry is unchanged" note, and next to the difference when something else changed). An issue that recorded the list is measured exactly as before.
- Heading: `inspectorHeading.ts` (new) names a selected wall dimension "Dimension", a free dimension "Free dimension" and an arc "Arc"; `ArchitectInspector.tsx` uses it after the curve's heading and before the room's name, so each no longer reads "Design settings". They already had the revision and stable ID line and the delete button.
- New suite to register: `src/studio/architect/inspectorHeading.test.ts` (2 tests). The Q-07 test is in `issueSnapshots.test.ts` (registered at wave 29, now 15 tests).

## Evidence

- Red first: the Q-07 test failed on "expected agree, actual differ" and the heading test on the missing module before the code. Against the previous code (`tests/prior-code-check.mjs 9d7f6deb`, consistency.ts and ArchitectInspector.tsx put back, the new helper file kept) 2 of 17 tests go red (the Q-07 test and the wiring test) and 15 stay green (the helper's own test reads a file that is new); restored, 17 pass.
- Deliberate breaks (`tests/red-mutations.mjs`): 15 breaks of the consistency skip, the note (agree path, differ path, wording, code, state) and the helper (each kind, wrong names, nothing selected) and its use; all 15 turn a test red. A first run caught 14: the note being a difference instead of a note showed a test too weak and it was strengthened (the state is asserted). Output `tests/red-mutations.out.txt`.
- Browser journey `browser/q07.mjs` (helpers from the inspector-curves journey), headless Chrome at both sizes, real clicks and typing, temp folder inside the clone, source tree clean at the code commit, 32 checks, 0 browser errors, evidence `browser/q07.json`:
  - heading (9 checks each size): a drawn free dimension is selected and the inspector is headed Free dimension with the revision and stable ID line; a wall dimension picked from the Design objects list is headed Dimension; two reference lines and the fillet make an arc, picked from the list it is headed Arc; a wall keeps its own name; nothing selected reads Design settings.
  - consistency (7 checks each size): Rev A issued, its frozen design holds the empty list; a free dimension drawn since is added and nothing is called not measured; the list taken out of Rev A in the saved design and the page loaded again: Checks > Evidence and exports says free dimensions were not measured, in a note, and claims no difference; with a reference line drawn since the check differs on the line alone (0 elements changed, 1 added, 0 removed) and still carries the note; the saved design is unchanged by looking.
- The same journey against 5 breaks (`browser/q07.red.json`, `runs-red/`): the inspector not using the helper (3 of 9 checks fail), an arc not named (1 of 9), an issue without the list read as empty (3 of 7), the note not said when the check differs (1 of 7) and when it agrees (1 of 7); each at both sizes. A first red run showed the journey never reached the differ path with an issue lacking the list, so the line step was added.
- Gates (`tests/gates.txt`, `tests/run-log.txt`, `tests/gates/`): architect suites 657 pass; run-src-tests 5688 tests, 5687 pass, 0 fail, 1 skipped (the usual Python bridge test), the new suite added to the manifest (549 files) for the run and the manifest put back; tsc exit 0; build exit 0; planning suites 34 pass; proof-expiry exit 0. Not run: the Python suite (nothing under engine/python changed).
- Expiry (`tests/newly-expired.txt`, `newly-expired.mjs 9d7f6deb`): this branch newly expires exactly D-07 (ArchitectInspector.tsx), re-run in `../2026-10-30-w-editor-reprove-D-07-c/`. The partial rows Q-07 and C-12 were already stale.

## Captures

6 captures in `runs/desktop-1280x800/` and `runs/tablet-834x1112/` (`runs-red/` holds the red runs'); every one was opened and read at both sizes:
- 01-free-dimension-heading: a selected free dimension (the red dimension line above the building at desktop); the inspector is headed Free dimension, "Revision 1 - stable ID ..." under it, Clear selection, "Free dimension: 3000 mm between its two picked points.", the note that both points are fixed numbers, the offset field (650) and Delete selected element.
- 02-arc-heading: a selected arc (the red quarter-circle rounding the corner of two reference lines above the building; the status bar says "Selected: 1 curve"); the inspector is headed Arc with its radius 400, start angle -90, end angle 0 and centre; the Precision modify panel with the fillet radius 400 is open under the plan.
- 03-checks-not-measured: Checks > Evidence and exports, "Issued drawings and the model": "The latest issued drawing set still shows the model.", then the note "Free dimensions were not measured: this issue did not record its free-dimension list." and the usual "geometry is unchanged" note. The free dimension drawn since is not called added. (At desktop the page shows the proof inspector on the right.)

## Proposed register wording

Q-07 (stays partial): add "the issued-versus-model check says free dimensions were not measured, in a note, for an issue that did not record its free-dimension list, and never calls a free dimension drawn since added (proof/growth/2026-10-30-q07-heading/README.md)".
C-12 (stays partial): add "a selected free dimension, wall dimension and arc head the inspector by name instead of Design settings (same package)".
D-07: see the re-run README for the pin line.

## Limits (named, not hidden)

- The section's first line still reads "The latest issued drawing set still shows the model." when the only difference is one that could not be measured; the note under it says what was not measured. Changing that line is a wording decision for the chief.
- Every existing issue made before 2026-10-30 lacks the list when its design had no free dimensions, so for all of them the note now appears once the model revision has moved on.
- A selected section line, grid and other kinds not listed keep their existing headings; a multi-selection keeps "N objects selected".
- Headless development-browser proof on synthetic geometry. No production, native or hardware claim. Jev review is pending and nothing here claims approval. Raw tool output under `tests/gates/` is not ASCII-filtered, as in earlier packages.
