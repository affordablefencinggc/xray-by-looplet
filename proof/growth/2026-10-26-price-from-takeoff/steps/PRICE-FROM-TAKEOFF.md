# Priced lines start from the takeoff and are marked when it changes

No register row is ticked by this package. It closes two findings of the independent walks: walk 37 L2 (the traced quantity "Walls 22.13 m" was not offered when pricing, so the builder retyped it) and walk 42 L1 (a fencer lengthened the run; the takeoff item updated, but the priced line and the quote silently stayed at the old length, AUD 5940.00 against the new run).

## What changed

- Estimate > Priced worksheet: "Price a line with your own rate" has a "Start from the takeoff" choice listing the takeoff items that have a counted quantity ("Pool fence: 38 m"). Choosing one fills what it is, the quantity and the unit. Using a saved rate from the library ("Use rate") has the same choice for its quantity ("Quantity from the takeoff"), and warns if the takeoff counts in m2 and the rate is per m.
- The figure offered is the figure the takeoff shows: two decimals, no trailing zeros, with the item's waste allowance included when it has one (an item measured 36 m with 5 percent allowance is offered as 37.8 m, and the offer says "measured 36 plus 5% allowance"). A measurement held for overlap review or not countable yet is named in the offer, so a partial figure is never presented as whole.
- A traced run that is in no takeoff item yet is offered too (walk 45 L2): "Walls: 22.13 m (measured, not in a takeoff item yet)". A line made from it follows that measurement, and says so in the same words as for an item ("the measurement" instead of "the takeoff item"), so a person who traces and prices without ever making an item gets the same warning when the run is lengthened.
- A priced line made from a takeoff item remembers it (item, label, unit, quantity at that moment). A line whose quantity the person typed over the offered figure is not linked: it is theirs. A line with no link behaves exactly as before, and old libraries open unchanged (one optional field was added to a worksheet line).
- When the takeoff item changes, the line says so in words: "The takeoff now says 39.9 m for Pool fence; this line is priced at 38 m." with "Update to 39.9 m" (one library revision; the line keeps its rate and the amount follows) and "Keep my quantity" (drops the link, keeps the figure). The strip over the lines says "1 line is out of date with the takeoff". If the item is gone or has nothing counted, the line says so and offers Keep my quantity.
- A draft or issued quote is refused while a linked line is out of date: "The takeoff changed after this line was priced (Pool fence). Open Estimate > Priced worksheet and update it to the takeoff quantity, then prepare the quote." Nothing is produced. The sentence appears under the quote's own buttons (it used to land in a status line far up the page) and is brought into view.
- While the drawing is not verified (no active plan bound to the project) the takeoff is unknown, so no warning is raised from it.
- Code: `src/studio/pricing/takeoffQuantities.ts` (new, pure), a worksheet-line field and an `addPricedLine` argument in `priceBooks.ts`, `typedRate.ts`, `TypedRateForm.tsx`, `PriceBookPanel.tsx`, `quotePdf.ts` (the refusal), and one prop in `Studio.tsx` (the offers from the takeoff the studio already computes).

## Proof

- Unit: `src/studio/pricing/takeoffQuantities.test.ts`, 11 tests with hand-computed amounts (22.13 x 85 = 1881.05; updated to 38.99 it is 3314.15; with two gates at 590 and a lining line the total is 4694.15). They cover the offers (units, float noise, items with nothing counted, partial counts, traced runs in no item and runs already counted in an item not offered twice), the three line states, the stale-line list and the quote refusal (draft and issue), update and unlink as one library revision each through the real save lock and revision check, links only when the quantity is the takeoff's own, and an old library with no links.
- Browser: `browser/price-from-takeoff.mjs`, desktop 1280x800 and tablet 834x1112, headless, fresh profile per size, real pointer events, the walk 42 synthetic sketch (a 38 m run at 1:100) traced and put in a takeoff item "Pool fence" the way a person does. 14 checks pass at each size (the first is new: a traced run is offered before any item exists): the item is offered; choosing it fills the line; 38 m at 165 is AUD 6270.00 and the line says where the quantity came from; a quote is made while it matches; a 5 percent allowance (38 x 1.05 = 39.9) marks the line and the strip; the quote is refused with the sentence, visible, and nothing is downloaded; Update brings it to 39.9 m at AUD 6583.50 (39.9 x 165) and the quote works again; a quantity typed over the offer is not linked; two linked lines are both marked after a 10 percent allowance and Keep my quantity ends the warning on one; the link and the warning survive a reload; no overflow. Evidence: `browser/price-from-takeoff.json` (source commit 85fee39c, clean tree), `browser/price-from-takeoff-red.json`.
- Red run: against integration dd08d36c (without this change) the same journey fails at the first check at both sizes: the form has no "Start from the takeoff" choice.
- Captures inspected at both sizes (`runs/`): the line from the takeoff, the takeoff changed (line and strip), the quote refused beside its buttons, one line kept and one marked. One fault found by looking: the refusal first appeared below the fold; it now scrolls just into view and the check requires it on screen.
- Found while building it, fixed: the offered figure came out as 37.999 where the takeoff shows 38.00 (a traced run is 37.99936 m); the offer now uses the takeoff's own two-decimal figure.
- Servers: ports 8083 and 8084 were started from this session's clones and stopped by identity-checked cleanups.
- Re-proofs: the changed files are dependencies of the same 14 rows as before (E-01, E-02, E-04 to E-07, E-10 to E-15, B-02, Q-07); each was re-run and re-pinned in this branch, with the two shared packages (E-01 with E-02, R-08 with R-07) pinned together.

## Self-walk (edge cases tried)

- A run assigned to no item is offered as a measurement, once; a run already counted in an item is not offered a second time; an item with nothing counted is not offered.
- A line made, the allowance changed, the line updated, the allowance changed again, one line kept: each state shown at both sizes.
- Reload with a stale line: the warning is still there.
- Typed over the offered quantity: no link, so no later warning.
- Not tried: a takeoff item deleted (the "missing" state is unit-tested and written in the page, not driven in the browser); a unit mismatch warning in the library route (written, not driven); material-register lines (they have their own link and refusal); a screen reader.

## Limits

- Only takeoff items that have a counted quantity can be offered. The 3D model's wall lengths (walk 37 L1) are not offered: the model is not a takeoff item, so this does not close that finding.
- The figure is the item's order quantity (with its allowance) and not the packs to buy; a pack or stock length is not offered here.
- "Update" changes quantity only; the rate does not change.
- No Jev review, and no production, native or hardware claim.
