# Structural worksheet: member schedule slice

Status: draft screen only. Nothing here checks a member, applies a load factor or certifies a design.
No register row is ticked by this slice.

## What was built

- `src/studio/industries/structural/structuralForm.ts`: form of strings, blank rows skipped, one plain sentence for the first bad row.
- `structuralIssueText.ts`: plain sentences for the three member-schedule issue kinds, with a raw-kind fallback.
- `StructuralDraftPanel.tsx` and `StructuralDraftResult.tsx`: the Member schedule fieldset and its result table.
- `draftStorage.ts` and `IndustryDraftWorkbench.tsx`: a `structural` draft slot and the "Structural - member schedule" option.

## Click path

Estimate > Costs & pricing > Industry worksheets > Worksheet list > Structural - member schedule.

## What the browser journey proves

Run: `node proof/growth/2026-10-22-structural-worksheet/browser/structural-worksheet.mjs` at desktop 1280x800 and tablet 834x1112, real Playwright locator clicks, installed Chrome, isolated profile.

1. The worksheet opens with no result.
2. UC (23.4 kg/m, three members, 7.5 m) gives order length 8 m and 175.5 kg.
3. PFC has no mass per metre: its mass and the total mass read Unknown, not zero.
4. Editing any input removes the result.
5. A half-filled member row is refused with "Member 5 section: enter the identifier." and no result beside it.
6. The draft survives a reload.

Result: PASS on both viewports, 0 browser errors. All 10 captures were inspected by eye.

## Gates run

- `node scripts/run-src-tests.mjs`: 165 pass, 0 fail.
- `npx tsc --noEmit`: clean.

## Not covered

Bar schedule, load combinations and model connectivity are not on this screen yet.
