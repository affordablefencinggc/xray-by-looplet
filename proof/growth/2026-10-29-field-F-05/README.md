# F-05 Punch tasks located on the drawing and closed with a stored photo; F-04 report attachments from stored photos (w-field, 2026-10-29)

Requirements:

- **F-05 Tasks and punch lists** - Assigned location-based defect closes only with recorded evidence. Before: partial
  (2026-10-24); remaining "The location is a typed area and an optional plan point in the user's own units, not a point picked on a
  real sheet, and evidence is a typed fingerprint, not a stored photo. Closure is a recorded claim: nothing checks the evidence shows
  the defect is fixed."
- **F-04 Daily site reports** - Labour, plant, weather and work records retain author and attachments. Before: partial
  (2026-10-24); remaining "Attachments are typed entries with fingerprints: no photo or file is stored or opened and no capture
  context is read from a device. Weather is whatever the author types, never fetched."

This package closes the location and stored-photo parts of F-05 and the stored-attachment part of F-04. The register status is the
chief's call; nothing here claims verified, and Jev review is pending.

## What changed (code commit `5a9029f0`, branch `feature/field-f05-f04-photos`, on top of F-08 `0ff29ea6`)

- `src/studio/industries/projectRecords.ts`: the records now include the photos stored in the project (Checks > Evidence &
  exports): id, file name, SHA-256 of the original bytes, the capture time recorded with the photo (or none), when it was added and
  its caption. `IndustryDraftWorkbench.tsx` passes them in; the panel reads no store.
- `construction/constructionForm.ts`:
  - F-05: a punch task may carry `sourceDocumentId` and `markupEntityKey`, a mark drawn on a drawing issue in the project's
    register; its plan point is then the mark's first point in the drawing's units. A task on an issue that is not current, a mark
    no longer on the issue and an issue no longer in the register are each said. A closing evidence item may carry `photoId`: its
    fingerprint and name come from the stored photo; its capture time is the one typed (with its zone) or, if none is typed, the
    time recorded with the photo. A photo no longer in the project is said and the fingerprint stored when it was chosen is kept.
  - F-04: a report attachment may carry `photoId` with the same rules (file name and fingerprint from the stored photo). The
    report's own rule (an attachment captured on another day than the report, by the date as written) applies to it unchanged.
  - All new fields default to empty: older drafts open typed.
- `constructionIssueText.ts`: sentences for `punch-revision-missing`, `punch-mark-missing`, `punch-location-superseded`,
  `evidence-photo-missing` and `attachment-photo-missing`.
