# Visualise first screen, part two: the notes go under the model

No register row is ticked by this work. It is Topic 3 wave 8 (the Visualise first screen, a defect and not a row), taken by the chief because Codex B had not started. Synthetic fixtures and public sheets only.

## The defect

The 25 Oct work (`proof/growth/2026-10-25-visualise-first-screen`) put the plan summary and the framing message under the model and measured 72 percent of the canvas on a synthetic plan with almost no notes. Since then the openings note, the sheet's own dimension check, "this model is of one sheet", the floors offer, the read notes and the framing progress line were added above the canvas. A plan that has notes (every real one) shows little of the model: on the public Ruffles drawing set at 1280x800 the canvas started at y 713 and 42 of its 480 px showed.

## Before and after (nothing scrolled; `browser/measure-before.json`, `browser/first-screen-notes.json`)

| Sheet | Desktop canvas top | Desktop visible | Tablet visible |
|---|---|---|---|
| synthetic printed-scale plan | 415 to 386 | 71% to 77% | 90% to 97% |
| synthetic house with marks and a schedule | 433 to 386 | 67% to 77% | 79% to 89% |
| public shed plan | 520 to 414 | 49% to 71% | 64% to 85% |
| public Ruffles drawing set | 713 to 455 | 9% to 63% | 43% to 86% |

Notes above the canvas: 1, 1, 4 and 4 before; 0 on every sheet after. The "before" captures are in `runs-before/`, the "after" captures in `runs/` (first screen, and scrolled to the notes).

## What changed

`src/studio/LiveWireframeViewer.tsx` only: the openings note, dimension check, sheets-not-read note, stack-refused note, floors offer (with its stack buttons), read notes, stroked-wall note and thickness form, the outline error and the framing progress line are one constant, `traceNotes` (and `framingProgress`). Once the model is on screen (`modelShown`) they are drawn under it, after the plan summary and the framing message; while no model is shown (tracing, failed, 2D view) they stay above, exactly as before. Errors and the wall-thickness question (`thicknessAsk`) stay above, because nothing is on screen to put them under. Nothing was removed or reworded.

## Evidence

- `src/studio/planTraceNotes.test.ts` reads the viewer source: the notes are drawn above only while no model is shown, appear once each inside `traceNotes`, and come under the model in the order summary, framing message, progress line, notes. Red against the viewer as it was before: fails.
- `browser/first-screen-notes.mjs`, desktop 1280x800 and tablet 834x1112, headless, four sheets, every capture read: green `browser/first-screen-notes.json` (32 checks, 16 captures; at least 60 percent of the canvas shows on every sheet at both sizes, no information note above the canvas, every note the sheet has still exists below the model and can be scrolled to). Red against the old viewer: `browser/first-screen-notes-red-notes-above.json` (the openings note sits above the canvas), captures in `runs-red-notes-above/`.

## Limits

- What still sits above the model is the app bar and tabs, the source tabs and their description, the "Project" bar when the drawing set has a prepared reconstruction as a second choice (it costs about 70 px on Ruffles), the viewer heading and the model's own header. They are in other files and were not touched. Ruffles on desktop shows 63 percent, the least of the eight.
- The wall-thickness change form that follows a single-line plan now sits under the model too; it was not measured on a single-line sheet.
- Development browser only. No production, native or hardware claim. Jev review is pending and no approval is claimed.
