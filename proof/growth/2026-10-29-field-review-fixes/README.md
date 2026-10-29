# Review fixes for F-14, F-06/F-11 and F-07 (w-field, 2026-10-29)

Source: Codex review of the merged waves, `C:\repos\xray-coordination\review-2026-10-29\codex-t2.md`, findings 11, 6 and 8.

Branch `feature/field-review-fixes`, from integration `bdf0a98c` (wave 11). Code commits:
- `d527f4f6`: finding 11.
- `0a075585` and `4c5ec573`: finding 6.
- `3fe46217`: finding 8.

Each finding below has:
- a failing test built from the finding's concrete input, run red against the `bdf0a98c` code and green after the fix;
- one deliberate break that turns the test red;
- for findings 11 and 6, browser runs at desktop 1280x800 and tablet 834x1112.

## Finding 11 (F-14): a return file's base hash was trusted

**The defect.** When a return was brought back, each section was compared with the base hashes the returned file carried. Anyone can edit those hashes. Setting the punch list's base in the file to the hash of the office's own edit made the field's version replace the office's silently, with no kept copy.

**The fix** (`src/studio/industries/construction/fieldCopies.ts`; one schema field in `constructionForm.ts`):
- The device that issues a field copy now records the base it gave out, in its "saved-copy" exchange.
- Bringing a return back compares each section with that record, plus any versions this device already brought back from the same copy. The base in the file is never used.
- A section whose base in the file differs from the record is listed in the exchange as `unmatched`. The exchange sentence names it: "The base this return carries does not match the copy this device issued for: Punch list; this device's own record was used."
- With no record of issuing the copy, nothing is taken on the file's word. Every section that differs is kept twice for the person's choice: "This device has no record of issuing this field copy, so every section that differs is kept twice for your choice."

**Tests** (`constructionSyncForm.test.ts`, 2 new):
- The finding's input: the punch-list base is changed to H1, the hash of the office's "Lee (office)". It now gives a conflict, both versions are kept and the mismatch is named.
- A return of a copy this device has no record of keeps rfi-register, daily-site-reports and punch-list twice.
- Red on bdf0a98c (`unit/f14-finding11-red-on-bdf0a98c.txt`): the forged punch list was taken and there was no conflict; the unrecorded copy had daily-site-reports taken.
- Break (`unit/f14-finding11-break-file-base-trusted.txt`): with the file's base used again, both tests fail.
- Green: `unit/f14-finding11-green.txt`, 17 of 17.

**Browser** (`browser/f14-forged-base.mjs`):
- Built from the F-14 harness. Steps 1 to 5 are the F-14 journey unchanged: two separate browser contexts, the office and the site tablet; a handoff backup; the field copy; the tablet's edit and its return.
- At step 6 the return file is edited before the office opens it: only its punch-list base becomes the print of the office's own edited punch list, computed in the office page from the stored worksheet.
- Fixed (`browser/f14-forged-base.json`): the office shows "Taken from the field copy: Daily site reports. Kept from this device: RFI register. Changed on both, both versions kept for your choice: Punch list. The same on both: 10 sections. The base this return carries does not match the copy this device issued for: Punch list; this device's own record was used."
  - The conflict table shows Task 1 assignee: Lee (office) against Sam (site).
  - The office keeps Lee (office) and stores Sam (site) awaiting a choice, also after a reload.
- Expected red (`browser/f14-forged-base-on-bdf0a98c.json`, captures under `runs-f14-forged-base-on-bdf0a98c/`): with `fieldCopies.ts` and `constructionForm.ts` put back to bdf0a98c, it FAILS at step 6. The office reads "Taken from the field copy: Daily site reports, Punch list ... Changed on both ...: none": the office edit was overwritten with no kept copy (capture `04a-office-brought-back-message.png`, read).

## Finding 6 (F-06/F-11): records counted as intact on their metadata alone

**The defect.** The project-records adapter set a supporting document's `fileMatches` by comparing the register's hash with the project's metadata hash. It also listed photos from their metadata. So when the file was missing from this device, or held other bytes:
- a hold point's release still counted (F-06);
- a permit still covered its work (F-11);
- an observation still closed with its photo's hash (F-11).

