# F-06 Hold point releases resting on the project's inspection records (w-field, 2026-10-29)

Requirement: **F-06 Inspection and test plans** - Hold points prevent progression until authorized release.

Before: partial (2026-10-24); remaining "Release is a recorded claim from typed names: there is no sign-in, so nothing proves who
released a hold, and nothing in the app actually stops work. No real inspection is read." This package lets a release rest on a
real project record. The register status is the chief's call; nothing here claims verified, and Jev review is pending.

## What changed (code commit `98401dcf`, branch `feature/field-f06-itp-records`, on top of F-03 `c564ec53`)

- `construction/constructionForm.ts`: a hold point step may carry `releaseRecordEntryId`, an entry of the project's supporting
  documents (the inspection or release record). Such a release counts only while that record is confirmed current there and its
  file is unchanged. A record not confirmed (needs review or marked older), changed or gone is said, and the release is passed to
  the plan check as no release, so later work done past it is reported and the plan reads as blocked at that hold. Typed releases
  without a record behave as before. Older drafts open without records. The result lists each release record and whether the
  release counts.
- `constructionIssueText.ts`: sentences for `release-record-not-confirmed`, `release-record-file-changed` and
  `release-record-missing`.
- `ConstructionDraftPanel.tsx`: "Step release record" on hold points, a list of the project's supporting documents with their
  review state, plus "None (the typed release only)"; a note above the plan. `ConstructionDraftResult.tsx`: a line per release record.
- Tests: 3 new in the existing `construction/constructionItpForm.test.ts` (9 in the file). No new test file.

## Tests first and red

- Written before the code: `unit/constructionItpForm-red-before-fix.txt` (6 pass, 3 fail).
- Breaking the fix on purpose (a release on an unconfirmed record counted anyway): `unit/constructionItpForm-red-fix-broken.txt`
  (1 fail). Restored: 9 of 9 (`unit/constructionItpForm-green.txt`).

## Browser journey (`browser/f06-release-records.mjs`)

Installed Chrome, headless, a fresh on-disk profile per run, desktop 1280x800 and tablet 834x1112, locator clicks, typing and
native select choice. Dev server 127.0.0.1:8137 from this clone at `98401dcf` (`srcChanges` empty). Fixture:
`Synthetic-H1-release.svg`, written by the script and imported through the app's own import function (SHA-256 00581e04849c...).

1. Project > Supporting documents: add the file as an Approval, "H1 pre-pour inspection record" (Needs review).
2. Construction worksheet > Inspection test plan: ITP-1, people who may release a hold "Engineer". Step H1 "Pre-pour hold" (hold
   point), completed 2026-10-20T08:00:00+10:00 by Foreman, released by Engineer 2026-10-20T09:00:00+10:00, "Step release record" =
   "H1 pre-pour inspection record - Synthetic-H1-release.svg (needs review)". Step S2 "Pour" (surveillance), completed
   2026-10-20T10:00:00+10:00 by Foreman.
3. Calculate: "2 steps, 1 hold point. Work after hold point H1 is blocked until it is completed and released."; "Hold point H1's
   release rests on H1 pre-pour inspection record, which is not confirmed as current in the project's supporting documents, so the
   release is not counted."; "Step S2 is recorded as done while hold point H1 before it has not been released."; and the record line
   "...: the release does not count."
4. Project: set the record's Review state to Confirmed current and save (the pill reads Confirmed current).
5. Back in the worksheet, nothing retyped, Calculate: "No hold point is blocking later work."; the record line "...: confirmed
   current and unchanged, so the release counts."; "No issues reported by this check."
6. Reload: the same.

Result `browser/f06-release-records.json`: **PASS**, 5 checks and 5 captures at each size, 0 browser errors.

### Expected red

The same journey with a release on an unconfirmed record counted anyway (`browser/f06-release-records-expected-red.json`, captures
under `runs-f06-release-records-expected-red/`): **FAIL** at step 3 on desktop, as it should: the plan read "No hold point is
blocking later work" while the record was still in review. (The red run stops at its first failure.)

### Captures (all read)

