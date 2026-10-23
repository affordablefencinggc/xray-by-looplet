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

Model connectivity is not on this screen yet. (Bar schedule and load combinations were added later; see the additions below.)

## Addition: bar schedule section (24 Oct 2026)

Added a Bar schedule fieldset (bar sizes with mass per metre, bar marks with diameter, count and cut length) beside the member schedule. Draft saved earlier without bar fields still opens (zod defaults).

- Tests: structuralForm 17 of 17 including whole-number, maximum, blank-row, older-draft and 1.005 cases.
- Break-on-purpose: six breaks (whole-number check, maximum diameter, at-least-one-bar guard, blank-row skip, older-draft default, cut-length decimals) each turned a test red.
- Chrome journey extended: 12 mm x 13 bars = 27.3 m, order 28 m, 24.242 kg; 16 mm has no bar size so its mass and the total read Unknown, with the issue in a sentence; survives reload. 7 checks, 6 captures per viewport, 03b captures inspected.
- Also patched three plumbing harnesses to click Estimate inside the Main workflow bar (an ambiguous second Estimate button exists).

## Addition: load combinations section (24 Oct 2026)

Load cases (a magnitude, negative for an opposing action, or a mass with a supplied gravity), combinations, and a factor row per case per combination. Only typed factors are applied; no factor, gravity or standard is held. A combination with an unknown case, a repeated case or mixed units shows Unknown, never a total.

- Tests: structuralForm 20 and structuralIssueText 4, all pass; includes the 0.29 float trap and a mass-times-gravity case.
- Break-on-purpose: eight breaks (both magnitude and mass, neither, negative only for magnitude, zero refused, combination with no factors, unknown combination in a factor row, blank rows skipped, older-draft default) each turned a test red.
- Chrome: C1 = 1.2 x 10 + 1.5 x -3 = 7.5 kN; C2 names load case ZZ so its total reads Unknown; the unused load case LL is reported; survives reload. 8 checks and 7 captures per viewport, 03c captures inspected.

## Addition: model connectivity section (24 Oct 2026)

Nodes with positions (zero and negative allowed, three decimals, compared exactly as typed) and model members joining two nodes. Reports counts, connected parts, straight-line member lengths, and in words: a member naming a missing node, zero-length members, coincident nodes, unused nodes, separate parts, repeated ids. Assigns no section, support or load. The worksheet now covers all four structural engines (member schedule, bar schedule, load combinations, model connectivity); the "not covered" line above is out of date.

- Tests: structuralForm 25, structuralIssueText 5, all pass.
- Break-on-purpose: seven breaks (decimal check, coordinate range, three-decimal limit, need a node first, blank node rows, blank member rows, older-draft default) each turned a test red. A first draft of the coordinate regex lost its backslashes in the shell and refused every value; the tests caught it before any browser run.
- Chrome: 4 nodes, 3 members, 1 part, total length 12 (3, 4 and a 5 diagonal); M4 naming ZZ and the unused node D reported in words; survives reload. 9 checks and 8 captures per viewport, 03d captures inspected.
