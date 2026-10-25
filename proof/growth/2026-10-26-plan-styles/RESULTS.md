# How well does the plan tracer read different drafting styles?

Date: 2026-10-25 (folder dated 2026-10-26 at the chief's request). Evidence only: no source file was changed, no register row ticked, no approval claimed. Headless Playwright only, desktop 1280x800, dev server on port 8080. Jev review is pending.

## What was tested

One synthetic house plan drawn six ways, as raw PDF by `fixture/make-styles.mjs` (same room layout and the printed note "SCALE 1:100 @ A3" as the always-ask fixture). The true plan has **8 wall segments and 3 openings**, wall thickness 6 pt (about 212 mm at 1:100). Each PDF went through:

1. the engine directly: `PYTHONPATH=engine/python python -B -m xray.plan_trace_protocol` with `{pdfBase64, sha256, name}` on stdin (`fixture/engine-run.mjs`);
2. the app: open the drawing, Visualise > Existing building visualisation, wait for the trace (the harness is not committed; the numbers below are from the page and from the `/api/plan-trace` response the page received).

| Style | Drawing | Engine walls / openings (true 8 / 3) | App: walls / openings, model builds? | What the person sees when it does not build |
|---|---|---|---|---|
| A | solid black filled bands (the known-good style) | 8 / 3, read mode "poche" | 8 / 3, model builds (wireframe walls, openings, hip roof) | not applicable |
| B | two thin parallel lines, nothing between, ends open (double line) | 8 / 3, read mode "outline" (8 from open pairs) | 8 / 3, model builds | not applicable |
| C | closed outline rectangle per wall with diagonal hatch lines between | 8 / 3, read mode "outline" (8 from closed bands) | 8 / 3, model builds | not applicable |
| D | single thick stroked centre line, 6 pt wide, no fill | engine error, no scene | no model, HTTP 422 | see below |
| E (extra) | single thin 0.5 pt centre line | engine error | no model, HTTP 422 | see below |
| G (extra) | solid filled bands in light grey (0.7) instead of black | engine error | no model, HTTP 422 | see below |

Counts match the truth exactly for A, B and C. The "walls found" numbers are of the 8 true segments, not of a messy real plan: these are clean synthetic drawings, so B and C are best cases.

## What the person sees when it fails (D, E and G, identical text)

On the Visualise page, where the model would be:

- "No automatic 3D plan model is available yet. The reason is shown below; the 2D source lines remain available."
- "No calibrated plan sheet produced traceable wall geometry. The 2D source drawing remains available. The original drawing and quantity takeoff are unchanged."
- the 2D source lines are shown (the page says "8 paths", "16 source segments" for D and E, "40 source segments" for G) and the buttons Interactive 3D, 2D source lines, Regenerate from current PDF, Zoom, Fit, Compare original stay. The thick strokes of D appear as hairlines in the 2D view (capture `captures/style-D-thick-stroke-no-model-desktop.png`).

Verdict on the message:
- **Not silent.** The person is told there is no 3D model and that the original drawing and quantities are unchanged.
- **Not actionable.** It does not say why (the walls are strokes, or too pale, or too thick), it does not say what kind of drawing would work (dark filled wall shapes, or closed or paired outlines 60 to 400 mm apart), and it does not point to what to do instead (trace in Takeoff, draw in Design). "No calibrated plan sheet" also reads as if the scale were the problem, but in all three failing files the scale (printed 1:100) was read fine; the scale is the same in A, B and C, which work.
- The three failing files show the same wording whether the cause is stroke, pale fill or something else.

## Extra engine-only sweep (fixture/engine-sweep.mjs, same plan, one change each)

| Variant | Result |
|---|---|
| filled walls, grey 0.1 | 8 / 3, poche |
| filled walls, grey 0.3 | 8 / 3, poche |
| filled walls, grey 0.5 | fails |
| (style G above, grey 0.7) | fails |
| black filled, 4 pt wall (141 mm) | 8 / 3, poche |
| black filled, 12 pt wall (about 420 mm) | fails |
| closed outline rectangle per wall, no hatch | 8 / 3, outline (so the hatch in style C is neither needed nor a problem) |
| double line with a 12 pt gap (about 420 mm), open ends | fails |
| single stroked line 2 pt wide (about 70 mm) | fails |

Reading: the tracer takes a filled shape only if the fill is dark (between 0.3 and 0.5 grey the engine stops reading it), takes a wall only if its thickness is within a band (141 mm and 212 mm read, 420 mm does not; the app text elsewhere says 60 to 400 mm), and reads outlines or pairs of lines as walls when they form that thickness. A stroked single line is never a wall, however thick or thin it is drawn.

## What this says to build next for "any PDF plan makes a 3D model"

Measured gaps, in the order a person is likely to meet them:
1. Single-line (stroked) walls are not read at all (styles D and E, any width tested). Needs a rule that treats a stroke of a wall-like width as a wall, and for a hairline centre line an explicit, stated thickness assumption that the person confirms.
2. Pale or tinted wall fills fail from about 0.5 grey; many real plans use mid-grey or coloured poche.
3. Walls thicker than about 400 mm (thick masonry, or a double line drawn wide) fail with no wording about thickness.
4. The failure message does not name the cause or the way out. A message that says what was found (for example "8 stroked lines, 0 filled or paired wall shapes; no wall-thickness shape found") and what to do next would turn a dead end into a next step.

Not tested: hatched fills with no outline, walls drawn as rotated (not axis-aligned) shapes, curved walls, several walls built from one long stroked polyline, scanned (image) plans, layers or colour-coded walls, multi-sheet sets, and real customer drawings (none is used or committed here).

## Files

- `fixture/make-styles.mjs` writes the six PDFs; `fixture/Plan-Style-A-Solid-Fill.pdf`, `-B-Double-Line`, `-C-Hatched-Outline`, `-D-Thick-Stroke`, `-E-Thin-Single-Line`, `-G-Light-Grey-Fill`.
- `fixture/engine-run.mjs` runs the six files through the engine; `fixture/engine-sweep.mjs` runs the sweep table.
- Captures (opened by me): `captures/style-B-double-line-model-built-desktop.png` (model built), `captures/style-D-thick-stroke-no-model-desktop.png` and `captures/style-G-light-grey-no-model-desktop.png` (the failure text and the 2D lines). The other captures from the run were not opened and are not committed.
