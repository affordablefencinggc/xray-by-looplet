# Stored photos count only on verified bytes; a removed photo proves nothing (w-field, 2026-10-29)

Follow-up to `proof/growth/2026-10-29-field-review-fixes/README.md` (Codex review finding 6). The chief's answers to the three
points raised there:
1. "F-05 punch-list evidence photos and F-04 DSR attachment photos get the same treatment: verified bytes, not the listed hash."
2. "A photo removed from the project must not close an observation; treat it like a missing photo, with its own sentence.
   Evidence that no longer exists proves nothing."
3. "Copies issued before the fix fail closed. Say so in the README limits." This is now stated in the review-fixes README's limits.

Branch `feature/field-photo-bytes`, from `ec6869a4` (the review fixes). Code commits `d3cb9d5b` (the rule, the sentences and the
tests) and `78a70f76` (the result notes). Merged with integration `3d714f1b` (wave 13a) at `e0e05f81`, where every run and gate
below was made. F-04, F-05 and F-11 are partial rows: the register status is the chief's call, and nothing here claims verified.
Jev review is pending.

## The change

One rule now holds for every photo chosen from the project's stored photos (Checks > Evidence & exports): it counts only while it is
still in the project and this device holds its bytes, verified against its fingerprint when the project opened. A photo removed from
the project, or listed with bytes that are missing, changed, unreadable or not yet checked, proves nothing. Neither the fingerprint
stored when it was chosen nor the one listed in the project's records is used in its place.

`src/studio/industries/construction/constructionForm.ts`:
- `linkedPhoto(records, photoId)` gives one of: none chosen, gone from the project, listed without verified bytes (with the reason),
  or held. A record without a `bytes` field comes from a caller that did not check; every record built by
  `industryProjectRecordsFrom`, which is the worksheet's only source, says.
- F-11 (point 2): an observation whose chosen photo is gone is not closed. `observation-photo-missing` keeps its kind and now reads
  "Observation O1's closing photo is no longer in the project, so the observation is not closed." Before, the stored fingerprint
  closed it.
- F-05 (point 1): an evidence item whose photo is gone or not verified is not counted (`evidence-photo-missing`,
  `evidence-photo-unverified`). A task marked closed with no evidence left that counts is counted as open, and
  `closed-task-without-counted-evidence` says so: "Task T9 is marked closed, but none of its evidence counts, so it is counted as
  open." Typed evidence beside it still counts, and then the task stays closed.
- F-04 (point 1): an attachment whose photo is gone or not verified is not counted (`attachment-photo-missing`,
  `attachment-photo-unverified`), so the report's attachment count leaves it out. Typed attachments beside it still count.

`src/studio/industries/construction/constructionIssueText.ts`: the new and changed sentences. The reasons use the words already
used for observations (finding 6): "is not in this device's storage", "no longer matches the fingerprint recorded with it", "could
not be read back and checked on this device", "has not yet been checked on this device".

## Tests

- `constructionSafetyForm.test.ts`: the F-11 removed-photo test now expects the observation to stay open, no closing photo listed,
  and the new sentence.
- `constructionPunchForm.test.ts`: the F-05 removed-photo test now expects the task counted open, no photo listed and the new
  sentences. A new test covers verified bytes (closed as before), each of the four unverified reasons (counted open, no photo
  listed, the issue and its sentence), and typed evidence beside an unverified photo (still closed).
- `constructionDsrForm.test.ts`: the F-04 removed-photo test now expects 0 attachments counted and the new sentence. A new test
  covers verified bytes (1 attachment), each of the four reasons (0 attachments, no photo listed, the issue and its sentence), and
  a typed attachment beside an unverified photo (1 attachment).
- Each test asserts the behaviour before the sentence, so the red run shows the behaviour that was wrong.
- Red against the `ec6869a4` code (`unit/red-on-ec6869a4.log`): 5 of 38 fail. T9 is still closed (`closed: 1`), the DSR still
  lists the unverified photo, DSR-1 still counts the removed photo (`1 !== 0`), and O1 is not reported as open.
