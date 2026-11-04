# P-11 RFQ preparation and comparisons: tip-pinned re-run with an independent reader (2026-11-05, proof worker wk-p11)

Branch `feature/proof-p11-1105` in `C:\repos\xray-engine-w-services`, cut from the integration tip `7e1d0872b5608dec983aefa808e81f39d9bfe990`. Proof only: no file under `src/` was changed (the only source edits were the nine temporary expected-red breaks, each restored byte for byte; blob hashes are in every `red-*.json`). Jev review is pending and nothing here is a production, native or hardware claim. Headless Chromium, desktop 1280x800 and tablet 834x1112, real pointer and key events, a fresh in-memory profile per run.

The row: P-11 "Supplier offers compare matched scope and exclusions". It is not a row of the pricing-rows package. The earlier proof is `proof/growth/2026-10-29-p11-rfq/README.md` (14 checks, B lowest at 1,600.00, re-run after exact cents). What was missing was a tip-pinned re-run, an independent reader of the totals, and a red run that reaches every layer. This folder adds them.

## What I ran

All runs: dev server `vite dev` on 127.0.0.1:8121 (PIDs 55168 node wrapper, 43012 cmd, 49564 vite, started 2026-11-05 05:57; stopped at the end after re-checking each one's command line and creation time), browser errors 0 in every green run.

1. **Baseline (step 1).** `browser/p11-rfq-baseline.mjs` is a byte-identical copy of `proof/growth/2026-10-29-p11-rfq/browser/p11-rfq.mjs` (checked with `cmp`). Run unchanged: `P-11 PASS: 2 runs, 14 checks, 6 captures`. Evidence `browser/p11.json` (source.commit `7e1d0872b`, source.changes empty), captures `runs/`.
2. **Extended green (step 2).** `browser/p11-rerun.mjs` (new). `browser/green.json`: **PASS, 65 of 65 checks at desktop 1280x800 and 65 of 65 at tablet 834x1112**, 12 captures per size (`runs-green/`), 0 browser errors, `source.commit` = `7e1d0872b5608dec983aefa808e81f39d9bfe990`, `source.changes` empty before and after.
3. **Expected-red (step 3).** Nine named breaks, `browser/red-<variant>.json`, each run at both sizes, each `EXPECTED-RED-CONFIRMED`: every check named in advance failed at both sizes, no check outside the named set failed, the source was restored and `git diff -- src` was empty afterwards.
4. **Unit suite, as a corroborating gate.** `node --experimental-strip-types --test --test-reporter=tap src/studio/pricing/procurement.test.ts`: 16 of 16 pass (`gates/procurement-unit.log`). I did not run it against the breaks; the browser checks are what the red runs rely on.

### The independent reader (what the extension adds)

`p11-rerun.mjs` never reads an expected value back from the app. From the typed inputs alone it computes, in BigInt cents:
- each line amount, rate x quantity rounded half up to the cent (`floor((2 x rate x qty x 100 + den) / (2 x den))` over the decimal scales; a different formula and structure from the app's micro-unit one);
- each line's status (matched, differs with the reason sentence, not priced), the matched total, "n of N lines", full scope;
- the like-for-like group (full-scope offers with the same set of exclusions, ignoring case and spacing) and the lowest offer in it, or none when the full-scope offers state different exclusions;
- the verdict sentence and the warning sentences.

It compares these with the screen field by field (line cells, `data-matched-total` and the shown total, scope cell and `data-full-scope`, exclusions cell, verdict, warnings), and it feeds the RFQ the app actually stored (read from `localStorage` key `xray:price-books:v1:*`) through the same reader and compares that with the screen too. Before the browser opens, a second implementation (`browser/decimal-crosscheck.py`, Python `decimal`, ROUND_HALF_UP) computes the same 16 line amounts and the harness stops if the two disagree (they agree: `fixture.crosscheck` in `green.json`).

### The fixture (synthetic)

RFQ-001, three items: Fence post 24 ea (C450, 65x65x2.5, Galvanised), Fence rail 40 ea (2.4 m, Galvanised), Gate latch 7 ea (100 mm, Zinc). Reply by 2026-11-30. Five suppliers asked.

| Offer | What it states | Scope | Matched total (reader and screen) |
|---|---|---|---|
| A | all three as requested, excludes "Delivery" | 3 of 3 | 1,738.42 |
| B | all three as requested, excludes "DELIVERY" (capitals) | 3 of 3 | 1,686.80 (lowest like for like) |
| C | does not price the rail (an item the others include), excludes "Delivery" | 2 of 3 | 1,037.00 |
| D | prices all three but the post is grade C350 not C450 (unmatched line), excludes "Delivery" | 2 of 3 | 563.97 (the 720.00 post is shown but not counted) |
| E | all three as requested, excludes "Installation" and "delivery" (a second exclusion) | 3 of 3 | 1,628.70 (cheapest full scope) |

C and D are cheaper than B on purpose, so a comparison that ranks partial offers names the wrong one. E is cheaper than B on purpose, so a comparison that ignores exclusions names E. Half-cent rates (12.345 x 7 = 86.415, 11.995 x 7 = 83.965) separate exact half-up rounding from float or truncated arithmetic; `fixture.floatWouldDiffer` records that a float gives 83.96 for the latter.

Journey per size: A, B, C, D entered (phase 1: B lowest, C and D named not ranked); E entered (phase 2: no offer named, the sentence says the full-scope offers state different exclusions); E removed with its Remove button (phase 3: B lowest again); RFQ-002 prepared and priced; page reloaded; both RFQs read again.

RFQ-002, one item "Bulk rivet" at the largest quantity the form accepts (9999999999.999999 ea): Supplier S1 at 999999999.999999, S2 at 999999999.999998 (one millionth lower), S3 prices nothing. Exact totals: S1 9,999,999,999,999,989,000.00, S2 9,999,999,999,999,979,000.00, S3 0.00. A float gives 9,999,999,999,999,988,203.52 and 9,999,999,999,999,977,717.76.

### The 65 checks per size (ids in `green.json`)

Prefix `p1` (A to D), `p2` (E added), `p3` (E removed), `h` (RFQ-002), `r` and `rh` (RFQ-001 and RFQ-002 after the reload). Each comparison has six reader checks (`line-cells`, `matched-totals`, `scope`, `exclusions`, `verdict`, `warnings`) plus the stored-state checks (`stored`: the stored RFQ and offers equal what was typed; `stored-totals`: the reader run on the stored rates equals the screen's totals and verdict). Named checks: `p0-reply-date-typed`, `p0-request-text-lists-each-item-with-its-requirements`, `w-empty-form-cannot-prepare`, `w-duplicate-reference-refused`, `w-add-offer-disabled-until-a-supplier-is-chosen`, `p1-replied-supplier-cannot-reply-again`, `p1-scope-gap-offer-not-ranked`, `p1-unmatched-offer-not-ranked`, `p1-differing-line-reason`, `p1-fits-column`, `p2-exclusion-difference-blocks-ranking`, `p3-removed-supplier-can-reply-again`, `h-empty-offer-never-lowest`, `h-exact-beyond-number-precision`, `h-fits-column`, `r-same-verdicts-as-before-the-reload`, `z-no-browser-errors`.

### Expected-red runs

Each break is applied by the harness, the journey runs at both sizes, the failed ids must equal the set named in advance (in `red-<variant>.json` under `break.mustFail`, `break.perRun`), then the files are restored (`break.restored`: sha256 and git blob equal to HEAD). Same count at desktop and tablet for every variant.

| Variant (layer) | Break | Checks failed per size (of 65) | What the screen showed (read) |
|---|---|---|---|
| `unmatched-as-matched` (engine, procurement.ts) | every priced line counts as matched | 25: line cells, totals, scope, verdict, warnings in p1, p3, r; cells, totals, scope, warnings in p2; stored-totals; reason; unmatched-not-ranked | D "3 of 3 lines", post "Matched 720.00", D named lowest at 1,283.97 |
| `partial-offers-ranked` (engine) | offers that do not cover every line enter the price comparison | 14: verdict in p1, p3, r, h, rh; h and rh warnings; scope-gap and unmatched not-ranked; stored-totals | verdict "Supplier D, AUD 563.97 (compared: A, B, C, D)" |
| `scope-shown-as-full` (display, RfqSection.tsx) | every offer shown full scope, "N of N lines" | 9: scope in all six comparisons; scope-gap, unmatched, empty-offer checks | C and D "3 of 3 lines" beside "Not priced" and "Differs" |
| `unmatched-amount-in-total` (engine) | matched total adds every priced line | 9: totals and stored-totals in p1, p2, p3, r; unmatched-not-ranked | D total 1,283.97 not 563.97, verdict unchanged |
| `exclusions-ignored` (engine) | exclusions no longer separate offers | 4: p2 verdict, warnings, blocks-ranking, stored-totals | verdict "Supplier E, AUD 1,628.70 (compared: A, B, E)" |
| `exclusions-dropped-on-save` (storage, procurementActions.ts) | the typed exclusions are not stored | 15: exclusions and stored in all six comparisons; p2 verdict, warnings, blocks-ranking | every row "None stated", E named lowest |
| `exclusions-column-hidden` (display) | column shows "None stated" for every offer | 7: exclusions in all six comparisons; blocks-ranking | every row "None stated" while the verdict still says no offer is comparable |
| `float-arithmetic` (engine, lineAmountMinor) | Number multiply and one Math.round | 22: line cells, totals, stored-totals in all six comparisons; h and rh verdicts; exactness; unmatched-not-ranked | D latch 83.96 and total 563.96; S2 "9,999,999,999,999,977,717.76" |
| `rounding-truncated` (engine) | cents truncated, not rounded half up | 13: cells, totals, stored-totals in p1, p2, p3, r; unmatched-not-ranked | A latch 86.41 and total 1,738.41, D 83.96 |

Why several layers: a break at one layer can be hidden by another. `exclusions-ignored` is invisible in phases 1 and 3 (A and B already agree) and shows only in phase 2. `partial-offers-ranked` is hidden in phase 2 (E's different exclusions already stop any ranking, so p2 stays green) and shows in p1, p3, r and in RFQ-002. `scope-shown-as-full` and `exclusions-column-hidden` leave every verdict correct, so only the field-by-field read of the table catches them. `exclusions-dropped-on-save` leaves the screen consistent with storage (the stored-totals reader agrees with the screen at p2) and is caught only because the reader also compares what was stored with what was typed.

## What I read myself

I opened every capture named below with the image reader and read it. Green captures, desktop 1280x800 and tablet 834x1112 (24 files, `runs-green/<size>/`):
- `01-rfq-request-text.png`: RFQ-001 heading "3 lines, reply by 2026-11-30, AUD tax excluded" and the request text with three numbered lines, each with grade, size and finish as requested. The "Prepared by QA estimator on 2026-11-04" date is the UTC date (see Observations).
- `02-duplicate-reference-refused.png`: under Prepare RFQ the sentence "Each request for quotation needs its own identity and reference."; the one RFQ-001 card below; the form still holds Fence post ticked and "Supplier Z".
- `03-phase1-comparison-left.png`: A to D rows. Totals 1,738.42, 1,686.80, 1,037.00, 563.97; C "2 of 3 lines" with the rail "Not priced"; D "Differs from the request 720.00 4 days Grade differs: requested C450, offered C350."; exclusions Delivery and DELIVERY; verdict below.
- `05-phase1-verdict.png`: "Lowest like-for-like offer: Supplier B, AUD 1,686.80 (compared: Supplier A, Supplier B)." and the two warnings for C and D (desktop shows rows C and D, tablet shows all four rows).
- `06-phase2-left.png`, `08-phase2-verdict.png`: E added at 1,628.70 with "Installation; delivery"; verdict "No offers can be compared on price yet." with the two partial warnings and "Full-scope offers state different exclusions, so they are not like for like. Price is compared only within one set of exclusions."
- `09-phase3-after-remove.png`: E gone, B lowest again, same text as phase 1.
- `10-rfq002-huge-amounts.png`, `11-rfq002-verdict.png`: S1 and S2 totals in the 10^19 range to the cent, S3 "0 of 1 lines" "Not priced" 0.00, verdict "Supplier S2, AUD 9,999,999,999,999,979,000.00 (compared: Supplier S1, Supplier S2)" and S3's warning.
- `12-after-reload-rfq001.png`, `13-after-reload-rfq001-verdict.png`, `14-after-reload-rfq002.png`: after the reload both RFQ cards come back with the same rows, verdicts and totals.
- At 1280x800 the comparison table sits in a narrow middle column and breaks words inside cells ("Sup plier", "Matche d", "Re mo ve", "Del iver y"). Values stay readable. At 834x1112 it is wider and only a few headers and Remove buttons break ("Suppli er", "Rem ove", "Remov e"). No horizontal scrolling inside the table wrapper was needed, so the right-hand captures `04` and `07` were not taken.

Baseline captures (`runs/<size>/01-rfq-request-text.png`, `02-offer-comparison.png`, `03-after-reload.png`, six files): RFQ-001 with two items, three offers, B lowest at 1,600.00 with C named as covering 1 of 2 lines, and the same after a reload; I read all six.

Red captures kept (20 files, `runs-red-<variant>/<size>/`; listed with hashes in `browser/red-captures-kept.json`). I read each one; they are the "What the screen showed" column above: `05-phase1-verdict.png` for `unmatched-as-matched`, `partial-offers-ranked`, `scope-shown-as-full`, `unmatched-amount-in-total`, `float-arithmetic` and `rounding-truncated`; `08-phase2-verdict.png` for `exclusions-ignored`, `exclusions-dropped-on-save` and `exclusions-column-hidden`; `11-rfq002-verdict.png` for `float-arithmetic`. Every other red capture was written by the run (its hash is in the run's JSON) and was then deleted unread, to keep the package small; I rely on none of them.

All kept captures are filed in `C:\Users\danie\Pictures\xray\xray\P\P-11\2026-11-05\` (labels `p11-rerun`, `p11-baseline`, `p11-red-<variant>`).

## What I relied on

- The integration tip `7e1d0872b` as checked out, unmodified (`source.commit`, empty `source.changes`, empty `git diff -- src` after every run).
- The reader in `browser/p11-rerun.mjs` and the Python decimal cross-check, not the app's own `lineAmountMinor`, `formatMinor` or `compareRfqOffers`.
- The stored RFQ read from `localStorage` for the stored-state checks.
- The wording of the app's sentences (verdict, warnings, reason, refusal) as fixed text the harness expects; the numbers and the choice of lowest offer are the reader's own.
- The 2026-10-29 README for the design intent: only offers that match every line with the same exclusions are compared on price; a partial or differing offer is never ranked; when full-scope offers state different exclusions no offer is named.

## Limits

- **Sending or PDF export of the RFQ, offer validity dates and multi-currency are outside the acceptance sentence and were not run.** The request is text on screen; nothing is sent or exported. Offers are typed in by hand in the RFQ's one currency (AUD) and one unit (ea). Late replies and validity are not checked by the app.
- Dev browser only, headless Chromium on one machine, two sizes (1280x800, 834x1112) per the proof brief; no phone-size view was run. Jev review is pending.
- The exclusion comparison is free text, case and spacing ignored, order ignored. "Delivery" and "Delivery to site" are different exclusions and make offers not like for like; not run in the browser.
- Browser walks cover "grade differs" only. A required attribute the supplier does not state, a unit mismatch, an exclusion list in another order, a supplier named twice in one RFQ, an offer from a supplier who was not asked, ties in total, the "tax included" option and the 20-offer and 100-RFQ limits are covered by the unit suite or not at all, not by these runs.
- The reply-by date is typed day first (`30112026`); the date check relies on a day-first browser locale and fails visibly otherwise. The fixture's reply-by 2026-11-30 must be moved later to re-run after that date (the app refuses a past date).
- The unit suite was run green only; it was not run against the breaks.

## Self-walk

- **Empty.** With nothing typed, Prepare RFQ is disabled (`w-empty-form-cannot-prepare`). Add offer is disabled until a supplier is chosen. A blank rate is a line not priced, never zero: C's rail shows "Not priced" and counts as a scope gap. An offer that prices nothing (S3) shows "0 of 1 lines", total 0.00, a warning, and is never named lowest (`h-empty-offer-never-lowest`); a ranking that treated blank as zero would name it.
- **Duplicate.** A second RFQ with the reference "rfq-001" (other case) is refused with "Each request for quotation needs its own identity and reference."; still one RFQ card and one stored RFQ (`w-duplicate-reference-refused`). A supplier who has replied is no longer offered in "Offer from" (`p1-replied-supplier-cannot-reply-again`), and a supplier whose offer was removed is offered again (`p3-removed-supplier-can-reply-again`).
- **Huge.** RFQ-002: quantity 9999999999.999999 and rates one millionth apart give totals near 10^21 cents, exact to the cent on screen and in storage (`h-exact-beyond-number-precision`); the float break turns it red.
- **Reload.** After a reload both RFQs come back whole: all six reader checks and both stored-state checks for each (`r`, `rh`), and the verdicts equal those before the reload.

## Observations (not fixed, none makes the acceptance sentence false)

1. **UTC date in the request.** `prepareRfq` stamps `preparedAt` with `new Date().toISOString()` and refuses a reply-by earlier than `now.slice(0, 10)` (procurementActions.ts line 83), both the UTC date. Capture 01 shows "Prepared by QA estimator on 2026-11-04" in a session run at about 06:00 Brisbane on 2026-11-05. By reading the code (not run), between midnight and 10:00 Brisbane a reply-by of the previous local day would be accepted, and the request text carries the previous local date.
2. **Desktop table wrapping.** At 1280x800 the comparison table wraps inside words (see What I read). Legibility only; the values are correct.
3. **One differing offer silences the verdict for everyone.** In phase 2 A and B still agree with each other, but the verdict reads "No offers can be compared on price yet." because E (full scope, cheapest) states different exclusions. This is the documented design (2026-10-29 README, "no lowest offer is named"), and the warning explains it, but the first sentence could mislead an estimator. An OWNER-QUESTION for the chief, not a defect.

## Proposed register wording

**Is the whole acceptance sentence demonstrated? Yes, in the development browser at both sizes.** "Supplier offers compare matched scope and exclusions" is shown by: offers compared line by line over matched scope (matched, differs with the reason, not priced) with a matched total and an n-of-N scope; exclusions compared, so full-scope offers with different exclusions are not ranked against each other; every amount, status, scope count, group and lowest offer computed independently from the typed inputs (with a second implementation for the cents) and equal to the screen and to the stored RFQ at 1280x800 and 834x1112; kept after a reload; and nine named breaks at engine, storage and display layers each turned the matching checks red at both sizes. The register row stays partial only for the limits it already names, which the acceptance sentence does not mention: whether those must close before verified is the chief's call.

Proposed text (ASCII): "Supplier offers compare matched scope and exclusions. Re-proved at 7e1d0872b with a reader that computes every line amount, matched total, scope count, like-for-like group and lowest offer from the typed inputs alone (BigInt cents, half up, cross-checked in Python decimal) and compares them with the screen and with the stored RFQ at 1280x800 and 834x1112. Five offers to RFQ-001, one not pricing an item, one with a C350 post, one with a second exclusion, give B lowest at 1,686.80 while the cheaper partial offers C (1,037.00, 2 of 3 lines) and D (563.97, 2 of 3 lines) are named and never ranked; adding the cheaper full-scope offer E with an extra exclusion makes the comparison say no offer is like for like, and removing it restores B; totals near 10^19 are exact to the cent; the comparison is kept after a reload. Nine named breaks at the engine, storage and display layers each turn the matching checks red at both sizes. Remaining: requests are not sent or exported as PDF; offers are typed, in one currency and unit, with no validity dates."

Pin: Code commit `7e1d0872b5608dec983aefa808e81f39d9bfe990`. Code: `src/studio/pricing/procurement.ts`; `src/studio/pricing/procurementActions.ts`; `src/studio/pricing/RfqSection.tsx`; `src/studio/pricing/ProcurementSection.tsx`; `src/studio/pricing/procurement.css`; `src/studio/pricing/priceBooks.ts`. Re-proof: proof/growth/2026-11-05-p11-rfq-rerun/README.md.
