# F-02 RFIs linked to the project's own drawing register (w-field, 2026-10-29)

Requirement: **F-02 RFIs** - Question links to exact drawing revision and tracks response/closure.

Before: partial (2026-10-24). Remaining was "Drawings and revisions are typed lists, not the project's real sheets, so the link to
the exact drawing revision is by typed text. Nothing sends or receives an RFI."

This package closes the first half. The row's register status is the chief's call; nothing here claims verified, and Jev review is
pending.

## What changed (code commit `57bcca9e`, branch `feature/field-f02-rfi-register` from integration `9c388764`)

- `src/studio/industries/projectRecords.ts` (new): reads the project's source drawing register (the one under Project > Source
  drawing register) into the records a worksheet may link to: each drawing (label = drawing number, else title), each issue with
  its document id, SHA-256, revision label, file name and its status from the register's own operator-curated lineage
  (`sourceDrawingRevisionStatus`: current, superseded or needs review; never inferred from labels, dates or names).
- `IndustryDraftWorkbench.tsx` (the host) builds those records from the project and passes them, with an "open this issue in
  Measure" action, through `IndustryDraftHost.tsx` and `draftPanel.ts`. The panel still reads no store itself.
- `construction/constructionForm.ts`: an RFI has a new `sourceDocumentId` (old drafts open with it empty, so unlinked). A linked
  RFI takes its drawing and revision from the register. The register decides the current issue of every drawing it holds; a typed
  current revision for the same drawing is not used. A drawing with no confirmed current issue is passed as unconfirmed, never
  guessed. A link to an issue no longer in the register falls back to the copy stored when it was linked, with a sentence saying so.
  The result lists each link with the issue's register status.
- `construction/rfiRegister.ts`: new finding `current-revision-unconfirmed`; `constructionIssueText.ts` gives it and
  `linked-revision-missing` plain sentences.
- `ConstructionDraftPanel.tsx`: each RFI has "RFI project drawing issue", a list of the project's registered issues
  ("A-101 revision P1 (superseded) - file name"), plus "Typed below (not in the project's drawing register)". Choosing an issue
  replaces the typed drawing fields with "Drawing A-101 revision P1, linked to the project's drawing register." and shows
  "Open RFI n drawing issue in Measure". `ConstructionDraftResult.tsx` lists the links.
- `construction/constructionForm.test.ts`: five new tests (14 in the file).

## Tests first and red

Breaking the fix on purpose (the register's current issues not used: `records.drawings.slice(0, 0).filter(...)` on the
`registerCurrent` line) turns 3 of the 14 tests red: `unit/unit-red.txt`. Restored: 14 of 14 pass, `unit/unit-green.txt`.

## Browser journey (`browser/f02-rfi-register.mjs`)

Installed Chrome, headless, a fresh on-disk profile per run, desktop 1280x800 and tablet 834x1112, Playwright locator clicks
(trusted mouse events), keyboard typing and native select choice. Dev server on 127.0.0.1:8137 from this clone at `57bcca9e`
(evidence `source.commit`, `srcChanges` empty).

Fixture: two synthetic SVG drawings written by the script (`Synthetic-A101-P1.svg`, `Synthetic-A101-P2.svg`), imported through
the app's own import function. Everything after that is done through the screen:

1. Project > Source drawing register: register `Synthetic-A101-P1.svg` as new drawing "Ground floor plan", number A-101, revision
   P1, 2026-10-01; add `Synthetic-A101-P2.svg` as a revision of it that explicitly supersedes P1, revision P2, 2026-10-15;
   Confirm source metadata on both. Both show "Needs review" (P1 is still the selected current issue but now has a successor).
2. Estimate > Industry worksheets > Construction: the note says RFIs can link to the 1 drawing in the register. RFI-1 (open,
   raised 2026-10-01, due 2026-10-10) is linked to "A-101 revision P1 (needs review) - Synthetic-A101-P1.svg"; RFI-2 (answered
   2026-10-05) to P2. As of 2026-10-20. Calculate: both RFIs are reported as "about drawing A-101, which has no confirmed current
   issue in the project's drawing register, so it cannot say whether the question is on the current revision"; no current
   revision is guessed; RFI-1 is 10 days overdue.
