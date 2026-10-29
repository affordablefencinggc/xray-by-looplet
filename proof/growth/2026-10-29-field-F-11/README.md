# F-11 Permits resting on their documents and observations closed with stored photos (w-field, 2026-10-29)

Requirement: **F-11 Permits and safety observations** - Expired permits and unresolved hazards remain visible.

Before: partial (2026-10-24); remaining "Permits and observations are typed, not read from a permit system, and no condition is
judged. The as-of date is typed. Expiry is by the dates entered." This package rests a permit on its document in the project and
closes an observation with a photo stored in the project. The register status is the chief's call; nothing here claims verified,
and Jev review is pending.

## What changed (code commit `9131a19c`, branch `feature/field-f11-permit-records`, on top of F-06 `e428ec30`)

- `construction/constructionForm.ts`: a permit may carry `permitEntryId`, its document in the project's supporting documents. It
  covers work only while that document is confirmed current there and its file is unchanged; a document not confirmed, changed or
  gone is said, and the permit covers no work, so work needing it is reported (it is still counted as a permit on record). An
  observation may carry `evidencePhotoId`, a photo stored in the project: its closing fingerprint is the photo's, and a photo no
  longer in the project is said with the stored fingerprint kept. Typed permits and evidence behave as before; older drafts open
  typed. The result lists each permit document and each closing photo.
- `constructionIssueText.ts`: sentences for `permit-document-not-confirmed`, `permit-document-file-changed`,
  `permit-document-missing` and `observation-photo-missing`.
- `ConstructionDraftPanel.tsx`: "Permit document" (supporting documents with their review state) and "Observation closing photo"
  (stored photos; the typed fingerprint is replaced once chosen). `ConstructionDraftResult.tsx`: a line per permit document and per
  closing photo.
- Tests: 4 new in the existing `construction/constructionSafetyForm.test.ts` (12 in the file). No new test file.

## Tests first and red

- Written before the code: `unit/constructionSafetyForm-red-before-fix.txt` (8 pass, 4 fail).
- Breaking the fix on purpose (an unconfirmed permit document allowed to cover work):
  `unit/constructionSafetyForm-red-fix-broken.txt` (1 fail). Restored: 12 of 12 (`unit/constructionSafetyForm-green.txt`).

## Browser journey (`browser/f11-permit-records.mjs`)

