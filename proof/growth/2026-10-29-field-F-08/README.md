# F-08 As-built redlines linked to the drawing register, an object on the plan and a mark drawn there (w-field, 2026-10-29)

Requirement: **F-08 Field markups and as-built capture** - Redline links to source and proposed changed object.

Before: partial (2026-10-24). Remaining was "Drawings, objects and positions are typed, not picked on a real sheet or model, and no
redline is drawn on a plan. The redline is a proposal: nothing approves or applies it." This package closes the first sentence for
redlines linked to the project's records. The register status is the chief's call; nothing here claims verified, and Jev review
is pending.

## What changed (branch `feature/field-f08-redlines`, on top of F-12 `ce67bcf4`, which the chief merged in wave 5)

- Code commit `6849c54d`:
  - `src/studio/industries/projectRecords.ts`: each drawing issue in the records now carries the objects recorded on that exact
    issue's plan in Measure (runs, gates, markers, traces, areas), read from the open workspace or the saved one whose document
    and file fingerprint match (`projectDrawingObjects`); each object has a key, kind, label, sheet and first point in the
    drawing's own page units. `IndustryDraftWorkbench.tsx` passes the project in; the panel reads no store.
  - `construction/asBuiltMarkup.ts`: a drawing the register holds with no confirmed current issue is passed as unconfirmed and a
    redline on it is reported (`current-revision-unconfirmed`), never guessed.
  - `construction/constructionForm.ts`: a redline may carry `sourceDocumentId` (the register issue), `targetEntityKey` (the object
    on that issue) and `markupEntityKey` (a marker or trace drawn there); older drafts open typed. A linked redline takes its
    drawing and revision from the register, its object from the issue, its "to" position from the mark's first point and, for a
    move, its "from" position from the object's first point. The register decides each drawing's current issue and its objects; a
    typed drawing with the same label is not used. A link no longer in the register and a mark no longer on the issue are each
    said. The result lists each linked redline in a sentence.
  - `ConstructionDraftPanel.tsx`: "Redline project drawing issue", then "Redline object on the drawing" and "Redline position
    mark", lists of what is recorded on that issue; the typed drawing, revision and x/y fields are replaced once linked.
    `ConstructionDraftResult.tsx`: a line per linked redline.