- `ConstructionDraftPanel.tsx`: "Task drawing issue" and "Task location mark" (the typed plan x/y are replaced once located);
  "Evidence stored photo" and "Attachment stored photo" (the typed fingerprint and file name are replaced by "Stored photo NAME,
  fingerprint ..., kept in this project"). `ConstructionDraftResult.tsx`: a line for each located task and each stored photo used.
- Tests: 5 new in the existing `constructionPunchForm.test.ts` (13 in the file), 4 new in the existing `constructionDsrForm.test.ts`
  (10 in the file); one assertion in `constructionForm.test.ts` updated for the new `photos` field. No new test file.

## Tests first and red

- Written before the code: `unit/constructionPunchForm-red-before-fix.txt` (8 pass, 5 fail) and
  `unit/constructionDsrForm-red-before-fix.txt` (6 pass, 4 fail).
- Breaking the fix on purpose (the evidence photo lookup emptied): `unit/constructionPunchForm-red-fix-broken.txt` (2 fail).
  Restored: 13 of 13 and 10 of 10 (`unit/*-green.txt`).

## Browser journey (`browser/f05-f04-photos.mjs`)

Installed Chrome, headless, a fresh on-disk profile per run, desktop 1280x800 and tablet 834x1112. Pointer events on the drawing
(`page.mouse`, trusted); locator clicks, typing, native select choice and the photo file chooser. Dev server 127.0.0.1:8137 from
this clone at `5a9029f0` (`srcChanges` empty). Fixture: a synthetic SVG plan written by the script and imported through the app's
own import function, and a synthetic 1 x 1 PNG (`Synthetic-door-fixed.png`, 70 bytes, SHA-256 `c414cd0e204de974...`) added
through the app's photo file picker.

1. Project: register the plan as A-201 "Level 1 plan" P1 and confirm it (Current). "Review this issue in Measure", lock the scale,
   place a Marker in the room where the defect is (Mark 01, recorded on A-201 P1).
2. Checks > Evidence & exports: add the PNG with "Choose site evidence photos". The stored photo's SHA-256 equals the SHA-256 of
   the bytes, computed by the harness.
3. Construction worksheet > Punch list (as of 2026-10-22): task T9 "Fix door", Level 1, assigned to Sam; "Task drawing issue" =
   A-201 P1, "Task location mark" = Mark 01; closed by Foreman at 2026-10-20T15:00:00+10:00. Evidence 1 for T9: "Evidence stored
   photo" = Synthetic-door-fixed.png (the name fills in and the fingerprint field is replaced), author Foreman, captured
   2026-10-20T14:50:00+10:00.
4. Daily site reports: DSR-1, SITE-A, 2026-10-20, Foreman (Site supervisor), work record "Rehang door D1", Attachment 1 = the
   same stored photo, author Foreman, captured 2026-10-20T14:50:00+10:00.
5. Calculate. Punch list: "0 open, 0 in progress, 1 closed"; "Task T9 is on drawing A-201 revision P1 (Synthetic-L1-Plan.svg) at
   (260, 240.2), as marked by Mark 01."; "Task T9 was closed with stored photo Synthetic-door-fixed.png (fingerprint
   c414cd0e204d...), captured 2026-10-20T14:50:00+10:00."; no issues. Daily site reports: DSR-1 with 1 attachment, "Report DSR-1:
   stored photo Synthetic-door-fixed.png (fingerprint c414cd0e204d...), captured 2026-10-20T14:50:00+10:00."; no issues.
6. Remove the photo under Checks > Evidence & exports. With nothing retyped, Calculate: "Task T9's evidence photo
   Synthetic-door-fixed.png is no longer in the project, so the fingerprint stored when it was chosen is kept instead." and
   "Report DSR-1's attachment Synthetic-door-fixed.png is no longer in the project, so the details stored when it was chosen are
   kept instead."
7. Reload: the location and the result are the same.

Result `browser/f05-f04-photos.json`: **PASS**, 6 checks and 7 captures at each size, 0 browser errors.

### Expected red

The same journey with the evidence photo lookup emptied (`browser/f05-f04-photos-expected-red.json`, captures under
`runs-f05-f04-photos-expected-red/`): **FAIL** at step 5 on desktop, as it should: the stored photo was reported as no longer in
the project while it was there. (The red run stops at its first failure.)

### Captures (all read)

`runs/desktop-1280x800/` and `runs/tablet-834x1112/`: `01-defect-marked.png` (A-201 P1 in Measure, scale locked, the numbered
marker in the room), `02-photo-stored.png` (Inspection photos: the PNG with its SHA-256), `03-task-and-evidence.png` (Evidence 1
with the stored photo and "Stored photo ..., kept in this project"), `04-punch-result.png`, `05-dsr-result.png`,
`06-photo-removed.png` (the missing-photo sentence), `07-after-reload.png`. The first capture of `02` scrolled the whole window
and showed blank space under the app; the harness now scrolls only the panel's own container and the captures were read again.
No overflow or clipped control of this work seen at either size.

Seen in passing, not part of this lane: on desktop the Inspection photos card's full SHA-256 line runs past the card edge
(`02-photo-stored.png`, desktop). Reported for whoever owns `PhotoEvidencePanel.tsx`.

## Numbers checked by hand

- The photo's SHA-256 shown (c414cd0e204d...) is the SHA-256 of the 70 PNG bytes the harness wrote (full value in the evidence
  JSON, `fixture.photo.sha256`).
- Mark 01 at (260, 240.2) is where the pointer was placed (260, 240) in the drawing's units, within a fifth of a unit.
- Counts: one task, closed: 0 open, 0 in progress, 1 closed.

## Gates on `5a9029f0`

- `node scripts/run-src-tests.mjs`: 5168 tests, 5167 pass, 0 fail, 1 skipped.
- `npx tsc --noEmit`: exit 0. `npm run build`: exit 0.
- Planning suites (assessment, audit-crosswalk, audit-reference-lock, evidence-paths, industry-work coordination): 34 pass, 0 fail.
- `node scripts/proof-expiry.mjs --register`: 45 ticked rows, 44 current and 1 expired: **F-02** (this branch changes
  `IndustryDraftWorkbench.tsx`, `ConstructionDraftPanel.tsx`, `ConstructionDraftResult.tsx` and `constructionForm.test.ts`, which it
  lists). F-02's journey was re-run on `5a9029f0`: PASS, 9 checks at each size, 0 browser errors, `srcChanges` empty
  (`proof/growth/2026-10-29-field-F-02/browser/f02-rfi-register-at-5a9029f0.json`, captures under
  `proof/growth/2026-10-29-field-F-02/runs-f02-rfi-register-at-5a9029f0/`, result captures read). This supersedes the `cd1ef9e8`
  re-pin given with F-08 when both branches are merged.

## Limits (stated, not hidden)

