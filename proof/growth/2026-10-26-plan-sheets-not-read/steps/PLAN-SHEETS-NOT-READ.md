# Topic 4, wave 7: the model says how many sheets of the drawing were not read

No register row is ticked by this package (the PDF-to-3D chain has no row of its own). A drawing set often has a ground-floor plan, a first-floor plan, elevations and notes. The engine reads the one sheet that scores best as a plan and builds that. Before this, nothing on screen said that the other sheets had been left out, so a two-storey house could look like a finished one-storey model. The only hint was "Plan sheet 1 of 4" in the header.

## What changed

- **The protocol reports the sheets** (`engine/python/xray/plan_trace_protocol.py`): the result's `selection` carries `sheets` (every sheet the scale check saw) and `withoutScale` (those with neither a verified scale nor one the person locked in Takeoff, which are never read). A locked scale makes a sheet readable, so it is no longer counted.
- **The view says it, where the person looks:** under the openings line at the top of the model, "This model is of one sheet: 3 of the 4 sheets have no verified scale and were not read. If one of them is another floor, set its scale in Takeoff and regenerate." The status line under the model carries the same count. A single-sheet drawing, a fully read set and an older result without the counts say nothing.
- Code: `plan_trace_protocol.py` (`trace_request`), `src/studio/planTrace.ts` and `src/lib/planTrace.server.ts` (the two optional fields, validated), `src/studio/planTraceNotes.ts` (`sheetsNotReadText`), `LiveWireframeViewer.tsx`, and the coverage generator (`../2026-10-26-plan-coverage/matrix.mjs`, an `extraSheets` option that adds note sheets with no printed scale; the single-sheet output is byte for byte unchanged).

## Proof

- **Real-plan guard** (counts only, nothing from the drawing kept): the owner's plan reports 14 sheets, 4 without a verified scale, 10 checked; sheet 6 is still picked automatically, with every count unchanged (27 wall runs, 13 openings, 57 objects, 12 of 13 tags matched). The view would say "4 of the 14 sheets have no verified scale and were not read".
- **Python:** 189 tests in the four plan-trace suites pass; 1 new one covers the count (five sheets, two with a scale, three without; then a locked scale on one of them) and the existing discovery test now expects the two new fields. Red runs, each rule undone alone (`red-runs-python.txt`): the unscaled sheets never counted (1 test fails), a locked scale not making a sheet readable in the count (1), the sheet count being the checked count (1).
- **TypeScript:** `planTraceNotes.test.ts` (the words, singular and plural, nothing for zero or an older result; the viewer shows it in both places), `planTrace.server.test.ts` (the counts are optional, kept when present, refused when negative). Red run: `sheetsNotReadText` returning nothing fails its test.
- **Browser:** `browser/plan-sheets-not-read.mjs`, desktop 1280x800 and tablet 834x1112, headless, fresh profile per size, the pointer-lock guard in boot(); 5 checks at each size pass on a synthetic plan with three note sheets (no printed scale) and on the plan alone: the plan is read in both; the three-note-sheet set says "3 of the 4 sheets have no verified scale and were not read" in the status line and at the top of the model with what to do; the single plan says nothing. Evidence: `browser/plan-sheets-not-read.json` (source commit f99ca308, clean tree). Red run (`browser/plan-sheets-not-read-red-not-said.json`): the words removed, the set's status line no longer counts the sheets and the check fails.
- All 4 captures were opened and read (`runs/`): the note sits under the openings line above the framed model at both sizes for the set, and is absent for the single plan.

## Self-walk (edge cases tried)

- A set with sheets without a scale; a single sheet; a locked scale on an unscaled sheet; an older result without the fields; a negative count.
- Not tried: a set where a checked sheet has no walls (that is `failedPages`, still not shown in words); a 20-page A1 set (time and memory budgets are not measured here).

## Limits

- It counts sheets with no scale, not sheets that were scaled but not chosen: a first-floor plan with a verified scale is left out too, because only the best-scoring sheet is built (stacking storeys is wave 5, not done), and that is not yet said.
- The sentence says "one sheet" because the model is of one sheet; it does not say which of the others is a plan.
- No Jev review, and no production, native or hardware claim.