- Breaks (`unit/break-a.log`, `unit/break-b.log`):
  - a: a listed photo counts whatever this device holds. The two point 1 tests and the finding 6 observation test go red.
  - b: a removed photo closes the observation again. The F-11 removed-photo test goes red.
- Green: `unit/green.log`, 38 of 38.

## Browser

`browser/photo-bytes.mjs`, headless Chromium at desktop 1280x800 and tablet 834x1112, a fresh context each, real pointer events,
typing, native select choices, the photo file chooser and the app's own Remove button. Built from the F-05 journey and the finding
6 journey. Each expectation is recorded as a check, pass or fail, and the run fails at the end if any failed. This way a run on the
code before the fix lists every expectation it misses.

1. A plain synthetic drawing is imported. `Synthetic-door-fixed.png` (a 1 x 1 synthetic PNG) is added under Checks > Evidence &
   exports. Its stored fingerprint is checked against the SHA-256 of the bytes chosen.
2. In the construction worksheet:
   - T9 "Fix door" is closed by Foreman with Evidence 1 = the stored photo;
   - DSR-1 has a work record and Attachment 1 = the stored photo;
   - O1 is high severity, closed by Supervisor with the stored photo.

   Calculate: "0 open, 0 in progress, 1 closed" with the photo line; DSR-1 counts 1 attachment with the photo line; "0 open and 1
   closed observations"; nothing reported.
3. Fault injection, which is not the behaviour under test: one byte inside the photo's image data is flipped in IndexedDB. The row
   stays a well-formed PNG, and the project keeps its listed fingerprint. Reload.
   - The app's own photo check reports corrupt.
   - "1 open, 0 in progress, 0 closed", with:
     - "Task T9's evidence photo Synthetic-door-fixed.png no longer matches the fingerprint recorded with it, so it is not counted
       as evidence."
     - "Task T9 is marked closed, but none of its evidence counts, so it is counted as open."
   - DSR-1 counts 0 attachments: "Report DSR-1's attachment Synthetic-door-fixed.png no longer matches the fingerprint recorded
     with it, so it is not counted as an attachment."
   - O1 is not closed (finding 6, as before).
4. The photo is removed with Remove Synthetic-door-fixed.png; nothing in the worksheet is retyped. Calculate:
   - "Task T9's evidence photo Synthetic-door-fixed.png is no longer in the project, so it is not counted as evidence." T9 is
     counted open.
   - "Report DSR-1's attachment Synthetic-door-fixed.png is no longer in the project, so it is not counted as an attachment." 0
     attachments.
   - "Observation O1's closing photo is no longer in the project, so the observation is not closed."
   - "1 open and 0 closed observations" and "Observation O1 is high severity and still open."
5. Reload: the same.

Each section's note now states the rule too, and the journey checks the three notes. For example, the punch list's: "A photo
counts only while it is still in the project and this device holds its bytes, checked against its fingerprint; a task marked
closed with no evidence that counts is counted as open."

Runs, all on `e0e05f81`: this branch merged with integration `3d714f1b` (wave 13a), which did not change any construction file.
- Green: `browser/photo-bytes.json`. **PASS**, 38 of 38 checks at each size, 9 captures each, 0 browser errors, `srcChanges`
  empty (`runs-photo-bytes/`).