**The fix:**
- `src/studio/industries/projectRecords.ts`:
  - `industryProjectRecordsFrom` now takes `documentFiles`, which is what this device's storage holds of each file: read back and hashed by the new `checkProjectDocumentFiles`.
  - It also takes `photoStates`, the studio's own verification of each photo's bytes when the project opened (`assetReadiness`).
  - Each supporting document has a `fileState`: matches, changed, missing or unchecked. `fileMatches` is true only when the bytes match.
  - Each photo has `bytes`: verified, missing, corrupt, unreadable or unchecked.
- `src/studio/industries/IndustryDraftWorkbench.tsx`: the construction worksheet's host reads each registered supporting document back from the plan store, hashes it and passes the result in, with the photo states. Until the read-back finishes a file is "unchecked" and counts for nothing. The result redraws when it finishes.
- `constructionForm.ts`:
  - A release, a permit, a submission file or a calculation package whose file does not match carries its `fileState`.
  - An observation whose chosen photo is listed but whose bytes are not verified is not closed. The new issue `observation-photo-unverified` says why.
- `constructionIssueText.ts`: the sentences say which case it is:
  - "whose file is not in this device's storage";
  - "whose file no longer matches the fingerprint recorded when it was added";
  - "whose file has not yet been read back and checked on this device";
  - for the photo: "is not in this device's storage", "no longer matches the fingerprint recorded with it", "could not be read back and checked on this device" or "has not yet been checked on this device", followed by "so the observation is not closed".

**Tests:**
- `constructionSafetyForm.test.ts`: 1 new test, the finding's input. The register and the metadata both say H and confirmed current, but the file is missing, changed or unchecked on this device. In each case P1 covers no work, W1 is reported, O1 stays open and the sentence names the case. With the bytes matching, everything counts as before.
- `constructionItpForm.test.ts`: 1 new test. The same three cases leave H1 unreleased, with S2 past an unreleased hold.
- Two existing adapter tests were updated, because the adapter now says more:
  - F-04's photo record carries `bytes`;
  - F-12's supporting-document test passes a read-back, and a document gone from the project reads "missing".
- Red on bdf0a98c: `unit/f06-f11-finding6-red-on-bdf0a98c.txt`.
- Break: `unit/f06-f11-finding6-break-metadata-trusted.txt` (fileMatches from metadata again: both tests fail).
- Green: `unit/f06-f11-finding6-green.txt`.

**Browser** (`browser/f06-f11-file-bytes.mjs`):
- Setup with real events:
  - A synthetic record file and a plain drawing are imported; the drawing is imported last, so it is the active one.
  - The record is added under Project > Supporting documents as an Approval and confirmed current.
  - A synthetic PNG is added under Checks > Evidence & exports.
  - In the construction worksheet, H1's release rests on the record, P1 rests on it, W1 needs hot work, and high-severity O1 is closed with the photo.
- Intact: nothing is reported.
- Fault injection, which is not the behaviour under test: the record's bytes, and the photo as other well-formed content, are changed in IndexedDB. Every fingerprint written beside them is kept. The page is reloaded.
  - The app's own photo check reports corrupt.
  - H1's release "whose file no longer matches ..." does not count.
  - P1 covers no work and W1 is reported.
  - "Observation O1's closing photo no longer matches the fingerprint recorded with it, so the observation is not closed."
  - The counts read 1 open and 0 closed.
- Then the files are deleted and the page reloaded: "whose file is not in this device's storage" for both, and "Observation O1 is high severity and still open."
- Fixed: `browser/f06-f11-file-bytes.json`.
- Expected red (`browser/f06-f11-file-bytes-before-fix.json`): with the four finding-6 files as they were before the fix, it FAILS at the first fault. The ITP still reads "confirmed current and unchanged, so the release counts". Three of those files are byte-identical to bdf0a98c; `constructionForm.ts` differs only by finding 11's field.

## Finding 8 (F-07): a malformed EXIF offset made a valid photo be refused

**The defect.** `readJpegCaptureTime` accepted any `[+-]HH:MM` offset. With +24:00 the capture time failed the photo record's own date-time rule, so `addPhotos` rolled back and refused a valid photo.

**The fix** (`src/studio/evidence.ts`):
- An offset outside -12:00 to +14:00, or with minutes over 59, leaves the capture time unknown (null).
- As a second guard, the capture time is checked against the photo record's own rule (`z.string().datetime({ offset: true })`, as in `domain.ts`) before it is stored, so a capture time can never make a valid photo be refused.

