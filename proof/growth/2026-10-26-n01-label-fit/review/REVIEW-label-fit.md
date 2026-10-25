# N-01 label-fit follow-up review

Reviewed: 2026-10-26
Branch: feature/electrical-n01-label-fit
Integration base: 33a8f43c5a2a2509746b9cead1abc6ac14b872ef
Requirement: N-01, circuit identity remains consistent across drawings and schedules. This item corrects only label shortening in the existing draft SVG.

## Current behavior

The integration code uses shortNodeText() in src/studio/industries/electrical/singleLineDiagram.ts. It derives a character limit with a fixed 0.72 em multiplier. The SVG label font is bold 12 px Arial; its detail font is regular 10 px Arial. The actual way-node text starts at x + 10, while the clip ends at x + width - 8, so the current way label has 152 px of usable text width at a 170 px node.

A baseline call to buildElectricalSingleLineDiagram() shortened these labels:

- Way 1 on SB-2 - PMP-3 -> Way 1 ... - PMP-3
- Way not assigned - SPR-4 -> Way no... - SPR-4
- Way 5 on SB-2 - X-9 -> Way 5 on... - X-9
- Ways MB-1 2, MB-1 3 - LGT-2 -> Ways M... - LGT-2

The 2026-10-24 checker walk-35 tablet capture screens/w35-labels-shortened-tablet.png confirms the information loss in the running app. Chromium canvas measurements in the SVG's configured font report 130.24 px, 147.58 px, 112.24 px, and 164.25 px respectively. The first three fit the current 152 px text width. The last needs a wider way node. The full source label Source - KITCHEN-RANGE-OV measures 173.34 px against the current 172 px source text width.

## Decision and proof plan

Replace the fixed character budget with an Arial average-glyph estimate and explicit margin. Return a whole label whenever its estimated width fits. When shortening is needed, retain the complete final circuit-id suffix whenever it fits, shorten only the preceding description, and retain the complete title.

Widen the source and way nodes enough for the measured checker labels to fit with a margin while preserving a visible connector gap to the next node. Confirm actual SVG text widths against the rendered clip widths in Chromium at desktop 1280x800 and tablet 834x1112.

Add a red-first unit test for the four checker labels, plus a genuinely long descriptive way label that must end in an ellipsis, keep its circuit id, and keep its full title. Run a headless Playwright baseline against this integration tip and a green proof against H0 at the two required viewports. Inspect every screenshot and record browser errors and failed resources.

N-01 stays partial and unchecked. The follow-up changes no register row and does not claim source-plan extraction, electrical compliance, independent calculation, production, native, or hardware validation.
