# Topic 4: any PDF plan makes a 3D model (plan-to-3D coverage)

This is the owner's first priority: a person opens a PDF plan and gets a trustworthy 3D model of the building. Read `README.md` and `NEXT-LOT.md` first; the rules there apply. This topic is for a third Codex session, clone `C:\repos\xray-engine-codex-t3`, board name `codex-t3`.

## Where we are (measured, not guessed)

- The owner's own plan (a customer drawing, see the guard below) builds: sheet 6 of 14 picked automatically from 10 sheets, 25 wall runs, 13 openings, a hip roof at 15 degrees read from a notes sheet, scale 1:50 verified by the engine, and 568 framed timber parts. Its walls are solid black fills.
- The independent drafting-styles walk (`proof/growth/2026-10-26-plan-styles/RESULTS.md`, generator and six PDFs in `proof/growth/2026-10-26-plan-styles/fixture/`) drew the same house six ways. Read and built: A solid black fill, B double thin lines with nothing between, C closed outline with diagonal hatch. NOT read: D single thick stroked lines (any width), E single thin lines, G light-grey fills. Sweeps: grey fills 0.1 and 0.3 read, 0.5 fails; solid black walls 141 mm and 212 mm read, about 420 mm fails; a double line with a 420 mm gap fails; a stroked line never counts as a wall at any width tried.
- When a sheet has shapes but no walls the refusal now says what the sheet contains and which drawings are read (`describe_no_walls`, merged c3e5e4f2). It does not yet read those drawings. Not tested at all: hatch-only fills, rotated or curved walls, one long polyline for several walls, scans, colour- or layer-coded walls, multi-storey sets, and any real plan except the owner's.
- The chain: `engine/python/xray/source_wireframe.py` (`extract_pdf`: per path `fill`, `stroke`, `fillColor`, `commands`; stroke WIDTH is not recorded) feeds `engine/python/xray/plan_trace.py` (`wall_bands`, `open_wall_bands`, `merge_bands`, `traced_openings`, `rule_confirmed_window_openings`, `build_scene`), run through `engine/python/xray/plan_trace_protocol.py` (`trace_request`: scale from the engine or locked by the person in Takeoff, never guessed; roof notes; refusals), served by `src/lib/planTrace.server.ts` (`validatePlanTraceResult`, strict) and drawn by `src/studio/LiveWireframeViewer.tsx` and `SourceModelViewer.tsx`. Framing is `engine/python/xray/wall_framing_protocol.py`.

## Guards that must never break

1. The real-plan guard. The owner's plan is `C:\Users\danie\Documents\LOT 31 WARDOO STREET REV H.pdf`. It is a customer drawing: never copy it, never commit it or anything derived from it (captures, models, JSON), never describe it beyond these counts. Before EVERY delivery run it through `PYTHONPATH=engine/python python -B -m xray.plan_trace_protocol` (request `{pdfBase64, sha256, name}` on stdin, `PYTHONIOENCODING=utf-8`) and require: automatic selection of page 6, 25 wall runs, 13 openings, 4 roof faces, 1:50 verified. Put the numbers, not the plan, in the delivery note. If your change must move them, stop and say why in the note.
2. The scale is the engine's verified scale or one the person locked in Takeoff. Nothing in this topic guesses a scale.
3. Every result still passes `validatePlanTraceResult`; a new field is additive and optional, with an old-shape test. The TypeScript side, the strict schema and the framing protocol keep working for every existing fixture.
4. Honesty: any assumption the engine makes (a thickness, a threshold, a default height) is shown to the person in plain words next to the model and carried in the scene's `assumptions`; an estimated element never feeds takeoff quantities.
5. Evidence at 1280x800 and 834x1112, headless Playwright only, ASCII, synthetic fixtures only, no phone captures. Browser claims are walked, not assumed.

## Waves

Wave 0, the coverage matrix (do this first, it steers everything). Build a parametric generator for synthetic plans under `proof/growth/<date>-plan-coverage/fixture/` (extend `make-styles.mjs`): wall style (solid fill at luminance 0 to 1 in steps; double line with gaps 60 to 600 mm; hatch; single stroke at widths 0.25 to 12 pt), wall thickness 40 to 600 mm, orientation 0, 15, 30, 45 and 90 degrees, L-shaped and courtyard layouts, internal walls, door and window gaps of several widths, a second storey sheet. Each fixture records the true wall and opening counts. A sweep script runs every fixture through the engine and prints one table (style by thickness by rotation: walls found over true, openings found over true, refused or built, message). Commit the generator, a small subset of PDFs and the baseline table. Every later wave improves cells of this matrix and must not make any cell worse; show the matrix delta in the delivery note.

