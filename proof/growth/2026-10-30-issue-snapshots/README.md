# Issue snapshots and the revision delta carry polylines, splines and the layer table

Rows: D-13 Batch printing and issue sets and D-15 Visual and vector revision delta (the open defect of 2026-10-30, found while delivering C-06); the issued-versus-model check of Q-07 (`src/studio/consistency.ts`, listed by no row).
Run date: 2026-10-30 (local). Code under test: `3177f625798645831d0f025a91108f5d1a0448bb` on `feature/editor-isolate-snapshots` (clone C:/repos/xray-engine-w-editor), based on the integration tip 7ffa125d3 (wave 28). Every source change of this package is in that commit: `issueHistory.ts`, `revisionDelta.ts`, `annotationDelta.ts`, `src/studio/consistency.ts` and the new suite `issueSnapshots.test.ts`.
Result: the tests, written first, went red on the previous code and are green; 35 deliberate breaks all turn a test red; the browser journey passes at desktop 1280x800 and tablet 834x1112 (44 checks, 0 browser errors) and fails against each of its 5 breaks; D-13 and D-15 are re-run with their harnesses unchanged and pass.

## The defect, and what the test showed

An issued drawing set froze the design without its polylines, splines or layer table (C-01, C-02 and C-06 added them in wave 28). The register note said a re-created earlier issue would omit the curves and show objects that were hidden when it was issued. Writing the test first showed it was worse: a snapshot copies each object's layer id but not the table, so for any design with an object on a layer other than General, re-creating an earlier issue and comparing two revisions threw "An object refers to a layer that is not in the design." (the red-first output with the failure messages is in `tests/prior-code-check.tap`). The issued-versus-model check had the same blind spot in another form: a polyline, a spline or a free dimension added after the issue read as "The latest issued drawing set still shows the model", and so did a layer shown or hidden since the issue.

## What changed

