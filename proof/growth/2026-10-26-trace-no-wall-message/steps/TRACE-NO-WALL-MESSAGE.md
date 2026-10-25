# When no walls are found, the tracer says what the sheet contains and what to do

From the independent drafting-styles walk (`proof/growth/2026-10-26-plan-styles/RESULTS.md`, commit c634daf3): the tracer reads walls drawn as solid fills, as double thin lines and as hatched outlines, and fails on single stroked lines, pale fills and very thick walls. The failure was not silent but it was not actionable: "No calibrated plan sheet produced traceable wall geometry" named no cause, said nothing about which drawings are read, nothing about what to do, and read like a scale problem although the scale had been read fine.

## What changed

- `engine/python/xray/plan_trace_protocol.py`: `describe_no_walls` counts, on the best candidate sheet, the stroked-line shapes, the dark filled shapes and the pale or tinted filled shapes (near-white fills are the background panels behind text and are ignored), and builds the refusal from them: the scale was read; walls are read as dark filled bands 60 to 400 mm thick or as pairs of parallel lines 60 to 400 mm apart; what the sheet has; that single lines, pale fills and walls over 400 mm are not read yet; and that the walls can be traced by hand in Takeoff or drawn in Design, with the 2D lines still available. A sheet with only pictures is called a scanned picture; a sheet with no shapes is said to have none.
- Only the plain "No wall bands found" outcome gets this explanation. Any other refusal (a limit, a bad roof note) keeps its own reason in the old wording, so a different failure is never blamed on the drawing style.

## Proof

- Python: seven new cases in `engine/python/xray/test_plan_trace_protocol.py` (21 tests in the file, all pass): counts by kind, white panels ignored, the busiest checked page described, a scan and an empty sheet named, unchecked pages ignored, the explanation used for no wall bands, and any other refusal keeping its own reason. Against the old code the new tests fail on the missing function.
- Engine on the styles walk's fixtures (`proof/growth/2026-10-26-plan-styles/fixture/`): A solid fill, B double line and C hatched outline still build with 8 wall runs and 3 openings; D (thick stroke) and E (thin single line) now say "8 stroked-line shapes, 0 dark filled shapes and 0 pale or tinted filled shapes"; G (light grey) says "0 stroked-line shapes ... 8 pale or tinted filled shapes".
- Browser, desktop 1280x800 and tablet 834x1112 (`browser/no-wall-message.json`, `runs/`): D and G show the new message and no model, with the 2D lines still shown; A still builds ("8 wall runs"). Capture inspected: `runs/desktop-1280x800/D-thick-stroke.png`.
- Red run against the build without the change (`browser/no-wall-message-red.json`): D shows the old wording and none of the counts, so the journey fails at its first check.

## Limits

- It describes the sheet; it does not yet read single-line, pale-fill or thick walls. That is the build-next list of the styles walk and is a separate piece of work.
- The counts are of shapes, not of walls; a drawing with many dark fills that are not wall-thick still says "none of them reads as a wall" without saying why.
- Only the candidate sheet with the most shapes is described; a multi-sheet set where the plan is a different sheet could be described by the wrong sheet in rare cases.
- No Jev review, no production or native claim.