3. Project: "Set as current issue" on P2. P2 shows Current, P1 Superseded.
4. Back in the worksheet, nothing retyped, Calculate: "RFI RFI-1 was asked on drawing A-101 revision P1, but the current revision
   is P2." and "RFI RFI-1 was due on 2026-10-10 and is still open, 10 days overdue."; the links read "RFI RFI-1: drawing A-101
   revision P1 (Synthetic-A101-P1.svg), superseded in the project's drawing register." and "RFI RFI-2: drawing A-101 revision P2
   (Synthetic-A101-P2.svg), the current issue."; RFI-2 has no finding; the issue list now reads (superseded) and (current).
5. "Open RFI 1 drawing issue in Measure": Takeoff > Measure opens with `Synthetic-A101-P1.svg` active (store pane `measure`,
   active document P1); the Measure screen itself says the issue is not current in the register.
6. Reload: RFI 1 is still linked to P1 and the result is the same.

Result `browser/f02-rfi-register.json`: **PASS**, 9 checks at each size, 9 captures at each size, 0 browser errors.

### Expected red

The same journey against the broken build in "Tests first and red" (`browser/f02-rfi-register-expected-red.json`, captures under
`runs-f02-rfi-register-expected-red/`): **FAIL** at step 4 on desktop, as it should. With the register's current issue ignored the
worksheet said "RFI RFI-1 is about drawing A-101, which is not in the list of current drawings." instead of the superseded
finding. (The red run stops at its first failure, so it has desktop captures only.)

### Captures (all read)

`runs/desktop-1280x800/` and `runs/tablet-834x1112/`:

- `01-register-before-current.png`, `01b-register-p2-before-current.png`: A-101 with P1 and P2, both "Needs review"; P2 reads
  "Explicitly supersedes: Synthetic-A101-P1.svg".
- `02-rfis-linked.png`: RFI 1 with "A-101 revision P1 (needs review) - ..." chosen, the linked sentence in place of the typed
  fields, and the Open in Measure button.
- `03-result-unconfirmed.png`: counts 1 open, 1 answered, 0 closed; both links "not confirmed"; both unconfirmed sentences;
  RFI-1 10 days overdue.
- `04-register-p2-current.png`, `04b-register-p2-current.png`: P1 Superseded; P2 Current, "Selected as current issue".
- `05-result-superseded.png`: RFI-1 superseded link, RFI-2 current link, the superseded finding and 10 days overdue.
- `06-measure-p1.png`: Measure with SYNTHETIC A-101 P1 on the plan; desktop shows "Drawing lineage - Not current, Ground floor
  plan, Drawing A-101 - Revision P1"; tablet shows "Totals are for Synthetic-A101-P1.svg".
- `07-after-reload.png`: RFI 1 still "A-101 revision P1 (superseded)" after the reload.

No overflow or clipped control seen at either size; the long issue name is cut by the native select at desktop width only,
and the full text is in the list and in the linked sentence.

## Numbers checked by hand

- Overdue: as-of 2026-10-20 minus due 2026-10-10 = 10 whole days. Matches "10 days overdue".
- Counts: RFI-1 open, RFI-2 answered, none closed = "1 open, 1 answered, 0 closed".
- Lineage: P2 supersedes P1. With P1 selected current and P2 its successor, the register keeps both in review (a current issue
  cannot also be superseded), so no current revision exists and none is guessed. With P2 selected, walking P2's predecessors
  reaches P1, so P1 is superseded and P2 current: the worksheet's "current revision is P2" is the register's answer, not typing.

## Gates on `57bcca9e`