Wave 1, stroked single-line walls with a person-confirmed thickness. A drawing of single lines has no thickness to read, so the engine must be told one. Record the stroke width in the extractor (additive field, via pdfium's stroke-width call) and accept stroked segments as wall centrelines. Thickness is never guessed silently: like a locked scale, it is an optional request field the person supplies (a few presets such as 90, 110 and 140 mm and a typed value), and without it the answer is a plain "needs thickness" refusal, handled in the TypeScript side as an ordinary answer with a small card in Visualise that asks once and remembers per project. The model says "wall thickness set by you". Prove it on fixtures D and E at both sizes, with a red run.

Wave 2, tinted fills and thick walls. Replace the fixed "dark fill" test by evidence from the sheet: find the fill colour that most wall-like rectangles share, exclude white panels and background, and accept tinted fills down to a documented contrast limit; allow wall thickness above 400 mm up to a stated maximum (masonry, retaining) flagged as thick. Use the sweeps in the styles walk as your regression cases (grey 0.1 and 0.3 read, 0.5 fails today; black 141 and 212 mm read, 420 fails today; double line with a 420 mm gap fails today). Never let a white or near-white panel, a title block or a text background become a wall.

Wave 3, orientation and shape. Find out and write down which orientations and shapes the reader supports today (the matrix from wave 0 tells you), then extend it: straight walls at any angle (diagonal), 45 degree corners, and report curved wall pieces as skipped with a count ("3 curved wall pieces were not read") rather than dropping them. Hatch-only and colour- or layer-coded walls: read what can be read, refuse the rest with a message that says what was found.

Wave 4, openings. Classify openings as door, window or unknown using evidence in the drawing (swing arcs for doors, paired thin lines or sill lines for windows, the existing rule-confirmed windows), carry sill and head heights as stated defaults flagged as assumptions, and show the counts: "11 openings: 7 doors, 3 windows, 1 not classified". A wrong classification must be impossible to miss: unknown is a legitimate answer.

Wave 5, several storeys. A plan set often has ground and upper floors on separate sheets. Let the person pick which sheets are which storey (discovery proposes, the person confirms), stack them with level heights flagged as assumptions, and keep one-sheet behaviour as the default. Per-storey wall and opening counts are shown.

Wave 6, refusals that help. Every refusal path says what was found and what to do (extend `describe_no_walls` to the other reasons: too many shapes, no scale, no plan-like sheet, scan only), and where nothing can be built the person is pointed to the Takeoff and Design tools by name. A refusal never blames the scale unless the scale is the reason.

Wave 7, robustness and speed. Time and memory budgets for a 20-page A1 set (state the numbers you measured), partial results with a clear "N sheets not read" line, and a regression test for each limit the engine enforces. Scanned PDFs stay refused with the scan message; do not add OCR in this topic.

Every wave: Python tests first and red (`engine/python`, `python -B -m unittest`), the coverage matrix delta, the real-plan guard output, a browser journey in Visualise at both sizes with a red run against a build without the change, and a Self-walk section in the delivery note (empty value, two sheets, a scan, an old project, reload).

## Files and ownership

This topic releases the plan-trace files to you; claim them on the board before editing: `engine/python/xray/plan_trace.py`, `plan_trace_protocol.py`, `source_wireframe.py` and their tests, `src/lib/planTrace.server.ts` and its test, `src/studio/planTrace.ts`, `src/studio/planTraceGate.ts`, `src/studio/LiveWireframeViewer.tsx`, `src/studio/liveWireframe.css`. Chat `xray-engine-89` owns `SourceModelViewer.tsx` and `SourceBuildingViewer.tsx`: keep your changes out of the 3D viewing code or claim and coordinate through the board. The shared register files follow the usual rule: claim for the minutes of the edit, merge integration first.

## Exit checklist

- The wave 0 matrix is committed and every later cell is the same or better, with the real-plan guard numbers unchanged.
- Fixtures D, E and G (and the tinted and thick sweeps) now build, with the person-visible assumptions shown.
- Openings are classified with an honest unknown; two storeys stack when the person says so.
- Every refusal names what was found and what to do.
- Rows touched stay honest: this topic mostly supports the PDF-to-3D chain, which has no register row of its own; record any row it moves.