- `issueHistory.ts`: the frozen design keeps the polylines, the splines and the layer table when the design has them. They are absent when it has none (an empty list is not stored), so an issue of a plain design is exactly what it was.
- `revisionDelta.ts`: `extractProjectModel` (what a re-created issue and a comparison read) carries them, so the re-created sheet draws what the issued sheets drew and keeps hidden what they kept hidden. An issue whose objects are on layers but which kept no table (recorded after wave 28 and before this change) is refused with a sentence, "This issue was recorded before the drawing layers were kept with it ...", not shown as if every layer were visible. A wall, opening, slab or roof moved to another layer is reported as "Layer changed General -> Drafting" (the layers' names), not "modified".
- `annotationDelta.ts`: the drafting comparison now covers polylines and splines (added, removed and changed; an added or removed one is told in one line, "4 points, closed"; a long point list is counted, "points: 1 of 2000 points moved", not listed) and the drawing layers (a layer shown, hidden, locked, renamed, added or removed; "Existing: hidden -> shown"). A layer id on a reference line, circle, arc or curve is shown as the layer's name. A revision with no list of polylines or splines is read as having none (it could not have had them before wave 28); for every other kind a missing list is still never assumed empty.
- `src/studio/consistency.ts`: the issued-versus-model check compares polylines, splines and free dimensions with the model, and counts a layer that is shown or hidden differently from the issue ("1 layer is shown or hidden differently."), so it misses nothing a sheet prints from the objects and the layers. A new layer with nothing on it prints nothing and is not counted.
- Not changed: `ArchitectSheets.tsx` (the delta panel lists the annotation items generically, so the curves and layers appear there with no change to it), `RevisionOverlay.tsx`, `revisionClouding.ts`, `ArchitectInspector.tsx`.
- New suite to register: `src/studio/architect/issueSnapshots.test.ts` (10 tests).

## Evidence

- Red first (`tests/prior-code-check.mjs 7ffa125d3`): with the 4 existing source files this branch changed put back as the base has them, 9 of 10 tests go red and 1 stays green (the one that only guards a plain issue). Output: `tests/prior-code-check.out.txt`, `.json`, `.tap`.
- Deliberate breaks (`tests/red-mutations.mjs`): 35 breaks of what an issue freezes, how a re-created issue and a delta read it back, the delta's drafting comparison and the issued-versus-model check, each matching its target exactly once; 35 turn a test red, none is missed (the suites run: the new one and the existing issue, delta and export-log suites, 58 tests). Output: `tests/red-mutations.out.txt`, `.json`.
- Browser journey `browser/snapshots.mjs` (editor-lib.mjs of the C-06 package holds the helpers): headless Chrome at desktop 1280x800 and tablet 834x1112, real clicks and typing, each scenario in its own context from the loaded demonstration design. A layer Existing is made, a spline is drawn on it and Wall 2 is moved onto it, a closed polyline is drawn on General, Existing is hidden, the drawing set is issued from the Drawing sheets tab (review, confirm, a real download); then the live design moves on (Existing shown again, the polyline deleted). Result files `browser/snapshots.json` (green, 44 checks, 0 browser errors) and `browser/snapshots.red.json` (red), console output beside them.
  - recreate (11 and 11 checks): the saved issue holds the polyline, the spline and the layer table with Existing hidden; the earlier issue opens from the revision history (Inspect layout) with no error; the sheet it draws has the polyline (which the live design no longer has) and not the spline or Wall 2 and its dimensions; its other walls are drawn; the live design's sheet has Wall 2 and the spline and no polyline; opening and returning changed nothing in the saved issue.
  - delta (11 and 11 checks): the Revision Delta panel, issue against the current design, says "Drafting annotations (+0 / -1 / 1 changes)" and lists "Polyline - removed: 4 points, closed" and "Layer - changed: Existing: hidden -> shown"; nothing is called unavailable, the unchanged spline is not listed, the panel's summary says "2 annotation changes" and no error is shown.

| Scenario | The break it is run against | Checks failed |
|---|---|---|
| recreate | the issue does not keep the polylines | 2 of 11 (desktop), 2 of 11 (tablet) |
| recreate | the issue does not keep the layer table | 5 of 10 (desktop), 5 of 10 (tablet) |
| recreate | a re-created issue shows every layer | 1 of 11 (desktop), 1 of 11 (tablet) |
| delta | the delta does not compare polylines | 3 of 11 (desktop), 3 of 11 (tablet) |
| delta | the delta does not report a layer shown or hidden | 3 of 11 (desktop), 3 of 11 (tablet) |

- Re-runs, harnesses unchanged: D-13 (`../2026-10-30-w-editor-reprove-D-13/README.md`) and D-15 (`../2026-10-30-w-editor-reprove-D-15/README.md`), both PASS at both sizes with the evidence equal to the previous run's, recorded at `3177f6257`.
- Gates: `tests/gates.txt`, `tests/run-log.txt`, `tests/gates/`.

## Captures

6 captures in `runs/desktop-1280x800/` and `runs/tablet-834x1112/` (`runs-red/` holds the red run's); every one was opened and read at both sizes:
- 01-issued-sheet-recreated: the earlier issue (Rev A, "For tender") opened from the revision history. The sheet it draws has the closed polyline in the studio (upper left), no spline, and no Wall 2 or its 6000 dimension (the right-hand side shows only the dashed grid line), although the live design has since deleted the polyline and shown the layer. The tablet capture also shows the "Historical issue" banner and the "Return to live design" button (the desktop capture is scrolled below them).
- 02-live-sheet: the live design's sheet after returning to it: Wall 2 and its 6000 dimension are drawn, the spline is a wavy line through the studio (it was drawn with free-angle tracking so that it curves) and there is no polyline.
- 03-delta-annotations: the Revision Delta panel, the issue against the current design: the sheet and geometry cards read +0 / -0 / 0, "Drafting annotations (+0 / -1 / 1 changes)" lists "Polyline - removed: 4 points, closed" and "Layer - changed: Existing: hidden -> shown", and the quantity variance table is unchanged (a polyline and a spline do not enter the takeoff: net area 230.79 m2 on both sides).

## Proposed register wording

D-13: remove the open defect of 2026-10-30 and add: "Re-run 2026-10-30 (w-editor): an issue now also freezes the design's polylines, splines and layer table (absent when it has none), so a re-created earlier issue draws what the issued sheets drew and keeps hidden what they kept hidden; an issue recorded with layered objects but no layer table is refused with a sentence. PASS at desktop 1280x800 and tablet 834x1112 with the harness unchanged. Code commit `3177f625798645831d0f025a91108f5d1a0448bb`. Code: `src/studio/architect/issueSet.ts`; `src/studio/architect/issuedDrawingPdf.ts`; `src/studio/architect/issueHistory.ts`; `src/studio/architect/ArchitectSheets.tsx`. Re-proof: `proof/growth/2026-10-30-w-editor-reprove-D-13/README.md`. New behaviour: `proof/growth/2026-10-30-issue-snapshots/README.md`."
D-15: remove the open defect of 2026-10-30 and add: "Re-run 2026-10-30 (w-editor): the revision delta now also reports the polylines and splines added, removed and changed and a layer shown, hidden, locked, renamed, added or removed, under the drafting annotations, and names a layer change on a wall, opening, slab or roof; a re-created issue reads the issue's polylines, splines and layers. PASS at desktop 1280x800 and tablet 834x1112 with the harness unchanged. Code commit `3177f625798645831d0f025a91108f5d1a0448bb`. Code: `src/studio/architect/revisionDelta.ts`; `src/studio/architect/revisionDeltaIssues.test.ts`; `src/studio/architect/ArchitectSheets.tsx`; `src/studio/architect/RevisionOverlay.tsx`; `src/studio/architect/revisionClouding.ts`. Re-proof: `proof/growth/2026-10-30-w-editor-reprove-D-15/README.md`. New behaviour: `proof/growth/2026-10-30-issue-snapshots/README.md`."
Q-07 (the issued-versus-model check, `src/studio/consistency.ts`, listed by no row): add "the issued-versus-model check compares polylines, splines and free dimensions and counts a layer shown or hidden differently from the issue (proof/growth/2026-10-30-issue-snapshots/README.md)".

## Limits (named, not hidden)

- An issue recorded between wave 28's merge and this change on a design with polylines or splines but no object on a layer has no record of them and no sign that it should: it is re-created without them. One with objects on layers is refused with a sentence. Issues made before wave 28 (every one in use) could not have had either.
- Free dimensions are compared in the issued-versus-model check but are not listed in the revision delta: the delta's drafting comparison has no free-dimension kind, and its rule is that a missing historical list is never assumed empty while a snapshot stores free dimensions only when some were drawn. A delta that must list them needs its own decision on that rule.
- The issued-versus-model check still compares objects, quantities and layer visibility only; a plot style, the section line, the notes and the title block changed since the issue are not counted.
- The revision clouds and the plan overlay draw walls, openings, slabs and roofs only (as before); a changed polyline, spline or layer is listed under the drafting annotations but not clouded. RevisionOverlay.tsx is also listed by D-10, so changing it would expire D-10.
- A layer locked or unlocked between two issues is listed in the delta although it prints nothing different.
- The coordinate systems of C-05 are not part of an issue (no sheet prints them), so a re-created issue has none.
- Headless development-browser proof on the loaded demonstration design (synthetic); no production, native or hardware claim. Jev review is pending and nothing here claims approval.

## Newly expired rows

`tests/newly-expired.txt` (`tests/newly-expired.mjs 7ffa125d3`):
    expired at the branch tip: 2 rows; already expired at 7ffa125d3: 0; newly expired by this branch: 2
    NEW  D-13  pinned 07a71cc8, changed since: src/studio/architect/issueHistory.ts
    NEW  D-15  pinned c34ff1db, changed since: src/studio/architect/revisionDelta.ts
Both are re-run here (the two packages above) with their harnesses unchanged; the chief re-pins. `consistency.ts`, `annotationDelta.ts`, `issuedDrawing.ts` and the new files are listed by no ticked row.