- `node scripts/run-src-tests.mjs`: 5059 tests, 5058 pass, 0 fail, 1 skipped.
- `npx tsc --noEmit`: exit 0. `npm run build`: exit 0.
- Planning suites (assessment, audit-crosswalk, audit-reference-lock, evidence-paths, industry-work coordination): 34 pass, 0 fail.
- `node scripts/proof-expiry.mjs --register`: 44 ticked rows current, 0 expired; 15 verified rows current. No new test file
  (the new tests are in the existing `constructionForm.test.ts`).

## Limits (stated, not hidden)

- Nothing sends or receives an RFI: there is no mail or account service (dependency-blocked on the account decision). The
  acceptance names linking and tracking, not transmission.
- An RFI can still be typed; a typed drawing is matched exactly as typed, as before.
- The response and closure are still the dates and text the user enters; the as-of date is typed, the clock is never read.
- No standard is encoded, no qualified review has been done and Jev review is pending; no production, native or hardware claim.

## Proposed register wording (for the chief)

> - [ ] **F-02 RFIs** - Question links to exact drawing revision and tracks response/closure. State: partial (re-assessed
> 2026-10-29, w-field; Jev review pending). An RFI is linked to an issue in the project's own source drawing register by choosing
> it from the register's list (drawing number, revision, register status, file); the register's operator-confirmed lineage
> decides the current issue, so a question on a superseded issue is reported against the current one with nothing retyped, a
> drawing with no confirmed current issue is reported as unconfirmed rather than guessed, and the linked issue opens in Measure.
> Status, response and closure are tracked with dates in order and overdue by whole days from the typed as-of date. Proved at
> desktop 1280x800 and tablet 834x1112 with real pointer and keyboard events in headless Chrome, 0 browser errors, 18 captures
> read, with a green run and an expected-red run. Remaining: nothing sends or receives an RFI (no mail or account service). No
> standard is encoded, no qualified review has been done and Jev review is pending; no production, native or hardware claim.
> Code commit `57bcca9e`. Code: `src/studio/industries/projectRecords.ts`; `src/studio/industries/IndustryDraftWorkbench.tsx`;
> `src/studio/industries/construction/rfiRegister.ts`; `src/studio/industries/construction/constructionForm.ts`;
> `src/studio/industries/construction/ConstructionDraftPanel.tsx`; `src/studio/industries/construction/ConstructionDraftResult.tsx`;
> `src/studio/industries/construction/constructionForm.test.ts`. Proof: `proof/growth/2026-10-29-field-F-02/README.md`.

If the chief reads the acceptance as met (it asks for the link and the tracking, not for sending), the same text works as a tick
with "State: verified" and the "Remaining" sentence moved to a stated limit.

## Re-run on the F-13 tip (`6b7636b2`)

The F-13 branch (stacked on this one) changes `constructionForm.ts`, the panel and the host, all of which this row lists. The same
journey was re-run on `6b7636b2`: **PASS**, 9 checks and 9 captures at each size, 0 browser errors, `srcChanges` empty
(`browser/f02-rfi-register-at-6b7636b2.json`, captures under `runs-f02-rfi-register-at-6b7636b2/`; `05-result-superseded.png`
read at both sizes). If F-02 and F-13 are merged together, cite Code commit `6b7636b2` for F-02 with this re-run.

## Re-run and re-pin on `cd1ef9e8` (after F-02 was ticked)

F-08's branch changes four files F-02 lists, so `proof-expiry --register` marks F-02 expired there. The same journey was re-run on
`cd1ef9e8` (integration `6344ffb9` merged with the F-08 work): **PASS**, 9 checks and 9 captures at each size, 0 browser errors,
`srcChanges` empty (`browser/f02-rfi-register-at-cd1ef9e8.json`, captures under `runs-f02-rfi-register-at-cd1ef9e8/`;
`05-result-superseded.png` read at both sizes: RFI-1 asked on P1 against current P2, 10 days overdue; RFI-2 on the current issue).
Proposed re-pin text for the row: Re-run and pinned 2026-10-29 (w-field): PASS in headless Chrome at desktop 1280x800 and tablet
834x1112 with real pointer and keyboard events, 0 browser errors. Code commit `cd1ef9e8`. Code:
`src/studio/industries/projectRecords.ts`; `src/studio/industries/IndustryDraftWorkbench.tsx`;
`src/studio/industries/construction/rfiRegister.ts`; `src/studio/industries/construction/constructionForm.ts`;
`src/studio/industries/construction/ConstructionDraftPanel.tsx`; `src/studio/industries/construction/ConstructionDraftResult.tsx`;
`src/studio/industries/construction/constructionForm.test.ts`. Re-proof: `proof/growth/2026-10-29-field-F-02/README.md`.

