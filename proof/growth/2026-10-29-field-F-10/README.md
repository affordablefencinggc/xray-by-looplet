# F-10 Approved crew hours reconciled with measured work package quantities (w-field, 2026-10-29)

Requirement: **F-10 Crew timesheets and productivity** - Approved hours reconcile work package quantities.

Before: partial (2026-10-24). Remaining was "There is no approval step: 'approved hours' are not modelled, so the hours are
whatever is typed. The installed quantity is typed, not read from a work package or measured evidence. No attendance is
verified." This package closes the first two. The register status is the chief's call; nothing here claims verified, and Jev
review is pending.

## What changed (code commit `ac6cc740`, branch `feature/field-f10-timesheets-approved`, on top of F-13 `1642a612`)

- `construction/crewTimesheets.ts`: a timesheet entry may carry `approvedBy` and `approvedOn`. Hours count as approved only when
  both are given, the approver is not the worker and the approval is dated on or after the day worked. Each cost code now shows
  total, approved and not-approved hours, and productivity is the installed quantity per approved hour (Unknown, never zero,
  without an installed quantity or approved hours). New findings: `approved-before-worked`, `self-approved`,
  `approval-incomplete`; such hours are still totalled but not approved. This is a deliberate change of meaning: before,
  productivity divided by all typed hours.
- `construction/constructionForm.ts`: the entry form has the two approval fields and an output (cost code) has `takeoffItemId`;
  all default to empty, so old drafts open unapproved and unlinked. A linked cost code reads its installed quantity from the
  project's takeoff item (in thousandths; counted as the Takeoff screen counts it, through the F-13 `projectTakeoff.ts` records);
  anything typed is not used. A missing item, a drawing whose measurements cannot count yet, nothing measured, a unit mismatch
  (never converted) and uncounted measurements are each said in a sentence (`constructionIssueText.ts`) and leave the installed
  quantity and productivity Unknown (uncounted measurements only add the note).
- `ConstructionDraftPanel.tsx`: "Timesheet approved by" and "Timesheet approved date" per entry; "Output measured by" per cost
  code, a list of the project's takeoff items plus "Typed below (not from the project's takeoff)"; when linked, the unit and
  installed quantity fields are replaced by "Unit m and the installed quantity come from the linked takeoff item."
  `ConstructionDraftResult.tsx`: "N hours in total, M approved"; columns Hours, Approved, Not approved, Unit, Installed (with
  "measured: takeoff item"), Per approved hour.
- Tests: in the existing `crewTimesheets.test.ts` (3 new, the first test now approves its entries) and
  `constructionTimesheetForm.test.ts` (4 new, the first test now approves its entries). No new test file.

## Tests first and red

- Written before the code: `unit/crewTimesheets-red-before-fix.txt` (7 pass, 4 fail) and
  `unit/constructionTimesheetForm-red-before-fix.txt` (5 pass, 5 fail).
- Breaking the fix on purpose (the self-approval check disabled): `unit/crewTimesheets-red-fix-broken.txt` (1 fail). Restored:
  11 of 11 and 10 of 10 (`unit/*-green.txt`).

## Browser journey (`browser/f10-approved-hours.mjs`)

Installed Chrome, headless, a fresh on-disk profile per run, desktop 1280x800 and tablet 834x1112. Pointer events on the drawing
(`page.mouse`, trusted); locator clicks, typing and native select choice for the forms. Dev server 127.0.0.1:8137 from this clone
at `ac6cc740` (evidence `source.commit`, `srcChanges` empty). Fixture: the synthetic T-11 room drawing already in the repository
(`proof/growth/2026-10-22-t11-stock-lengths-packs/fixture/Synthetic-T11-Room.pdf`).

1. Takeoff: lock the scale (400 pt = 10 m), name "Framing installed" (length), trace Runs along the 10 m top wall and the 7.5 m
   right wall and assign both to it.
2. Construction worksheet > Crew timesheets: FRAME entries on 2026-10-20 - E1 Sam 8 h approved by Foreman 2026-10-20; E2 Alex
   6 h approved by Foreman 2026-10-21; E3 Jo 3 h "approved" by Jo; E4 Kim 2 h not approved. Output 1: FRAME, "Output measured
   by" = "Framing installed (m)".
3. Calculate: "19 hours in total, 14 approved."; FRAME 19 / 14 / 5 / m / "17.5 (measured: Framing installed)" / 1.25; and
   "Timesheet entry E3 is approved by Jo, the worker it is for. Its hours are not counted as approved."
4. Approve E4 (Foreman, 2026-10-22). The result clears on the edit; Calculate: "19 hours in total, 16 approved."; FRAME
   19 / 16 / 3 / m / 17.5 / 1.094.
5. Reload: the approvals and the link are kept and the result is the same.

Result `browser/f10-approved-hours.json`: **PASS**, 5 checks and 5 captures at each size, 0 browser errors.

