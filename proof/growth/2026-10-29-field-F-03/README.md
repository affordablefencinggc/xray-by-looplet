# F-03 Submittal history read from the project's own files (w-field, 2026-10-29)

Requirement: **F-03 Submittals and shop drawing review** - Review route, due date and resubmission history persist.

Before: partial (2026-10-24); remaining "The history is typed, not read from real submissions, and no file is opened to check its
fingerprint. Persistence is the worksheet's per-project draft save, not a submittal system of record." This package makes each
submission's file a real project file read by its own fingerprint. The register status is the chief's call; nothing here claims
verified, and Jev review is pending.

## What changed (code commit `e059ec5c`, branch `feature/field-f03-submittal-files`, on top of F-05/F-04 `97efaeba`)

- `construction/constructionForm.ts`: a submission may carry `supportingEntryId`, an entry of the project's supporting documents
  (Project > Supporting documents). Its fingerprint is then the one the project holds for that file, so the existing
  same-file-resubmitted check works on the files themselves. A file gone from the project (the fingerprint stored when it was
  linked is used) and a file that no longer matches its registered fingerprint are each said. The result lists each submission's
  file. Older drafts open typed.
- `constructionIssueText.ts`: sentences for `submission-file-missing` and `submission-file-changed`.
- `ConstructionDraftPanel.tsx`: "Submission file", a list of the project's supporting documents plus "Typed fingerprint (not a
  project file)"; once linked the typed fingerprint is replaced by "File NAME, fingerprint ..., from the project's supporting
  documents". `ConstructionDraftResult.tsx`: a line per linked submission.
- Tests: 3 new in the existing `construction/constructionSubmittalForm.test.ts` (10 in the file). No new test file.

## Tests first and red

- Written before the code: `unit/constructionSubmittalForm-red-before-fix.txt` (7 pass, 3 fail).
- Breaking the fix on purpose (the file lookup emptied): `unit/constructionSubmittalForm-red-fix-broken.txt` (2 fail). Restored:
  10 of 10 (`unit/constructionSubmittalForm-green.txt`).

## Browser journey (`browser/f03-submittal-files.mjs`)

Installed Chrome, headless, a fresh on-disk profile per run, desktop 1280x800 and tablet 834x1112, locator clicks, typing and
native select choice. Dev server 127.0.0.1:8137 from this clone at `e059ec5c` (`srcChanges` empty). Fixture: two synthetic SVG
files (`Synthetic-SUB1-r0.svg`, `Synthetic-SUB1-r1.svg`) written by the script and imported through the app's own import function;
the project's fingerprint for each equals the SHA-256 of its bytes computed by the harness.

1. Project > Supporting documents: add both files as Specifications, "Window shop drawings rev 0" and "... rev 1".
2. Construction worksheet > Submittal register (as of 2026-10-20): SUB-1 "Window shop drawings", route "Architect, Engineer".
   Submission 1: revision 0, 2026-10-01, file "Window shop drawings rev 0". Review 1: revision 0, Architect, 2026-10-03, revise and
   resubmit. Submission 2: revision 1, 2026-10-08, file first chosen as the same rev 0 file.
3. Calculate: "Submittal SUB-1 revision 1 has the same file fingerprint as the one before it, so the file did not change." and both
   submissions listed with fingerprint f074dfcec3cc... (rev 0).
4. Choose the rev 1 file for Submission 2 and Calculate: no same-file finding; revision 1 listed with fingerprint c8ff48b6c88b...;
   SUB-1 2 submissions, In review.
5. Reload: the same history.

Result `browser/f03-submittal-files.json`: **PASS**, 5 checks and 5 captures at each size, 0 browser errors.

### Expected red

The same journey with the file lookup emptied (`browser/f03-submittal-files-expected-red.json`, captures under
`runs-f03-submittal-files-expected-red/`): **FAIL** at step 3 on desktop, as it should: both files were reported as no longer in
the project while they were there. (The red run stops at its first failure.)

### Captures (all read)

`runs/desktop-1280x800/` and `runs/tablet-834x1112/`: `01-files-registered.png` (Specification "Window shop drawings rev 0",
source hash matches), `02-submissions-linked.png` (Submission 2 on the same rev 0 file), `03-same-file.png` (the same-file
sentence), `04-changed-file.png` (each file by its own fingerprint, no issues), `05-after-reload.png`. No overflow or clipped control
seen at either size. The add form was located by its region in the harness because a registered entry's edit form shares its class.

## Numbers checked by hand

- f074dfcec3cc... and c8ff48b6c88b... are the first 12 hex digits of the SHA-256 of the two files' bytes, computed by the harness
  and asserted equal to what the project holds and what the worksheet shows.

## Gates on `e059ec5c`

- `node scripts/run-src-tests.mjs`: 5171 tests, 5170 pass, 0 fail, 1 skipped.
- `npx tsc --noEmit`: exit 0. `npm run build`: exit 0.
- Planning suites (assessment, audit-crosswalk, audit-reference-lock, evidence-paths, industry-work coordination): 34 pass, 0 fail.
- `node scripts/proof-expiry.mjs --register`: 45 ticked rows, 44 current and 1 expired: **F-02** (the stack changes files it lists).
  F-02's journey was re-run on `e059ec5c`: PASS, 9 checks at each size, 0 browser errors, `srcChanges` empty
  (`proof/growth/2026-10-29-field-F-02/browser/f02-rfi-register-at-e059ec5c.json`, captures under
  `proof/growth/2026-10-29-field-F-02/runs-f02-rfi-register-at-e059ec5c/`, result captures read). This supersedes the `5a9029f0`
  re-pin when this branch is merged.

## Limits (stated, not hidden)

- The submittal, route, reviews and dates are still typed in the worksheet; persistence is the worksheet's per-project draft save,
  not a submittal system of record, and nothing sends a submittal to a reviewer (no accounts).
- A file is compared by fingerprint only; nothing opens or compares the drawings' content.
- No standard is encoded, no qualified review has been done and Jev review is pending; no production, native or hardware claim.

## Proposed register wording (for the chief)

> - [ ] **F-03 Submittals and shop drawing review** - Review route, due date and resubmission history persist. State: partial
> (re-assessed 2026-10-29, w-field; Jev review pending). [The 2026-10-24 text stays, plus:] A submission's file can be a document in
> the project's supporting documents, chosen from a list and read by the fingerprint the project holds for it, so an unchanged file
> resubmitted is found from the files themselves; a file gone from the project or no longer matching its registered fingerprint is
> reported. Proved at desktop 1280x800 and tablet 834x1112 with real events in headless Chrome, 0 browser errors, 10 captures read,
> with a green run and an expected-red run. Remaining: the submittal, route and reviews are typed and kept in the worksheet's draft,
> not a submittal system of record; nothing sends a submittal or opens a file's content. No standard is encoded, no qualified review
> has been done and Jev review is pending; no production, native or hardware claim. Code commit `e059ec5c`. Code:
> `src/studio/industries/construction/submittalRegister.ts`; `src/studio/industries/construction/constructionForm.ts`;
> `src/studio/industries/construction/ConstructionDraftPanel.tsx`; `src/studio/industries/construction/ConstructionDraftResult.tsx`;
> `src/studio/industries/projectRecords.ts`; `src/studio/industries/construction/constructionSubmittalForm.test.ts`. Proof:
> `proof/growth/2026-10-29-field-F-03/README.md`.
