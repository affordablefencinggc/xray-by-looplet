# The 3D model's wall runs are offered as a priced quantity

No register row is ticked by this package. It closes walk 37 L1 (the 3D model already knew every wall run and its length, but no screen offered them as a quantity, so a builder with only a PDF plan traced each wall again by hand). The takeoff link of the earlier package (price-from-takeoff) is what this builds on.

## What changed

- In Estimate > Priced worksheet, "Price a line with your own rate" has a "Start from the takeoff" choice. Once the automatic-trace 3D model of the drawing is open, that choice also offers "Walls (3D model): 82.34 m", the sum of the model's wall runs in metres (two decimals, the takeoff's own precision). The "Use rate" route offers the same figure under "Quantity from the takeoff".
- The figure is read from the labels the trace gives each wall run ("16933 mm wall"). A run whose label has no length is named in the basis ("N without a length left out") and never guessed. Only the automatic-trace model carries wall runs: the generated-framing and source-component models offer nothing. The basis says: "8 wall runs read from the automatic trace; run lengths only, no height, thickness, openings or allowance".
- A line made from it remembers where its quantity came from and says so: "Quantity from the 3D model Walls (3D model); it still matches." When the model is read again and the walls total changes, the line says "The 3D model now says 10.6 m for Walls (3D model); this line is priced at 9.8 m." with Update and Keep my quantity, and a quote is refused with "The 3D model changed after this line was priced (...)" until it is updated, exactly as for a takeoff item.
- When the model is not open (a reload, a different drawing, before Visualise has been visited) nothing can be said about such a line, so it is neither current nor out of date: it says "The model is not open, so it cannot be checked now: open Visualise to check it.", raises no warning and does not refuse a quote. Update has nothing to update to and says so. This is a new line state, "unchecked", used only for model links; a line from an ordinary takeoff item that has gone is still "missing".
- Code: `src/studio/pricing/takeoffQuantities.ts` (`wallRunLengthMm`, `modelWallOffers`, the unchecked state, the model-aware refusal wording) and `src/studio/pricing/PriceBookPanel.tsx` (the offers are the takeoff's plus the model's, read from the published model parts; the line note wording). `Studio.tsx` is not touched.

## Proof

- Unit: `src/studio/pricing/takeoffQuantities.test.ts`, 14 tests (3 new) with hand-computed amounts: walls of 4000, 3000 and 2800 mm offer 9.8 m and 9.8 x 85 = AUD 833.00; re-traced with a 3600 mm wall the total is 10.6 m and 10.6 x 85 = AUD 901.00; a label with no length is left out and named; no model, a framing or component model, a model with no walls and a model whose walls have no length offer nothing; the unchecked state raises no stale line and no quote refusal; an ordinary missing item still does.
- Red runs for the tests: the model offers made blind (3 tests fail); the unchecked state replaced by missing (the line test fails). The file was restored and compared byte for byte.
- Browser: `browser/price-from-model-walls.mjs`, desktop 1280x800 and tablet 834x1112, headless, fresh profile per size, real clicks, the pointer-lock guard in the shared boot(). The synthetic printed-scale plan is traced into 3D (8 wall runs, 1:100 verified); 8 checks at each size pass: the form offers "Walls (3D model): 82.34 m"; the offer is checked against the tracer's own answer for the same PDF, summed by hand in the harness from its labels (2822 + 16933 + 10583 + 9172 + 15522 + 5292 + 6491 + 15522 = 82337 mm = 82.34 m, 8 runs, the same count the model shows); choosing it fills what, quantity and unit; the line is 82.34 m x 85 = AUD 6998.90 and says where it came from; after a reload the line keeps its quantity, says the model is not open and warns of nothing. Evidence: `browser/price-from-model-walls.json` (source commit 1aad94a8, clean tree).
- Red runs for the browser journey (`browser/price-from-model-walls-red-*.json`): the model offers made blind, the form has no "Walls (3D model)" choice and the harness fails there; the unchecked state undone, the reloaded line shows the "no longer has a counted quantity" warning instead of the not-open note and the harness fails there.
- All 6 captures were opened and read (`runs/`): the form with the offer and the filled quantity, the priced line saying it still matches, the line after a reload saying the model is not open (desktop and tablet).
- Re-proofs: the changed panel is a dependency of the same 14 rows as before (E-01, E-02, E-04 to E-07, E-10 to E-15, B-02, Q-07); each was re-run and re-pinned in this branch, with E-01 and E-02 pinned together.

## Self-walk (edge cases tried)

- Reload with the line saved: the quantity and amount stay, the note changes to the not-open wording, no warning.
- A model with a wall of unknown length, a framing model, no model at all: offered nothing or left out, named in the basis (unit tests).
- Not tried in the browser: re-tracing the plan with a different wall length to show the "changed" state and the refusal (unit-tested with hand figures; the browser has no way to change the trace of a fixed PDF without changing the PDF); two sheets in one drawing (the offer is the active drawing's model only); a screen reader.

## Limits

- The offer appears once the 3D model has been opened for the drawing (the model is read where Visualise builds it). A builder who goes straight to Estimate sees no wall offer until Visualise has been visited; the line note says to open Visualise.
- It is wall run length only: no height, thickness, area, openings, waste or allowance, and every wall run in the model counts (interior and exterior). It is a starting figure to check against the plan, not a verified takeoff, and the person can type over it (then the line is theirs and is not linked).
- The figure follows the two-decimal rounding the takeoff shows (82.337 m is 82.34 m); the rate is applied to that figure.
- No Jev review, and no production, native or hardware claim.