### Expected red

The same journey with the self-approval check disabled (`browser/f10-approved-hours-expected-red.json`, captures under
`runs-f10-approved-hours-expected-red/`): **FAIL** at step 3 on desktop, as it should: the worksheet counted Jo's own approval
(17 approved, 1.029 per approved hour) and reported no issue. (The red run stops at its first failure.)

### Captures (all read)

`runs/desktop-1280x800/` and `runs/tablet-834x1112/`:

- `01-takeoff-measured.png`: the room drawing with the scale locked and both runs (Run 02 selected, 7.50 m; Run 01 10.00 m).
- `02-entries-and-link.png`: entry 4 (Kim, approval blank) and Output 1 with "Framing installed (m)" chosen and the linked note.
- `03-result.png`: 19 hours, 14 approved; the FRAME row; Jo's self-approval sentence.
- `04-after-approval.png`: 19 hours, 16 approved; 1.094 per approved hour.
- `05-after-reload.png`: the same after a reload.

An earlier run of this harness left the native list of "Output measured by" drawn open in capture 02 (the click opens it and
the capture came straight after the choice); the harness now presses Escape after each choice, and the captures above were
read again. No overflow or clipped control seen at either size.

## Numbers checked by hand

- Installed: 10 m + 7.5 m = 17.5 m (0.025 m per pt; 400 pt and 300 pt walls).
- Hours: 8 + 6 + 3 + 2 = 19. Approved first: E1 8 (same day) + E2 6 (next day) = 14; E3 is Jo's own approval and E4 has none,
  so 3 + 2 = 5 not approved. Productivity 17.5 / 14 = 1.25.
- After approving E4: 8 + 6 + 2 = 16 approved, 3 not; 17.5 / 16 = 1.09375, shown to three places as 1.094.

## Gates on `ac6cc740`

- `node scripts/run-src-tests.mjs`: 5073 tests, 5072 pass, 0 fail, 1 skipped.
- `npx tsc --noEmit`: exit 0. `npm run build`: exit 0.
- Planning suites (assessment, audit-crosswalk, audit-reference-lock, evidence-paths, industry-work coordination): 34 pass, 0 fail.
- `node scripts/proof-expiry.mjs --register`: 44 ticked rows current, 0 expired; 15 verified rows current.
- The F-02 and F-13 journeys were re-run on `ac6cc740` (this tip changes files both list): both PASS, 0 browser errors,
  `srcChanges` empty (`proof/growth/2026-10-29-field-F-02/browser/f02-rfi-register-at-ac6cc740.json`,
  `proof/growth/2026-10-29-field-F-13/browser/f13-claims-measured-at-ac6cc740.json`; captures under `runs-...-at-ac6cc740/`, the
  result captures read at both sizes). If F-02, F-13 and F-10 are merged together, all three can cite Code commit `ac6cc740`.

## Limits (stated, not hidden)

- An approval is a typed name and date: there is no sign-in, so nothing proves who approved. No attendance is verified.
- The installed quantity is the active drawing's takeoff for the linked item (as F-13): not summed across drawings or issues.
- No standard is encoded, no qualified review has been done and Jev review is pending; no production, native or hardware claim.

## Proposed register wording (for the chief)

> - [ ] **F-10 Crew timesheets and productivity** - Approved hours reconcile work package quantities. State: partial (re-assessed
> 2026-10-29, w-field; Jev review pending). The crew timesheets section totals hours per cost code in exact hundredths and
> records who approved each entry and when; hours count as approved only when approved by someone other than the worker on or
> after the day worked, and an early, self or half-entered approval is reported and not counted. Productivity is the installed
> quantity per approved hour (Unknown, not zero, without either), and a cost code's installed quantity is read from the project's
> takeoff item chosen from a list, counted as the Takeoff screen counts it, instead of typed. Proved at desktop 1280x800 and
> tablet 834x1112 with real pointer events on the drawing in headless Chrome, 0 browser errors, 10 captures read, with a green
> run and an expected-red run: 19 hours, 14 approved, 17.5 m measured, 1.25 m per approved hour, then 16 approved and 1.094.
> Remaining: an approval is a typed name and date (no sign-in), no attendance is verified, and the installed quantity is the
> active drawing's takeoff. No standard is encoded, no qualified review has been done and Jev review is pending; no production,
> native or hardware claim. Code commit `ac6cc740`. Code: `src/studio/industries/construction/crewTimesheets.ts`;
> `src/studio/industries/construction/constructionForm.ts`; `src/studio/industries/construction/ConstructionDraftPanel.tsx`;
> `src/studio/industries/construction/ConstructionDraftResult.tsx`; `src/studio/industries/projectTakeoff.ts`;
> `src/studio/industries/construction/crewTimesheets.test.ts`; `src/studio/industries/construction/constructionTimesheetForm.test.ts`.
> Proof: `proof/growth/2026-10-29-field-F-10/README.md`.
