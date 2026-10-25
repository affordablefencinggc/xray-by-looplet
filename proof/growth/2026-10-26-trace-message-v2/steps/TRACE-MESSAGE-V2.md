# Refusal wording, second pass (from the independent checker's re-walk 29)

The checker (chat xray-engine-48, `proof/growth/2026-10-24-chrome-checklist/RESULTS.md` "Re-walk 29", commit 5df698d0 in its clone) walked the first version of the no-walls refusal (merged c3e5e4f2) against the six plan-styles PDFs and four edge PDFs of its own, and found it still misleading in eight ways. This fixes seven of them. The eighth, the checker's side note, is listed under Limits.

## What changed

Tracer message (`engine/python/xray/plan_trace_protocol.py`, `describe_no_walls`):
- The dark/pale cut is now the engine's own (`FILL_LUMINANCE_MAX`, 0.5) instead of a private 0.2, so a 0.3-grey wall is "dark", as the engine treats it (checker point 5).
- A dark fill that is not a 60 to 400 mm band now says so: "None of the dark filled shapes is a band 60 to 400 mm thick: thicker or thinner walls are not read yet" (point 6, and point 5's real cause). Pale-only, stroke-only and mixed sheets each get their own sentence.
- A thick stroke no longer reads as contradicting what the person sees: "Stroked lines, even thick ones, count as single lines and are not read as walls yet" (point 1).
- It states the scale actually read ("A 1:100 scale was read") and tells the person to enter that ratio in Takeoff (point 2: Takeoff did not know the tracer's scale).
- The next steps name what the tools really do: "in Takeoff set the scale and measure with Run (that prices the work but makes no 3D model), or draw the building in Design > Architectural workspace, which shows it in 3D" (point 3).
- A scan or an empty sheet says so, says nothing about a scale having been read, and no longer promises the 2D lines (point 4).

Screen (`src/studio/LiveWireframeViewer.tsx`, `src/studio/planTraceGate.ts`):
- The long reason shows once in Interactive 3D: the empty-model box now says "The reason is in the message above." (point 7).
- The paragraph describing a successful trace and roof is hidden while a refusal is showing (point 8 of the checker's list, the "first paragraph above the message").
- "The 2D source lines remain available" is said only when the sheet has paths (point 4).

## Proof

- Python: 24 tests in `engine/python/xray/test_plan_trace_protocol.py` pass (10 for the explanation, including the engine's own luminance cut, the thick-wall sentence, the scale ratio and the scan and empty cases); the plan-trace Python tests as a group (90) pass.
- Engine on the fixtures: A still builds (8 wall runs); D, G and the new X1 (black 420 mm), X2 (0.3 grey 420 mm), X3 (picture only) and X4 (text only) give the wording above (generator `fixture/make-extra.mjs`).
- Browser, desktop 1280x800 and tablet 834x1112 (`browser/message-v2.json`, `runs/`): for D, G, X1, X2, X3 and X4 the wording matches the case, the reason appears exactly once in Interactive 3D and once in the 2D view, no success intro is shown, and the 2D lines are promised only for the sheets that have paths. Capture inspected: `runs/desktop-1280x800/X3-picture-only.png`.
- Red run against the build without the change (`browser/message-v2-red.json`): fails at the first case (the success intro and the old wording are still there).
- Still green at both sizes: the first no-wall message journey, always-ask, discovery, locked scale, framing messages and the roof-note-sheet journey. The real-plan guard (owner's plan, local only, never committed): the tracer still gives page 6, 25 wall runs, 13 openings, 4 roof faces.
- `npx tsc --noEmit` clean; `proof:expiry` checked after committing.

## Limits

- It describes the sheet; it does not read single-line, pale-fill or thick walls. That is Topic 4 (`codex-work/TOPIC-4-plan-to-3d.md`).
- Takeoff still opens UNCALIBRATED: the tracer's scale is not carried into Takeoff's calibration, so the message tells the person to enter the ratio. Carrying it over would be a feature, not wording.
- The checker's side note is not fixed here: on a successful model the first line can be an alert, "Wall framing could not be generated ... Wall wall-h-1 was not framed: 212 mm thick ... (and 8 more)", which shows internal ids and counts 11 walls against 8 wall runs. That is the framing messages and belongs to the framing work.
- Only the candidate sheet with the most shapes is described; a real scan with no text layer, a multi-sheet set and a screen reader were not tested.
- No Jev review, no production or native claim.