Installed Chrome, headless, a fresh on-disk profile per run, desktop 1280x800 and tablet 834x1112, locator clicks, typing, native
select choice and the photo file chooser. Dev server 127.0.0.1:8137 from this clone at `9131a19c` (`srcChanges` empty). Fixture:
`Synthetic-P1-hot-work.svg` (imported through the app's own import function, SHA-256 ac7962b0595b...) and a 1 x 1 synthetic PNG
`Synthetic-cable-fixed.png` (added through the photo file picker, SHA-256 6b7fa434f92a..., checked against the bytes).

1. Project > Supporting documents: the permit file as an Approval "Hot work permit P1" (Needs review). Checks > Evidence & exports:
   the PNG stored in the project.
2. Construction worksheet > Site safety (as of 2026-10-22): permit P1, hot work, holder Welder, issued by Supervisor, 2026-10-20 to
   2026-10-22, conditions and acknowledgements "fire watch; extinguisher", "Permit document" = Hot work permit P1. Work W1 "Weld
   brackets" on 2026-10-21 needs "hot work". Observation O1, raised 2026-10-18 by Inspector, High, "Loose cable", closed 2026-10-21
   by Supervisor with "Observation closing photo" = the stored PNG (the typed fingerprint field is replaced).
3. Calculate: "1 permit, 0 open and 1 closed observations"; "Permit P1 rests on Hot work permit P1, which is not confirmed as current
   in the project's supporting documents, so it covers no work."; "Work W1 needs a hot work permit, but none of that type covers its
   date."; the permit line "...: covers no work until it is confirmed current and unchanged."; "Observation O1 was closed with stored
   photo Synthetic-cable-fixed.png (fingerprint 6b7fa434f92a...)."
4. Project: confirm the permit document current.
5. Back in the worksheet, nothing retyped, Calculate: the permit line "...: confirmed current and unchanged."; "No issues reported by
   this check."
6. Reload: the same.

Result `browser/f11-permit-records.json`: **PASS**, 5 checks and 4 captures at each size, 0 browser errors.

### Expected red

The same journey with an unconfirmed permit document allowed to cover work (`browser/f11-permit-records-expected-red.json`,
captures under `runs-f11-permit-records-expected-red/`): **FAIL** at step 3 on desktop, as it should: the welding was not reported
while the permit document was still in review. (The red run stops at its first failure.)

### Captures (all read)

`runs/desktop-1280x800/` and `runs/tablet-834x1112/`: `01-permit-and-observation.png` (O1 with the stored photo chosen and "Stored
photo ..., kept in this project"), `02-not-confirmed.png` (the permit covers no work, W1 reported, O1 closed with its photo),
`03-confirmed.png` (permit confirmed, no issues), `04-after-reload.png`. No overflow or clipped control seen at either size.

## Numbers checked by hand

- W1 on 2026-10-21 lies within P1's 2026-10-20 to 2026-10-22 (a permit covers its first and last day), so once P1 counts it covers
  W1; before that, no hot work permit covers it.
- Both fingerprints shown are the first 12 hex digits of the SHA-256 of the bytes the harness wrote.

## Gates on `9131a19c`

- `node scripts/run-src-tests.mjs`: 5178 tests, 5177 pass, 0 fail, 1 skipped.
- `npx tsc --noEmit`: exit 0. `npm run build`: exit 0.
- Planning suites (assessment, audit-crosswalk, audit-reference-lock, evidence-paths, industry-work coordination): 34 pass, 0 fail.
- `node scripts/proof-expiry.mjs --register`: 45 ticked rows, 44 current and 1 expired: **F-02** (the stack changes files it lists).
  F-02's journey was re-run on `9131a19c`: PASS, 9 checks at each size, 0 browser errors, `srcChanges` empty
  (`proof/growth/2026-10-29-field-F-02/browser/f02-rfi-register-at-9131a19c.json`, captures under
  `proof/growth/2026-10-29-field-F-02/runs-f02-rfi-register-at-9131a19c/`, result captures read). This supersedes the `98401dcf`
  re-pin when this branch is merged.

## Limits (stated, not hidden)

- Permits are not read from a permit system: a permit rests on a document the operator confirmed in the project's register; no
  condition is judged and expiry is by the dates entered. The as-of date is typed.
- Nothing proves who issued a permit or closed an observation (no sign-in); a closing photo is not checked to show the hazard fixed.
- No standard is encoded, no qualified review has been done and Jev review is pending; no production, native or hardware claim.

## Proposed register wording (for the chief)

> - [ ] **F-11 Permits and safety observations** - Expired permits and unresolved hazards remain visible. State: partial
> (re-assessed 2026-10-29, w-field; Jev review pending). [The 2026-10-24 text stays, plus:] A permit can rest on its document in the
> project's supporting documents and covers work only while that document is confirmed current and unchanged (otherwise the work is
> reported as uncovered); an observation can close with a photo stored in the project, read by its SHA-256. Proved at desktop
> 1280x800 and tablet 834x1112 with real events and the photo file picker in headless Chrome, 0 browser errors, 8 captures read,
> with a green run and an expected-red run. Remaining: permits are not read from a permit system and no condition is judged; expiry
> and the as-of date are typed; no sign-in. No standard is encoded, no qualified review has been done and Jev review is pending; no
> production, native or hardware claim. Code commit `9131a19c`. Code: `src/studio/industries/construction/permitsAndObservations.ts`;
> `src/studio/industries/construction/constructionForm.ts`; `src/studio/industries/construction/ConstructionDraftPanel.tsx`;
> `src/studio/industries/construction/ConstructionDraftResult.tsx`; `src/studio/industries/projectRecords.ts`;
> `src/studio/industries/construction/constructionSafetyForm.test.ts`. Proof: `proof/growth/2026-10-29-field-F-11/README.md`.

## Review finding 6 (2026-10-29): a permit rests on the file, and an observation closes on the photo's verified bytes

Codex found that a permit document and a closing photo counted on their metadata alone. This is fixed in `0a075585` and
`4c5ec573` on `feature/field-review-fixes`:
- A permit whose document is missing, changed or not yet read back on this device covers no work.
- An observation whose photo is missing, damaged, unreadable or not yet checked is not closed.
- Each case says why.

The proof is in `proof/growth/2026-10-29-field-review-fixes/README.md`. This journey was re-run unchanged on `3fe46217`: **PASS**,
5 checks at each size, 0 browser errors (`browser/f11-permit-records-at-3fe46217.json`, captures under
`runs-f11-permit-records-at-3fe46217/`; desktop `03-confirmed.png` read).

## Chief point 2 (2026-10-29): a removed closing photo closes nothing

An observation whose chosen photo was removed from the project used to close on the fingerprint stored when it was chosen. From
`d3cb9d5b` on `feature/field-photo-bytes` it is not closed: "Observation O1's closing photo is no longer in the project, so the
observation is not closed." The proof is `proof/growth/2026-10-29-field-photo-bytes/README.md` (steps 4 and 5, with an expected
red). This journey, which does not remove the photo, was re-run unchanged on `e0e05f81`: **PASS** at both sizes, 0 browser errors,
`srcChanges` empty (`browser/f11-permit-records-at-e0e05f81.json`, captures under `runs-f11-permit-records-at-e0e05f81/`; desktop
`03-confirmed.png` read, with the note's new sentence on photos). Proposed wording: replace "a photo no longer in the project is said with the stored fingerprint kept" (in the change list above)
by "a photo no longer in the project, or one whose bytes this device does not hold verified, is said and the observation is not
closed". Code commits `d3cb9d5b` and `78a70f76`.