- Expected red: `browser/photo-bytes-before-fix.json`. The three files this branch changes (`constructionForm.ts`,
  `constructionIssueText.ts`, `ConstructionDraftResult.tsx`) were put back as integration `3d714f1b` has them; they are
  byte-identical to `ec6869a4`. **FAIL**: 12 of 38 checks pass at each size and 26 fail, the same 26 at both sizes:
  - the three notes;
  - after the bytes changed, T9 is still closed with the photo line, and DSR-1 still counts the photo with its listed
    fingerprint;
  - after the photo is removed, and after a reload, T9 is still closed, DSR-1 counts 1 attachment, and O1 is closed ("0 open and 1
    closed observations", with "the fingerprint stored when it was chosen is kept instead").

  What passes there is what finding 6 already fixed: the photo check reports corrupt, and O1 is not closed on changed bytes.

Captures read:
- green desktop: 01 intact punch list, 02 intact daily reports, 03 and 04 after the bytes changed, 05 safety after the change, 08
  safety after removal;
- green tablet: 04 daily reports after the change, 06 punch list after removal, 08 safety after removal, 09 after reload;
- expected red desktop: 08, where O1 reads "0 open and 1 closed", DSR-1 counts 1 attachment and T9 is closed after the photo was
  removed.

## Re-runs on the tip

All on `e0e05f81`, unchanged unless said, headless at desktop 1280x800 and tablet 834x1112, 0 browser errors, `srcChanges` empty:
- the finding 6 journey (`proof/growth/2026-10-29-field-review-fixes/browser/f06-f11-file-bytes-at-e0e05f81.json`): **PASS**, 4
  checks at each size;
- F-05 (`.../field-F-05/browser/f05-f04-photos-at-e0e05f81.json`): **PASS**, 6 checks at each size. Step 6 of this journey asserted
  the old removed-photo sentences, so it was updated to the new sentences and counts (T9 counted open, DSR-1 0 attachments). Desktop
  `06-photo-removed.png` read.
- F-11 (`.../field-F-11/browser/f11-permit-records-at-e0e05f81.json`): **PASS**, 5 checks at each size. Desktop `03-confirmed.png`
  read, with the new note.
- F-02 (`.../field-F-02/browser/f02-rfi-register-at-e0e05f81.json`): **PASS**, 9 checks at each size. F-02 is verified, and this
  branch changes two files it lists; see its README for the re-pin text. Tablet `05-result-superseded.png` read.
- F-14 (`.../field-F-14/browser/f14-field-copies-at-e0e05f81.json`): **PASS**, 7 checks at each size.
- F-06 (`.../field-F-06/browser/f06-release-records-at-e0e05f81.json`): **PASS**, 5 checks at each size.

## Gates on `e0e05f81` (`gates/`)

- `node scripts/run-src-tests.mjs`: 5426 tests, 5425 pass, 0 fail, 1 skipped, in 14 batches.
- `npx tsc --noEmit`: exit 0. `npm run build`: exit 0.
- Planning suites (assessment, audit-crosswalk, audit-reference-lock, evidence-paths, industry-work coordination): 34 pass, 0 fail.
- `node scripts/proof-expiry.mjs --register`: 19 of 19 verified rows are current. Of the 48 ticked rows outside the pricing
  package, 1 is expired: F-02, because `constructionForm.ts` and `ConstructionDraftResult.tsx` changed. It was re-run on the tip
  (above).

## Proposed register additions (for the chief)

F-04, F-05 and F-11 are partial. Their packages' READMEs now end with a section for this change and the replacement wording (F-05's
README holds F-04's too). In short:
- F-04: "a photo counts only while it is in the project and this device holds its verified bytes; one removed or not verified is
  reported and not counted as an attachment".
- F-05: "a photo counts only while it is in the project and this device holds its verified bytes; a photo removed or not verified
  is reported and not counted, and a task left with no evidence that counts is counted open".
- F-11: "a photo no longer in the project, or one whose bytes this device does not hold verified, is said and the observation is
  not closed".

Code commits `d3cb9d5b` (rule, sentences, tests) and `78a70f76` (notes). Code: `src/studio/industries/construction/constructionForm.ts`;
`src/studio/industries/construction/constructionIssueText.ts`; `src/studio/industries/construction/ConstructionDraftResult.tsx`;
`src/studio/industries/construction/constructionPunchForm.test.ts`; `src/studio/industries/construction/constructionDsrForm.test.ts`;
`src/studio/industries/construction/constructionSafetyForm.test.ts`. Proof: this README.

## Limits

- The bytes are checked when the project opens (finding 6). A photo whose bytes are lost while the project is open counts until
  the next open.
- A task marked closed whose evidence all fails is counted as open, not in progress. The worksheet row still says closed, so the
  person can see what was claimed and the sentence says why it does not count.
- The browser run injects the fault by writing to IndexedDB from the page, as a stand-in for a lost or altered file on a real device.
- Nothing checks that a photo shows the defect fixed or the hazard made safe; closure is still a recorded claim.
- Headless Chromium on a development server. No production, native or hardware claim. Jev review pending.