- Code commit `30b8467b`: the browser run showed a conflict sentence naming the run by its internal key ("all change object
  run:run-7a13..."); it now names it by its label ("Redlines R1, R2 all change Run 01"). Test written first.
- Code commit `12df50c8`: the first expected-red run showed a linked redline whose object had gone from the plan reported by its
  internal key, with a placeholder start position; it is now said in words before the check and no placeholder is used. Test
  written first.
- Tests: 7 new tests in the existing `construction/constructionAsBuiltForm.test.ts` (12 in the file). No new test file.

## Tests first and red

- Written before the code: `unit/constructionAsBuiltForm-red-before-fix.txt` (6 pass, 5 fail).
- The two later fixes, each red first: `unit/constructionAsBuiltForm-red-conflict-label.txt` (1 fail) and
  `unit/constructionAsBuiltForm-red-object-missing.txt` (1 fail).
- Breaking the fix on purpose (the current issue's recorded objects not passed to the check):
  `unit/constructionAsBuiltForm-red-fix-broken.txt` (3 fail). Restored: 12 of 12 (`unit/constructionAsBuiltForm-green.txt`).

## Browser journey (`browser/f08-redlines.mjs`)

Installed Chrome, headless, a fresh on-disk profile per run, desktop 1280x800 and tablet 834x1112. Pointer events on the drawing
(`page.mouse`, trusted); locator clicks, typing and native select choice for the forms. Dev server 127.0.0.1:8137 from this clone
at `12df50c8` (`srcChanges` empty). Fixture: two synthetic SVG issues of S-101 written by the script (a 400-unit scale bar marked
10 m and a 300 x 200 room), imported through the app's own import function.

1. Project > Source drawing register: S-101 "Ground floor services" P1, then P2 explicitly superseding P1; confirm both; set P2
   current (P2 Current, P1 Superseded).
2. "Review this issue in Measure" on P2: Measure opens with P2 active. Lock the scale from the scale bar (0.025 per unit), trace
   Run 01 along the top wall (7.50 m) and place a Marker inside the room where the wall was built. Both are recorded on P2.
3. Construction worksheet > As-built redlines: R1, project drawing issue "S-101 revision P2 (current) - Synthetic-S101-P2.svg",
   change Move, object "Run 01 (run, sheet 1)" from a list holding only what is on P2, position mark "Mark 01 (marker, sheet 1)".
   The typed drawing and x/y fields are gone.
4. Calculate: "1 redlines, 1 linked"; "Redline R1 on drawing S-101 revision P2 (Synthetic-S101-P2.svg), the current issue: moves
   Run 01 from (150, 120.1) to (300, 200.2), as marked by Mark 01."; no issues.
5. Add R2 removing Run 01. Calculate: both linked, and "Redlines R1, R2 all change Run 01. They are reported, not merged." No
   internal key, raw kind or JSON anywhere in the result.
6. Reload: the links are kept and the result is the same.

Result `browser/f08-redlines.json`: **PASS**, 7 checks and 5 captures at each size, 0 browser errors.

### Expected red

The same journey with the current issue's objects not passed to the check (`browser/f08-redlines-expected-red.json`, captures
under `runs-f08-redlines-expected-red/`): **FAIL** at step 4 on desktop, as it should: "1 redlines, 0 linked" and the run reported
as not in the drawing. (An earlier attempt at this red run did not apply the break because the line had moved; it was redone and
the evidence above is the redone run.)

### Captures (all read)

`runs/desktop-1280x800/` and `runs/tablet-834x1112/`: `01-measure-run-and-marker.png` (P2 in Measure, drawing lineage Current,
scale locked, Run 01 7.50 m on the top wall and the numbered marker inside the room), `02-redline-linked.png` (R1 with the issue,
Move, Run 01 and Mark 01 chosen), `03-r1-linked.png` (the move sentence, no issues), `04-conflict.png` (both redlines and the
conflict naming Run 01), `05-after-reload.png`. No overflow or clipped control seen at either size.

## Numbers checked by hand

- Scale: 400 units = 10 m, 0.025 m per unit. Run 01 spans x 150 to 450 = 300 units = 7.50 m, as the app shows.
- Positions are in the drawing's page units: the run starts at the wall corner (150, 120) and the marker sits at (300, 200); the
  desktop run reads (150, 120.1) and (300, 200.2), the tablet run (150, 120) and (300, 200): within a fifth of a unit of where the
  pointer was placed, from screen-to-page rounding.

## Gates

- On `12df50c8`: `node scripts/run-src-tests.mjs` 5094 tests, 5093 pass, 0 fail, 1 skipped; `npx tsc --noEmit` 0;
  `npm run build` 0; planning suites 34 pass, 0 fail.
- Integration `6344ffb9` (wave 5, F-02 ticked) was then merged into this branch (`cd1ef9e8`, no conflicts, no dependency change).
  On `cd1ef9e8`: run-src-tests 5159 tests, 5158 pass, 0 fail, 1 skipped; tsc 0; build 0; planning suites 34 pass, 0 fail.
- `node scripts/proof-expiry.mjs --register` on `cd1ef9e8`: 45 ticked rows, 44 current and 1 expired: **F-02**, because this
  branch changes `IndustryDraftWorkbench.tsx`, `ConstructionDraftPanel.tsx`, `ConstructionDraftResult.tsx` and
  `constructionForm.ts`, which F-02 lists. F-02's journey was re-run on `cd1ef9e8`: PASS, 9 checks at each size, 0 browser errors,
  `srcChanges` empty (`proof/growth/2026-10-29-field-F-02/browser/f02-rfi-register-at-cd1ef9e8.json`, captures under
  `proof/growth/2026-10-29-field-F-02/runs-f02-rfi-register-at-cd1ef9e8/`, result captures read). The F-08 journey was also re-run
  on `cd1ef9e8`: PASS, 7 checks at each size, 0 browser errors (`browser/f08-redlines-at-cd1ef9e8.json`).

## Limits (stated, not hidden)

- The redline is a proposal: nothing approves or applies it, and it never edits the drawing or the model.
- Positions are the first point of the object and of the mark, in the drawing's page units; a mark is a marker or trace drawn in
  Measure, not a cloud or a dedicated redline tool, and nothing is placed on the 3D model.
- Objects are what is recorded on the issue in Measure (runs, gates, marks); design-model objects are not offered.
- Typed redlines remain available and are matched exactly as typed.
- No standard is encoded, no qualified review has been done and Jev review is pending; no production, native or hardware claim.

## Proposed register wording (for the chief)

> - [ ] **F-08 Field markups and as-built capture** - Redline links to source and proposed changed object. State: partial
> (re-assessed 2026-10-29, w-field; Jev review pending). A redline is linked to an issue in the project's drawing register; the
> object it changes is chosen from what is recorded on that issue's plan in Measure (runs, gates, marks) and its position from a
> marker or trace drawn there, so a move runs from the object's first point to the mark in the drawing's own units. The register
> decides the current issue: a redline on a superseded issue, on a drawing with no confirmed current issue, on an object or mark no
> longer on the issue, or two redlines on one object are each reported in a sentence, never merged. Proved at desktop 1280x800 and
> tablet 834x1112 with real pointer events on the drawing in headless Chrome, 0 browser errors, 10 captures read, with a green run
> and an expected-red run. Remaining: the redline is a proposal that nothing approves or applies; marks are Measure markers or
> traces, not a dedicated redline or cloud tool, and nothing is placed on the 3D model. No standard is encoded, no qualified review
> has been done and Jev review is pending; no production, native or hardware claim. Code commit `cd1ef9e8`. Code:
> `src/studio/industries/construction/asBuiltMarkup.ts`; `src/studio/industries/projectRecords.ts`;
> `src/studio/industries/IndustryDraftWorkbench.tsx`; `src/studio/industries/construction/constructionForm.ts`;
> `src/studio/industries/construction/ConstructionDraftPanel.tsx`; `src/studio/industries/construction/ConstructionDraftResult.tsx`;
> `src/studio/industries/construction/constructionAsBuiltForm.test.ts`. Proof: `proof/growth/2026-10-29-field-F-08/README.md`.