- Closure is still a recorded claim: nothing checks that the photo shows the defect fixed. Who closed a task and who approved a
  report are typed names (no sign-in).
- A photo's own capture time is used as recorded with it (stored in UTC when present); a typed time with its zone takes precedence,
  because the report's date rule compares dates as written.
- No geolocation is read from a photo or a device; weather is still typed, never fetched.
- No standard is encoded, no qualified review has been done and Jev review is pending; no production, native or hardware claim.

## Proposed register wording (for the chief)

> - [ ] **F-05 Tasks and punch lists** - Assigned location-based defect closes only with recorded evidence. State: partial
> (re-assessed 2026-10-29, w-field; Jev review pending). [The 2026-10-24 text stays, plus:] A task is located by a mark drawn on one
> of the project's drawing issues in Measure (the plan point is the mark, in the drawing's units, and a task on an issue that is not
> current is reported), and its closing evidence can be a photo stored in the project, read by its SHA-256 and name; a photo no
> longer in the project is reported and the stored fingerprint kept. Proved at desktop 1280x800 and tablet 834x1112 with real
> pointer events and the photo file picker in headless Chrome, 0 browser errors, 14 captures read, with a green run and an
> expected-red run. Remaining: closure is a recorded claim and nothing checks the photo shows the defect fixed; names are typed (no
> sign-in). No standard is encoded, no qualified review has been done and Jev review is pending; no production, native or hardware
> claim. Code commit `5a9029f0`. Code: `src/studio/industries/construction/punchList.ts`;
> `src/studio/industries/construction/constructionForm.ts`; `src/studio/industries/construction/ConstructionDraftPanel.tsx`;
> `src/studio/industries/construction/ConstructionDraftResult.tsx`; `src/studio/industries/projectRecords.ts`;
> `src/studio/industries/construction/constructionPunchForm.test.ts`. Proof: `proof/growth/2026-10-29-field-F-05/README.md`.

> - [ ] **F-04 Daily site reports** - Labour, plant, weather and work records retain author and attachments. State: partial
> (re-assessed 2026-10-29, w-field; Jev review pending). [The 2026-10-24 text stays, plus:] An attachment can be a photo stored in
> the project, read by its SHA-256, file name and recorded capture time; a photo no longer in the project is reported and the stored
> details kept. Remaining: no capture context (location, device) is read; weather is typed, never fetched; the author is a typed
> name. No standard is encoded, no qualified review has been done and Jev review is pending; no production, native or hardware
> claim. Code commit `5a9029f0`. Code: `src/studio/industries/construction/dailySiteReport.ts`;
> `src/studio/industries/construction/constructionForm.ts`; `src/studio/industries/construction/ConstructionDraftPanel.tsx`;
> `src/studio/industries/construction/ConstructionDraftResult.tsx`; `src/studio/industries/projectRecords.ts`;
> `src/studio/industries/construction/constructionDsrForm.test.ts`. Proof: `proof/growth/2026-10-29-field-F-05/README.md`.

## Chief points 1 and 2 (2026-10-29): a stored photo counts only on verified bytes; a removed photo proves nothing

The behaviour in step 6 above changed in `d3cb9d5b` on `feature/field-photo-bytes`. A photo chosen as T9's evidence or as DSR-1's
attachment now counts only while it is in the project and this device holds its bytes, verified against its fingerprint (as
review finding 6 did for observations). A removed photo is not counted: T9, left with no evidence that counts, is counted open
("Task T9 is marked closed, but none of its evidence counts, so it is counted as open."), and DSR-1 counts 0 attachments. The
proof, with a corrupt-bytes fault and an expected red, is `proof/growth/2026-10-29-field-photo-bytes/README.md`.

Step 6 of `browser/f05-f04-photos.mjs` was updated to the new sentences and counts; the runs pinned to `5a9029f0` above recorded
the earlier sentences. The updated journey was run on `e0e05f81`: **PASS** at desktop 1280x800 and tablet 834x1112, 0 browser
errors, `srcChanges` empty (`browser/f05-f04-photos-at-e0e05f81.json`, captures under `runs-f05-f04-photos-at-e0e05f81/`; desktop
`06-photo-removed.png` read).

Proposed wording, if the chief applies the rows above: for F-05 replace "a photo no longer in the project is reported and the
stored fingerprint kept" with "a photo counts only while it is in the project and this device holds its verified bytes; a photo
removed or not verified is reported and not counted, and a task left with no evidence that counts is counted open". For F-04
replace "a photo no longer in the project is reported and the stored details kept" with "a photo counts only while it is in the
project and this device holds its verified bytes; one removed or not verified is reported and not counted as an attachment".
Code commits `d3cb9d5b` and `78a70f76`; add `proof/growth/2026-10-29-field-photo-bytes/README.md` to the proof.
