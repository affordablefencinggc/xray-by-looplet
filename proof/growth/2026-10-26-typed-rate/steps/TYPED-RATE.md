# Price a line with your own rate (walk 37, B1)

> Superseded in part: the independent walk 40 found problems in this first version (the quote's totals over mixed tax, typed-by-you wording on the quote, the same description per another unit, silent zero and cut-off entries, a lost half-typed line, layout). They are fixed in proof/growth/2026-10-26-typed-rate-2, whose harness checks the current wording. This note and its harness describe the first version and are kept as its record.

No register row is ticked by this package. It removes the one point where the fresh-owner journey (proof/growth/2026-10-24-chrome-checklist, Walk 37) could not continue: a builder holding only a PDF plan had no way to price anything, because the Priced worksheet accepted only a rate chosen from an imported supplier price sheet.

## What changed

- Estimate > Priced worksheet now has "Price a line with your own rate" at the top. It is open while there are no lines and collapsed once there are some. Fields: what it is, quantity, unit, your rate for one unit, and whether the rate includes tax (not stated, not included, included, with an optional percent).
- The rate is saved the way an imported one is: a real price book revision named "Typed rate: <description>", supplier "Typed by you", source reference "Typed in X-Ray on <local date>; not from a supplier price sheet". Its source is the one-row CSV the typed values make (name, size, SHA-256, header and column mapping), so the library, the worksheet, the exports and the quote read it exactly as they read a file import. Nothing in the price book schema changed, and old libraries open as before.
- The same description, unit, rate and tax reuse the saved rate (a second line, not a second book). A different rate for the same description is a new revision; lines priced earlier keep their rate and say "Newer pricing is available".
- A typed line is one library revision, so it saves through the same lock and revision check as every other change.
- The empty-state text now names both routes: type a rate, or use a price book.
- Code: `src/studio/pricing/typedRate.ts` (logic), `TypedRateForm.tsx` (form), a small wiring change in `PriceBookPanel.tsx`, two lines of CSS in `priceBooks.css`, and the new suite listed in `scripts/src-test-files.json`.

## Proof

- Unit: `src/studio/pricing/typedRate.test.ts`, 10 tests. Amounts are hand-computed in the tests (22.13 x 85 = 1881.05; with 10 x 85 = 850.00 the total is 2731.05; with 10 x 90 = 900.00 it is 3631.05). The source hash is pinned to a literal computed with `sha256sum` and with node:crypto, not with the module under test.
- Mutations, each making exactly one test fail and then restored: reuse check always false; UTC date instead of the local date; thousands separator accepted; tax basis ignored when comparing rates; and removing the single-revision step (this one was found by the browser run first: the first valid line was refused by the save check "Price book revision changed", and a unit test for it was added).
- Browser: `browser/typed-rate.mjs`, desktop 1280x800 and tablet 834x1112, headless Chromium, fresh profile per viewport, real pointer clicks, the synthetic printed-scale plan only. 19 checks at each size pass: the form is on the worksheet on the first visit with no price book; it fits the width with 44 px controls; six refusals each name what to type, are on screen next to the button and add nothing; 22.13 m at a typed 85 is AUD 1881.05 and the line card, strip and message say it is a typed rate; the form clears for the next line; the same rate gives AUD 2731.05 from one book; a changed rate gives AUD 3631.05 with the two earlier lines marked as older; no horizontal overflow; the lines survive a reload; the import route is still offered. Evidence: `browser/typed-rate.json` (green, source commit 8072a86d, clean tree), `browser/typed-rate-red.json`.
- Red run: against integration 819f7955 without the change the same journey fails at the first check at both sizes (`form-on-worksheet-first-visit`, form count 0). That server was started from a separate clone at the integration tip; the harness records this clone's HEAD as its source commit.
- Captures inspected at both sizes (`runs/desktop-1280x800`, `runs/tablet-834x1112`, five each, plus the red ones): the empty worksheet with the form, a refusal in red beside the button, the first priced line, three lines over two revisions, and after a reload.
- Servers: both dev servers (ports 8083 and 8084) were started from this session's clones and stopped by an identity-checked cleanup that matched their command lines; both ports had no listener afterwards.

## Self-walk (edge cases tried)

- Empty description, empty unit, empty rate, a rate with a thousands separator, a rate with letters, a negative rate, more than six decimals, an empty quantity, an exponent quantity, a negative quantity, an over-large quantity, an invalid tax percent and a non-three-letter currency are all refused with a sentence and change nothing (unit test and browser).
- A leading dollar sign on the rate is dropped; a comma is refused rather than guessed.
- A description with a comma, a quote or a line break survives the CSV round trip.
- The date on the rate is the local day, not the UTC day (the issued quote in walk 37 showed the UTC day).
- Typing a second line, a changed rate and a reload each work once.
- Not tried: a second currency in the same project, a screen reader, a book with 50 revisions (the code refuses the 51st with a sentence; not exercised in the browser), and the browser storage quota.

## Limits

- The tax choice defaults to "Not stated", so totals read "tax unspecified" until the person says. That is honest but is a phrase a builder may not know; a plainer label belongs to the wider wording pass.
- A typed rate has no source beyond "typed by you". The quote and the worksheet say so; nothing is claimed about the rate being right.
- The quantity still has to be typed. Offering the 3D model's wall lengths as quantities (walk 37 L1) and carrying a traced quantity into the rate form (L2) are the next steps; this package does not do them.
- The worksheet line still shows "source line 2" (the line in the generated CSV); harmless but not meaningful to a builder.
- No Jev review, and no production, native or hardware claim.