## Re-run and re-pin on `5a9029f0` (F-05 and F-04 branch, on top of F-08)

The F-05 and F-04 branch changes four files F-02 lists again. The same journey was re-run on `5a9029f0`: **PASS**, 9 checks at
each size, 0 browser errors, `srcChanges` empty (`browser/f02-rfi-register-at-5a9029f0.json`, captures under
`runs-f02-rfi-register-at-5a9029f0/`; `05-result-superseded.png` read at both sizes). Proposed re-pin text, replacing the
`cd1ef9e8` one if both branches are merged: Re-run and pinned 2026-10-29 (w-field): PASS in headless Chrome at desktop 1280x800 and
tablet 834x1112 with real pointer and keyboard events, 0 browser errors. Code commit `5a9029f0`. Code:
`src/studio/industries/projectRecords.ts`; `src/studio/industries/IndustryDraftWorkbench.tsx`;
`src/studio/industries/construction/rfiRegister.ts`; `src/studio/industries/construction/constructionForm.ts`;
`src/studio/industries/construction/ConstructionDraftPanel.tsx`; `src/studio/industries/construction/ConstructionDraftResult.tsx`;
`src/studio/industries/construction/constructionForm.test.ts`. Re-proof: `proof/growth/2026-10-29-field-F-02/README.md`.

## Re-run and re-pin on `e059ec5c` (F-03 branch, on top of F-05 and F-04)

The same journey was re-run on `e059ec5c`: **PASS**, 9 checks at each size, 0 browser errors, `srcChanges` empty
(`browser/f02-rfi-register-at-e059ec5c.json`, captures under `runs-f02-rfi-register-at-e059ec5c/`; `05-result-superseded.png` read).
Proposed re-pin text, replacing the earlier ones if this branch is merged: Re-run and pinned 2026-10-29 (w-field): PASS in headless
Chrome at desktop 1280x800 and tablet 834x1112 with real pointer and keyboard events, 0 browser errors. Code commit `e059ec5c`.
Code: `src/studio/industries/projectRecords.ts`; `src/studio/industries/IndustryDraftWorkbench.tsx`;
`src/studio/industries/construction/rfiRegister.ts`; `src/studio/industries/construction/constructionForm.ts`;
`src/studio/industries/construction/ConstructionDraftPanel.tsx`; `src/studio/industries/construction/ConstructionDraftResult.tsx`;
`src/studio/industries/construction/constructionForm.test.ts`. Re-proof: `proof/growth/2026-10-29-field-F-02/README.md`.

## Re-run and re-pin on `98401dcf` (F-06 branch, on top of F-03)

The same journey was re-run on `98401dcf`: **PASS**, 9 checks at each size, 0 browser errors, `srcChanges` empty
(`browser/f02-rfi-register-at-98401dcf.json`, captures under `runs-f02-rfi-register-at-98401dcf/`; `05-result-superseded.png` read).
Proposed re-pin text, replacing the earlier ones if this branch is merged: Re-run and pinned 2026-10-29 (w-field): PASS in headless
Chrome at desktop 1280x800 and tablet 834x1112 with real pointer and keyboard events, 0 browser errors. Code commit `98401dcf`.
Code: `src/studio/industries/projectRecords.ts`; `src/studio/industries/IndustryDraftWorkbench.tsx`;
`src/studio/industries/construction/rfiRegister.ts`; `src/studio/industries/construction/constructionForm.ts`;
`src/studio/industries/construction/ConstructionDraftPanel.tsx`; `src/studio/industries/construction/ConstructionDraftResult.tsx`;
`src/studio/industries/construction/constructionForm.test.ts`. Re-proof: `proof/growth/2026-10-29-field-F-02/README.md`.