**Tests** (`evidence.test.ts`, 1 new):
- +24:00 gives capturedAt null, and the record passes `photoEvidenceSchema`.
- +10:60, +15:00, -13:00 and +99:99 give null.
- +14:00, -12:00, +05:45 and +00:00 are kept.
- Red on bdf0a98c: `unit/f07-finding8-red-on-bdf0a98c.txt`, where +24:00 was kept as "2026-10-20T09:30:15+24:00".
- Break: `unit/f07-finding8-break-offset-unbounded.txt`.
- Green: `unit/f07-finding8-green.txt`.

The chief asked for browser runs for findings 11 and 6 only. The F-07 journey was re-run unchanged; see below.

## Re-runs on the tip

All on `3fe46217`, with the source tree clean (`srcChanges` empty), headless Chromium at desktop 1280x800 and tablet 834x1112, and
0 browser errors:
- `browser/f14-forged-base.json` (finding 11): **PASS**, 6 checks at each size.
- `browser/f06-f11-file-bytes.json` (finding 6): **PASS**, 4 checks at each size.
- The F-14 journey, unchanged (`proof/growth/2026-10-29-field-F-14/browser/f14-field-copies-at-3fe46217.json`): **PASS**, 7 checks at
  each size. A genuine return still takes, keeps and conflicts as before, and names no mismatch.
- The F-06 journey, unchanged (`.../field-F-06/browser/f06-release-records-at-3fe46217.json`): **PASS**, 5 checks at each size. The
  release counts once the record is confirmed, now with the bytes read back and matching.
- The F-11 journey, unchanged (`.../field-F-11/browser/f11-permit-records-at-3fe46217.json`): **PASS**, 5 checks at each size.
- The F-07 journey, unchanged (`.../field-F-07/browser/f07-photo-capture-at-3fe46217.json`): **PASS**, 2 checks at each of three
  sizes. A JPEG with a real +10:00 offset still shows "Taken 2026-10-20T09:30:15+10:00".
- The F-02 journey, unchanged (`.../field-F-02/browser/f02-rfi-register-at-3fe46217.json`): **PASS**, 9 checks at each size. F-02 is
  verified and this branch changes three files it lists; see its README for the re-pin text.

Captures read: the finding 11 conflict and reload (desktop 04 and 05, tablet 04a); finding 6 intact, changed and missing (desktop
02 and 03, tablet 01 and 04); the expected-red 04a of finding 11; F-14 tablet 04; F-06 desktop 04 and tablet 05; F-11 desktop 03;
F-07 desktop 02; F-02 tablet 05.

## Gates on the tip

All on `3fe46217` (`gates/`):
- `node scripts/run-src-tests.mjs`: 5370 tests, 5369 pass, 0 fail, 1 skipped.
- `npx tsc --noEmit`: exit 0. `npm run build`: exit 0.
- Planning suites: 34 pass, 0 fail.
- `node scripts/proof-expiry.mjs --register`: 19 of 19 verified rows are current. Of the 45 ticked rows outside the pricing package,
  1 is expired: F-02, because `projectRecords.ts`, `IndustryDraftWorkbench.tsx` and `constructionForm.ts` changed. It was re-run
  on the tip (above).

## Limits and points for the chief

- Finding 6 covers supporting documents (releases, permits, submission files, temporary-works packages, all through `fileMatches`) and observation photos.
  - Photos chosen as punch-list evidence (F-05) and as daily site report attachments (F-04) still used the listed photo's hash on this branch. The chief asked for the same treatment (point 1); it is done in `proof/growth/2026-10-29-field-photo-bytes/README.md`.
  - An observation whose chosen photo was *removed* from the project still closed with the fingerprint stored when it was chosen. The chief asked for that to change (point 2: evidence that no longer exists proves nothing); it is done in the same follow-up.
- The supporting documents are read back when the construction worksheet opens and whenever the register or the documents change. Until the read-back finishes, a file is "unchecked" and counts for nothing.
- Copies issued before the finding 11 fix fail closed. The issuing device keeps no record of the base it gave out for them, so when such a copy is brought back nothing is taken on the file's word: every section that differs is kept twice, as a conflict, for the office to resolve by hand (the chief agreed, point 3).
- The finding 6 browser run injects the fault by writing to IndexedDB from the page, as a stand-in for a lost or altered file on a real device.
- Headless Chromium on a development server. No production, native or hardware claim. Jev review pending.