`runs/desktop-1280x800/` and `runs/tablet-834x1112/`: `01-hold-on-record.png` (H1 released by the Engineer with the record chosen),
`02-not-confirmed.png` (blocked at H1, the record and pour sentences), `03-record-confirmed.png` (Approval "H1 pre-pour inspection
record", Confirmed current, source hash matches), `04-confirmed.png` (no hold blocking, the release counts, no issues),
`05-after-reload.png`. No overflow or clipped control seen at either size.

## Numbers checked by hand

- Times compared as moments: H1 completed 08:00+10:00, released 09:00+10:00, pour 10:00+10:00, so the release (when it counts) is
  after completion and before the pour.
- The record's fingerprint 00581e04849c... is the SHA-256 of the file's bytes computed by the harness.

## Gates on `98401dcf`

- `node scripts/run-src-tests.mjs`: 5174 tests, 5173 pass, 0 fail, 1 skipped.
- `npx tsc --noEmit`: exit 0. `npm run build`: exit 0.
- Planning suites (assessment, audit-crosswalk, audit-reference-lock, evidence-paths, industry-work coordination): 34 pass, 0 fail.
- `node scripts/proof-expiry.mjs --register`: 45 ticked rows, 44 current and 1 expired: **F-02** (the stack changes files it lists).
  F-02's journey was re-run on `98401dcf`: PASS, 9 checks at each size, 0 browser errors, `srcChanges` empty
  (`proof/growth/2026-10-29-field-F-02/browser/f02-rfi-register-at-98401dcf.json`, captures under
  `proof/growth/2026-10-29-field-F-02/runs-f02-rfi-register-at-98401dcf/`, result captures read). This supersedes the `e059ec5c`
  re-pin when this branch is merged.

## Limits (stated, not hidden)

- There is no sign-in, so nothing proves who released a hold or who confirmed the record; the record is a file the operator
  confirmed in the project's register.
- Nothing in the app stops work in the field; the worksheet reports work done past an unreleased hold.
- A typed release with no record is still accepted as typed.
- No standard is encoded, no qualified review has been done and Jev review is pending; no production, native or hardware claim.

## Proposed register wording (for the chief)

> - [ ] **F-06 Inspection and test plans** - Hold points prevent progression until authorized release. State: partial (re-assessed
> 2026-10-29, w-field; Jev review pending). [The 2026-10-24 text stays, plus:] A hold point's release can rest on an inspection
> record in the project's supporting documents, chosen from a list; it counts only while that record is confirmed current and its
> file unchanged, otherwise the release is not counted, the plan reads as blocked at that hold and later work is reported as past
> an unreleased hold. Proved at desktop 1280x800 and tablet 834x1112 with real events in headless Chrome, 0 browser errors, 10
> captures read, with a green run and an expected-red run. Remaining: no sign-in, so nothing proves who released a hold or confirmed
> the record; nothing in the app stops work; a typed release without a record is still accepted. No standard is encoded, no
> qualified review has been done and Jev review is pending; no production, native or hardware claim. Code commit `98401dcf`. Code:
> `src/studio/industries/construction/inspectionTestPlan.ts`; `src/studio/industries/construction/constructionForm.ts`;
> `src/studio/industries/construction/ConstructionDraftPanel.tsx`; `src/studio/industries/construction/ConstructionDraftResult.tsx`;
> `src/studio/industries/projectRecords.ts`; `src/studio/industries/construction/constructionItpForm.test.ts`. Proof:
> `proof/growth/2026-10-29-field-F-06/README.md`.

## Review finding 6 (2026-10-29): a release rests on the file this device holds

Codex found that a release record counted on its metadata alone. This is fixed in `0a075585` and `4c5ec573` on
`feature/field-review-fixes`. The worksheet's host reads each supporting document back from this device's storage and hashes it.
A record whose file is missing, changed or not yet read back releases no hold, and says which. The proof is in
`proof/growth/2026-10-29-field-review-fixes/README.md`, which also has a file-bytes browser journey with an injected fault and its
expected red. This journey was re-run unchanged on `3fe46217`: **PASS**, 5 checks at each size, 0 browser errors
(`browser/f06-release-records-at-3fe46217.json`, captures under `runs-f06-release-records-at-3fe46217/`; desktop `04-confirmed.png`
and tablet `05-after-reload.png` read).