## Re-run and re-pin on `9131a19c` (F-11 branch, on top of F-06)

The same journey was re-run on `9131a19c`: **PASS**, 9 checks at each size, 0 browser errors, `srcChanges` empty
(`browser/f02-rfi-register-at-9131a19c.json`, captures under `runs-f02-rfi-register-at-9131a19c/`; `05-result-superseded.png` read).
Proposed re-pin text, replacing the earlier ones if this branch is merged: Re-run and pinned 2026-10-29 (w-field): PASS in headless
Chrome at desktop 1280x800 and tablet 834x1112 with real pointer and keyboard events, 0 browser errors. Code commit `9131a19c`.
Code: `src/studio/industries/projectRecords.ts`; `src/studio/industries/IndustryDraftWorkbench.tsx`;
`src/studio/industries/construction/rfiRegister.ts`; `src/studio/industries/construction/constructionForm.ts`;
`src/studio/industries/construction/ConstructionDraftPanel.tsx`; `src/studio/industries/construction/ConstructionDraftResult.tsx`;
`src/studio/industries/construction/constructionForm.test.ts`. Re-proof: `proof/growth/2026-10-29-field-F-02/README.md`.

## Re-run and re-pin on `f49b04b9` (F-01 branch: integration `c3f7cbc1` + this stack `4e1a96bf` + B-05 `5bf54535` + F-01)

F-01's code commit changes four files F-02 lists (`IndustryDraftWorkbench.tsx`, `constructionForm.ts`, `ConstructionDraftPanel.tsx`,
`ConstructionDraftResult.tsx`), so `proof-expiry --register` marks F-02 expired there. The same journey was re-run on `f49b04b9`:
**PASS**, 9 checks at each size, 0 browser errors, `srcChanges` empty (`browser/f02-rfi-register-at-f49b04b9.json`, captures under
`runs-f02-rfi-register-at-f49b04b9/`; desktop `05-result-superseded.png`, tablet `02-rfis-linked.png` and `07-after-reload.png`
read). Proposed re-pin text, replacing the earlier ones if this branch is merged: Re-run and pinned 2026-10-29 (w-field): PASS in
headless Chrome at desktop 1280x800 and tablet 834x1112 with real pointer and keyboard events, 0 browser errors. Code commit
`f49b04b9`. Code: `src/studio/industries/projectRecords.ts`; `src/studio/industries/IndustryDraftWorkbench.tsx`;
`src/studio/industries/construction/rfiRegister.ts`; `src/studio/industries/construction/constructionForm.ts`;
`src/studio/industries/construction/ConstructionDraftPanel.tsx`; `src/studio/industries/construction/ConstructionDraftResult.tsx`;
`src/studio/industries/construction/constructionForm.test.ts`. Re-proof: `proof/growth/2026-10-29-field-F-02/README.md`.

## Re-run and re-pin on `5dccf8ff` and `334d1641` (F-14, on top of F-01 on the same branch)

F-14's code changes `constructionForm.ts`, `ConstructionDraftPanel.tsx`, `ConstructionDraftResult.tsx` and `constructionForm.test.ts`, which F-02 lists. The
same journey was re-run on `5dccf8ff`: **PASS**, 9 checks at each size, 0 browser errors, `srcChanges` empty
(`browser/f02-rfi-register-at-5dccf8ff.json`, captures under `runs-f02-rfi-register-at-5dccf8ff/`; desktop
`05-result-superseded.png` and tablet `07-after-reload.png` read). F-14's last code commit, `334d1641`, changes
`ConstructionDraftPanel.tsx` again, so the journey was run once more on `334d1641`: **PASS**, 9 checks at each size, 0 browser
errors, `srcChanges` empty (`browser/f02-rfi-register-at-334d1641.json`, captures under `runs-f02-rfi-register-at-334d1641/`;
desktop `05-result-superseded.png` read). The harness now removes its throwaway browser profile when it
finishes (it left them behind before); the journey itself is unchanged. Proposed re-pin text, replacing the `f49b04b9` one if
this branch is merged: Re-run and pinned 2026-10-29 (w-field): PASS in headless Chrome at desktop 1280x800 and tablet 834x1112
with real pointer and keyboard events, 0 browser errors. Code commit `334d1641`. Code: `src/studio/industries/projectRecords.ts`;
`src/studio/industries/IndustryDraftWorkbench.tsx`; `src/studio/industries/construction/rfiRegister.ts`;
`src/studio/industries/construction/constructionForm.ts`; `src/studio/industries/construction/ConstructionDraftPanel.tsx`;
`src/studio/industries/construction/ConstructionDraftResult.tsx`; `src/studio/industries/construction/constructionForm.test.ts`.
Re-proof: `proof/growth/2026-10-29-field-F-02/README.md`.

