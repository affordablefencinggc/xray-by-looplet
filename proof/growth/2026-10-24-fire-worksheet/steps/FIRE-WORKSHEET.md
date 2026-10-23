# Fire worksheet: sprinkler and hydrant schedule

Status: draft screen only. Nothing here designs a system, checks a spacing or certifies compliance. No register row is ticked by this slice (H-09 stays where the register has it); a qualified fire services designer must review before any use, and Jev review is pending.

## What was built

- `src/studio/industries/fire/fireForm.ts`: form of strings, blank rows skipped, one plain sentence for the first bad row.
- `fireIssueText.ts`: plain sentences for the seven issue kinds, with a raw-kind fallback.
- `FireDraftPanel.tsx`, `FireDraftResult.tsx` and `fireDrafts.css`: the schedule fieldset and the zone table, laid out so headers never break mid-word and the table fits at both sizes.
- `draftStorage.ts` and `IndustryDraftWorkbench.tsx`: a `fire` draft slot and the "Fire - sprinkler and hydrant schedule" option.

## Click path

Estimate > Costs & pricing > Industry worksheets > Worksheet list > Fire - sprinkler and hydrant schedule.

## What it does

Zones (id, floor area with a source reference, an optional pipe length with a source reference), sprinkler heads (id, zone, the coverage its designer or manufacturer states, with a source reference) and hydrants (id, zone). A zone is covered when the coverage stated for its heads adds up to at least its area (equal is covered), added in exact hundredths of a square metre. A zone with no heads is reported and never treated as covered. Pipe length shows Unknown when it was not recorded, never zero, and its order length rounds up to a whole metre. Heads and hydrants in a zone that is not listed are reported and not counted, as are repeated ids. Areas have at most two decimals and pipe lengths at most three; more is refused in words, not rounded.

No engine defect was found in `sprinklerSchedule.ts`: it was read for defects first and already uses exact integer arithmetic.

## What the browser journey proves

Run: `node proof/growth/2026-10-24-fire-worksheet/browser/fire-worksheet.mjs` at desktop 1280x800 and tablet 834x1112, real Playwright locator clicks, installed Chrome, isolated profile.

1. The worksheet opens with no result.
2. Z1 (100 m2, pipe 10.001 m) with heads of 60 and 30 m2 reads 90 m2, not covered, pipe order 11 m; Z2 (50 m2, no pipe recorded) with one 50 m2 head reads covered (equal is covered) with pipe Unknown; Z3 has no heads and is not covered.
3. Head H4 and hydrant HY2, in zone ZZ which is not listed, are reported in sentences.
4. Editing any input removes the result.
5. A half-filled zone is refused with "Zone 4 area: enter the value."
6. The draft survives a reload.

Result: PASS on both viewports, 0 browser errors, 6 checks and 5 captures each. All 10 captures were inspected.

## Gates run

- fire form and issue-text suites and the draft storage suite pass; full `node scripts/run-src-tests.mjs` 0 failures; `npx tsc --noEmit` clean.
- Break-on-purpose: ten breaks (need a zone, decimal check, above zero, decimal places, source reference, reference without a value, blank pipe is not recorded, blank zone rows, blank head rows, empty worksheet reports nothing) each turned a test red.

## Not covered

Only the sprinkler and hydrant schedule is on this screen. Hazard class, head spacing, density, hydraulics and water supply are not computed or judged here.
