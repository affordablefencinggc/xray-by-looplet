# A takeoff item held for overlap review cannot be priced until it is reviewed (w-field, 2026-10-30)

The chief's decision on the question raised with T-08: "An item with areas held for overlap review is refused for pricing until the
review is done, the same as a missing item. A linked priced line then reads as missing, and the quote refuses to issue, naming the
item and the hold. A quote must never carry a quantity the takeoff itself withholds." (Daniel may overrule; the chief tells him.)

Branch `feature/pricing-held-overlap`, from integration `f66a1181` (wave 17). Code commit `9c042b82`. Every run and gate below is on
`9c042b82`, with the source tree clean. No register row is ticked or changed here.

## Before

`takeoffQuantities.ts` offered an item with held measurements at its partial total, the counted measurements only, with the note "N
measurements are held for overlap review". The Takeoff items row shows that same total as "Partial" and the quantity with waste as
"Withheld".

A line priced earlier read "changed" to the partial figure, and "Update to ..." would have brought it down to a figure the takeoff
withholds. The quote said only "The takeoff changed after this line was priced".

## The change

`src/studio/pricing/takeoffQuantities.ts`:
- An item with any measurement held for overlap review is not offered for pricing. This covers areas, lines and markers held by an
  undecided pair or by an incomplete scan, as the takeoff's own `overlapHeld` counts them.
- The offers carry the held items aside, under a symbol that is not enumerated. So the selects that list the offers are unchanged
  and simply do not list the item.
- `withModelWallOffers` adds the 3D model's wall offers and keeps that record.
- A line linked to a held item reads `{ state: "missing", label, held }`. `missingTakeoffSentence` gives its sentence:
  - held: "The takeoff withholds Slabs: 2 measurements are held for overlap review. Review them in Takeoff; until then this item
    cannot be priced from the takeoff.";
  - otherwise the two earlier sentences, word for word.
- `updateLineFromTakeoff` refuses it: "Slabs has 2 measurements held for overlap review in the takeoff, so there is no quantity to
  update to until they are reviewed. Review them in Takeoff."
- `staleQuoteProblem`, which refuses a draft and an issued quote, names the item and the hold: "The takeoff withholds Slabs: 2
  measurements are held for overlap review, and a quote cannot carry a quantity the takeoff withholds. Review them in Takeoff, then
  update the priced line and prepare the quote."
  - Any other line that moved is named after it, in the earlier sentence.
- Once the review is done (pair decided), the item is offered again at its counted quantity, and a linked line follows it.

`src/studio/pricing/PriceBookPanel.tsx`, three lines:
- the import;
- the offers line, which calls `withModelWallOffers` instead of spreading the two lists;
- the missing-line sentence, which calls `missingTakeoffSentence`.

No other file changes. `TypedRateForm.tsx`, `quotePdf.ts` and `Studio.tsx` are as they were.

## Tests, red first, breaks (`src/studio/pricing/takeoffQuantities.test.ts`)

The old test that expected a held item to be offered with a note is replaced: it now checks only the "not countable yet" note. Three
new tests:
- a held item is not offered and nothing links to it; once reviewed it is offered at its counted quantity;
- a line priced from it reads missing with `held: 2`, also after the 3D model's offers are added. The sentences for 2 and for 1 held
  measurement are checked, the two earlier sentences are unchanged, and updating it is refused with its sentence;
- the quote is refused by `staleQuoteProblem`, `buildQuoteDraft` and `issueQuote` with the sentence that names the item and the
  hold. With another moved line, both sentences appear. Once reviewed, nothing is refused.

Red on the `f66a1181` code:
- `unit/red-on-f66a1181.txt`: the new names do not exist yet.
- `unit/red-behaviour-on-f66a1181.txt`: with two do-nothing stubs for those names, the current behaviour fails the three tests:
  - the held item is offered;
  - the line reads "changed" to the partial 10 m;
  - the quote sentence does not name the hold.

Breaks (`unit/break-*.txt`), each turning a test red:
- A: the held item offered;
- B: the line ignores the hold;
- C: the model's offers drop the hold;
- D: the quote sentence ignores the hold;
- E: the update ignores the hold.

Green: `unit/green.txt`, 17 of 17. All pricing suites: 271 of 271.

## Browser (`browser/held-overlap-pricing.mjs`)

