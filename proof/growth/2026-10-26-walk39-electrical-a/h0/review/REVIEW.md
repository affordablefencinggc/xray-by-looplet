# Walk 39 item A baseline review

Date: 2026-10-26
Branch: feature/electrical-walk39-a
Reviewed base: 42509239227841c37b67c570695ab6be51475f47
Rows: N-01 and N-03 (both remain partial)

## N-01: identity check with no plans

Acceptance text reviewed: circuit identity is consistent across drawings and schedules.

Read:
- src/studio/industries/electrical/circuitRegistry.ts
- src/studio/industries/electrical/electricalForm.ts
- src/studio/industries/electrical/ElectricalDraftResult.tsx

Run: the existing full source suite passed with exit code 0. The headless Walk 39 replay entered six synthetic circuits with no drawing or schedule rows, then calculated the worksheet at 1280x800 and 834x1112.

Observed on both sizes: the identity result says the lists do not agree and emits twelve per-circuit misses (one drawing and one schedule miss for each circuit). With no documents listed, those comparisons cannot happen. Required outcome: show exactly one no-document sentence and no comparison failures.

Evidence:
- h0/red/desktop/replay-desktop.json, step 7
- h0/red/tablet/replay-tablet.json, step 7
- h0/red/desktop/w39-07-calculate-totals-desktop.png
- h0/red/tablet/w39-07-calculate-totals-tablet.png

## N-03: voltage-drop refusal and section isolation

Acceptance text reviewed: selected assumptions reproduce a checked calculation.

Read:
- src/studio/industries/electrical/electricalForm.ts
- src/studio/industries/electrical/voltageDrop.ts
- src/studio/industries/electrical/ElectricalDraftPanel.tsx
- src/studio/industries/electrical/ElectricalDraftResult.tsx

Run: after a complete totals and diagram result, the replay entered a synthetic 400 V, 10.4 A, 32 m, 5.0 mV/A/m and 5% run, left its five source references blank, and pressed Calculate electrical draft.

Observed on both sizes: only "Run 1 nominal voltage: enter the source reference for this value" is named. The previous result count is zero, so the unrelated totals and diagram disappear. With all five source references supplied, the replay reports 1.664 V and 0.416%, matching 5.0 x 10.4 x 32 / 1000 and 1.664 / 400 x 100. This review does not validate cable suitability.

Evidence:
- h0/red/desktop/replay-desktop.json, steps 9 and 10
- h0/red/tablet/replay-tablet.json, steps 9 and 10
- h0/red/desktop/w39-09-voltage-drop-refused-without-sources-desktop.png
- h0/red/tablet/w39-09-voltage-drop-refused-without-sources-tablet.png

## N-01: diagram fit and direction

Read:
- src/studio/industries/electrical/singleLineDiagram.ts
- src/studio/industries/industryDrafts.css

Run: the same headless replay measured the SVG against its visible container at both sizes.

Observed: the SVG remains 1100 px wide; only 494 px is visible on desktop and 724 px on tablet. The tablet image shows "Ways 2, 3, 4 on SB-2 - RG1" in full; desktop loses the right side because the fixed-width SVG is inside a horizontal scroller. The source connector path begins at the source node and ends at the board node with marker-end; the headless capture visibly points source -> board already. Keep this direction with a regression assertion; no geometry reversal is required.

Evidence:
- h0/red/desktop/replay-desktop.json, step 8
- h0/red/tablet/replay-tablet.json, step 8
- h0/red/desktop/w39-08-single-line-diagram-desktop.png
- h0/red/tablet/w39-08-single-line-diagram-tablet.png

## Limits

The replay uses synthetic entries only and local headless Chromium. Its three console 404 messages were traced to the unauthenticated dev request GET /api/auth/get-session; there were no page exceptions. The 404 is recorded and is not treated as proof of a clean console. No phone, production, native, hardware, standards, or qualified-review claim is made.