## Re-run and re-pin on `3fe46217` (review fixes for findings 11, 6 and 8, on wave 11 integration `bdf0a98c`)

The review-fix branch `feature/field-review-fixes` changes `projectRecords.ts`, `IndustryDraftWorkbench.tsx` and
`constructionForm.ts`, which this row lists. The same journey was re-run on `3fe46217`: **PASS**, 9 checks at each size, 0 browser
errors, `srcChanges` empty (`browser/f02-rfi-register-at-3fe46217.json`, captures under `runs-f02-rfi-register-at-3fe46217/`;
tablet `05-result-superseded.png` read). Proposed re-pin text if this branch is merged: Re-run and pinned 2026-10-29 (w-field):
PASS in headless Chrome at desktop 1280x800 and tablet 834x1112 with real pointer and keyboard events, 0 browser errors. Code
commit `3fe46217`. Code: `src/studio/industries/projectRecords.ts`; `src/studio/industries/IndustryDraftWorkbench.tsx`;
`src/studio/industries/construction/rfiRegister.ts`; `src/studio/industries/construction/constructionForm.ts`;
`src/studio/industries/construction/ConstructionDraftPanel.tsx`; `src/studio/industries/construction/ConstructionDraftResult.tsx`;
`src/studio/industries/construction/constructionForm.test.ts`. Re-proof: `proof/growth/2026-10-29-field-F-02/README.md`.

## Re-run on `e0e05f81` (chief points 1 and 2, `feature/field-photo-bytes`)

That branch changes `constructionForm.ts` and `ConstructionDraftResult.tsx`, which this row lists (punch evidence, report
attachments, observation photos and three result notes; the RFI code is untouched). The same journey was re-run unchanged on
`e0e05f81`, the branch merged with integration `3d714f1b` (wave 13a): **PASS**, 9 checks at each size, 0 browser errors,
`srcChanges` empty (`browser/f02-rfi-register-at-e0e05f81.json`, captures under `runs-f02-rfi-register-at-e0e05f81/`; tablet
`05-result-superseded.png` read). Proposed re-pin text if that branch
is merged: as in the re-pin above, with code commit `e0e05f81` (the merged tip run) and the re-proof
`proof/growth/2026-10-29-field-photo-bytes/README.md` added.

## Re-run on `1b721b25` (T-15: a classification in use cannot be removed, `feature/takeoff-t15-classification-in-use`)

That branch changes `IndustryDraftWorkbench.tsx`, which this row lists. It adds one memo and one prop for the Quantity classification
worksheet; the construction worksheet is untouched. The same journey was re-run unchanged on `1b721b25`, from integration `418c96e9`
(wave 18): **PASS**, 9 checks at each size, 0 browser errors, `srcChanges` empty.
- Record: `browser/f02-rfi-register-at-1b721b25.json`; captures under `runs-f02-rfi-register-at-1b721b25/`; tablet
  `05-result-superseded.png` read.
- Proposed re-pin text, if that branch is merged: as in the re-pin above, with code commit `1b721b25` and the re-proof
  `proof/growth/2026-10-30-t15-classification-in-use/README.md` added.