Built from the T-08 fixes journey (drawing slabs on the synthetic T-08 sheet) and the price-from-takeoff journey (the priced worksheet
and the draft quote). Every corner is a real pointer press; every choice is a real click or select. Headless Chromium at desktop
1280x800 and tablet 834x1112, a fresh context each. Slab 1's area is computed from its stored corners (shoelace), not read from the
app.
1. The synthetic sheet is opened and its scale bar locked; an area item "Slabs" is added. Two slabs that cover each other by two
   thirds of the smaller, and a third slab well apart from both, are drawn and all given to Slabs. The Slabs row says "2 held pending
   overlap review" and "Withheld", and counts Slab 3.
2. Estimate > Priced worksheet > Price a line with your own rate: "Start from the takeoff" does not offer Slabs, not even its counted
   part. Before the change it offered "Slabs: <Slab 3's area> m2".
3. Takeoff: "Exclude Slab 2 as duplicate".
4. The worksheet offers "Slabs: <Slab 1 + Slab 3> m2", to the hundredth. It is chosen, rate 100, Add priced line: "Quantity from the
   takeoff item Slabs; it still matches."
5. Takeoff: "Reopen review". The priced line reads "The takeoff withholds Slabs: 2 measurements are held for overlap review. Review
   them in Takeoff; until then this item cannot be priced from the takeoff. This line keeps ...", and the strip says 1 line is out
   of date.
6. Draft quote: refused, naming Slabs and the hold; nothing is downloaded.
7. Takeoff: exclude again. The line matches again, and the draft quote is made (downloaded).

Green (`browser/held-overlap-pricing.json`, log `browser/green.log`, captures under `runs/`): **PASS**, 10 of 10 checks at each
size, 0 browser errors.
- Desktop: Slab 3 is 20.05 m2. While held, the options are "Type it myself" and the three perimeters, with no Slabs. Once reviewed,
  "Slabs: 45.12 m2" (25.07 + 20.05) is offered, and the line is AUD 4512.00.
- Tablet: the same taps on a larger image give "Slabs: 24.51 m2" (13.62 + 10.89), and the line is AUD 2451.00.
- The option lists are recorded in the JSON; a closed select shows only its first option in a capture.

Expected red (`browser/held-overlap-pricing.red.json`, `runs-red/`): with `takeoffQuantities.ts` and `PriceBookPanel.tsx` as
integration has them, it fails at both sizes at the first decisive check. While two slabs are held, the worksheet offers "Slabs:
20.05 m2" (desktop) and "Slabs: 10.89 m2" (tablet): the counted part priced as if it were the item.

Captures read:
- desktop: 01 (the form, Slabs not chosen), 03 (the line: "The takeoff withholds Slabs: 2 measurements are held for overlap review.
  Review them in Takeoff; until then this item cannot be priced from the takeoff. This line keeps 45.12." and "1 line is out of date
  with the takeoff");
- tablet: 02 (24.51 m2 x 100.00 = AUD 2451.00, "Quantity from the takeoff item Slabs; it still matches."); 04 (the draft quote
  refused, with the sentence that names Slabs and the hold);
- the red state at desktop.

## Rows this expires

`node scripts/proof-expiry.mjs --register` on `9c042b82`:
- the nine verified E pricing rows E-01, E-02, E-04, E-05, E-07, E-10, E-11, E-12 and E-13 are expired by `PriceBookPanel.tsx`;
- the ticked row E-03 is expired by the same file.

As agreed, the chief re-pins these at merge; they were not re-run here. No other row lists `takeoffQuantities.ts` or its test.

## Gates

All on `9c042b82` (`gates/`):
- `node scripts/run-src-tests.mjs`: 5499 tests, 5498 pass, 0 fail, 1 skipped. There is no new suite; the tests are in
  `takeoffQuantities.test.ts`, which is already listed.
- `npx tsc --noEmit`: exit 0. `npm run build`: exit 0.
- Planning suites: 34 pass, 0 fail.
- `proof-expiry`: exit 1, for the ten E rows above only.

## Limits

- The rule follows the takeoff's own hold count (`overlapHeld`). An item is withheld while any of its measurements is held, even if
  most are counted.
- "Keep my quantity" on a withheld line still ends the link, as it does for a missing line. The person then owns the typed figure,
  and the quote no longer checks it against the takeoff.
- Headless Chromium on a development server. No production, native or hardware claim. Jev review pending.
