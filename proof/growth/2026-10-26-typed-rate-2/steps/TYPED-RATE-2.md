# Typed rate, second pass: the independent check (walk 40) and the quote it exposed

No register row is ticked by this package. It answers the independent walk of the typed-rate path (proof/growth/2026-10-24-chrome-checklist, "Walk 40", commit 0bf46bb4) and walk 37 S7. It supersedes the wording in proof/growth/2026-10-26-typed-rate (that package's harness checks the earlier wording and is kept as the record of the first version).

## What walk 40 found, and what was done

| Finding | Done |
|---|---|
| B1 The quote prints no Total when the tax basis is "not stated", and with a mix prints "Total AUD 220.00" under lines that add to more | The draft quote now says "Totals by tax treatment. These groups are not added together because the lines are taxed differently." when the lines are taxed differently, labels each group (Subtotal, Tax, "Total with tax (these lines)"), and ends a single group in "Total (<tax label>)". The sealed (issued) quote labels each total with its tax treatment and says the groups are not added together; the on-screen summary says the same |
| B1 The quote says "Quantities come from drawing takeoff" next to "All quantities entered by the estimator" | The basis sentence follows where the quantities came from (entered, material register, or both) |
| B1 The quote shows "Typed by you" and a SHA-256 to the customer | A typed rate prints as "rate entered by the estimator, effective <date>; not from a supplier price sheet", with no file name or hash. The supplier is now "Entered by the estimator" (rates saved before the change are still recognised) |
| B1 "Prepared 2026-10-25" (the UTC day) under rates effective 2026-10-26; reference Q-20261025 | Prepared, Issued and Approved print the reader's local day; the default reference uses the local day; the exact UTC instant stays in the record |
| (walk 37 S4) the issued PDF opens with an Issue ID, a UTC timestamp, a hash and the factor order | Those lines moved to "Record details (for your files; not needed to read the quote)" at the end; the text is unchanged |
| L1 The same description per m2 became revision 3 of the "per m" book, so the m lines said "Newer pricing is available" | One book per description and unit, matched without regard to case or extra spaces |
| L2 Typed rates are not under Settings > Price sheets, which the page points to | The note now says rates are saved with the project (Library tab) and that the Settings reference sheet is a separate list |
| S1 The guide says "import a supplier price sheet"; Estimate opens on the Library | Estimate opens on the Priced worksheet when there is no price book or there are lines; the guide step is reworded in the owner-journey change (chat 89, e1f9ec5a) |
| S2 Quantity 0 and rate 0 make AUD 0.00 lines; 320 characters and 41 characters are silently cut | Zero is refused with a sentence; over-long entries are refused with their length ("301 characters; the most is 300"), never cut |
| S3 A half-typed line is lost on reload | It is kept per project on this device and restored; the unit and the tax choice stay between lines |
| S4 A 300 character description with no spaces widens the worksheet to 3121 px | The section's column can no longer grow past the section; the card wraps. Also a 300 character word is broken inside its column on the quote PDF (it ran off the page), and the numbers beside it in the on-screen issued quote are never broken |
| S5 The two-tab card's words | Not changed here: it is the tab lock, outside the pricing folder; passed to chat 89 |
| (walk 37 S7) After "Mark quote as issued" the page jumps to an unrelated section | The issued quote is scrolled into view; without the fix its heading is at y 876 of an 800 px window |
| "tax unspecified", "source line 2", "1 lines" | "tax not stated", no source line on a typed rate, "1 line" |

Not reproducible from the first steps note (corrected here): the form has no currency field, so a bad currency code is refused only by the unit test; a line break in the description is turned into a space by the browser before the app sees it (the CSV escaping of a line break is unit-tested); and "the form clears" is now "what it is, quantity and rate clear; unit and tax stay".

## Proof

- Unit: `src/studio/pricing/typedRate.test.ts`, 19 tests (10 in the first version); the whole pricing folder runs 179 tests. Each new behaviour has a test, and these single breaks each made exactly one test fail and were restored: mixed groups printing a bare Total; the UTC day on the quote; a zero rate allowed; the unit left out of the book name; a case-sensitive match; the old quantity sentence; the wrap and fingerprint fix removed; the issue scroll removed (browser).
- Golden: `src/studio/pricing/fixtures/unsealed-quote-pdf-text.golden.json` pinned the old unsealed quote text, including the contradictory sentence and the UTC issue time. It was regenerated on purpose. The draft differs only in the quantity sentence; the issued quote differs in the local issue date, the Issue ID and issue instant moving to the record details, and the quantity sentence. The test now runs for any time zone because it uses a day the same in every zone.
- Browser: `browser/typed-rate-2.mjs`, desktop 1280x800 and tablet 834x1112, headless, fresh profile per size, real pointer clicks, the synthetic printed-scale plan only. 25 checks pass at each size: the worksheet opens first; zero, over-long and comma entries are refused in words and nothing is cut; unit and tax stay and the rest clears; another unit is another book with no "newer pricing" mark; case and spacing reuse the rate; a long description stays in its column; a half-typed line survives a reload; the default quote reference uses the local day; a downloaded draft quote (mixed tax) never calls one group the Total, says where the quantities came from, is dated by the local day and shows nothing meant for the estimator; an issued quote is in view right after issuing and its record details come last; plain words (tax not stated, no source line, 1 line). Evidence: `browser/typed-rate-2.json` (source commit feddc187, clean tree), `browser/typed-rate-2-red.json`; the draft and issued PDFs are in each `runs/` folder.
- Red run: against integration e1f9ec5a (without this change) the same journey fails at the first check at both sizes: `opens-on-the-worksheet` (the worksheet tab is not pressed). That server was started from a separate clone at the integration tip.
- Captures inspected at both sizes: the worksheet that opens first, refusals in red beside the button, the long description wrapped, the quote section, and the screen right after issuing. The two PDFs were read line by line as extracted text (this environment cannot render a PDF page): the draft shows the grouped totals and the corrected basis; the issued one shows the sealed totals labelled by tax treatment and the record details last.
- Servers: ports 8083 and 8084 were started from this session's clones and stopped by an identity-checked cleanup that matched their command lines.
- Re-proofs: `PriceBookPanel.tsx` and `quotePdf.ts` are dependencies of 14 rows (E-01, E-02, E-04 to E-07, E-10 to E-15, B-02, Q-07); each was re-run and re-pinned in this branch (E-01 and E-02 share one package and are pinned together). `node scripts/proof-expiry.mjs` shows every verified row current.

## Second round: what walk 43 (the independent re-check of this pass) found, and what was done

The checker re-ran its break list on this pass (proof/growth/2026-10-24-chrome-checklist, "Walk 43", 1819f55d) and confirmed the fixes above except these, now fixed in the same package:

| Finding | Done |
|---|---|
| The issued quote of only "tax not sure" lines ends "Total AUD AUD 1011.00" and never mentions tax | The sealed total is labelled with its tax treatment when it is not stated, as well as when there are several groups; the PDF writes the currency once, in the amount ("Subtotal", "Total", no "AUD AUD") |
| Zero factor rows (escalation +0.00, discount 0 percent and so on) printed for the customer | A factor that is nothing is not printed in the PDF; the rows still add to the total without it |
| The draft shows "entered" under every row, "Subtotal (tax included (10%))", and says the origin of the quantities twice | The source note appears only when it says something; a label with its own bracket is written without nesting; the closing sentence says only "Quantities require site verification." because the basis lines already say where they came from |
| The worksheet column still scrolls sideways (3297 px) because "Tender alternates and scenarios" carries the long description | Labels, legends, summaries and fieldsets in the price book area wrap anywhere; the browser check measures the whole section (scrollWidth 596 of 596; with the rule removed it was 1875) |
| The 51st change of one typed rate is refused, but the sentence is 12,060 px below the Add button | A refusal from adding a line is shown beside the button; the browser check makes 51 changes and requires the sentence within one screen of the button |
| React logs "two children with the same key" six times per size after Mark quote as issued | Cost control listed one currency per tax group, so a quote with two AUD groups gave two AUD options; the list is now one entry per currency; the check requires no such console error (with the fix removed it fails) |
| A long description's book name shows "#cce844" | The fingerprint is not shown on the worksheet (it stays in the stored name) |
| The quote form's messages (made, refused) land in a status line far from its buttons | The quote form also says what happened right under its buttons and brings a refusal into view |
| On screen, the review and issued breakdowns show two identical "Estimate breakdown (AUD)" tables each with a bare "Total AUD" | Not changed: the two tables are two different tax groups of one sealed quote; the page now says they are not added together, and each is headed with its currency. Giving each its tax treatment in the on-screen heading is left (see Limits) |

Proof for this round: the same browser harness now makes 28 checks at each size (the first 25 plus the section width, the console key warning and the 51st refusal); mutations of the label rule and of the currency list each made exactly its check fail and were restored; unit tests for the sealed labelling, the zero rows and the closing sentence. Evidence at source commit 85fee39c (clean tree) in `browser/typed-rate-2.json`, with the red run against integration dd08d36c in `browser/typed-rate-2-red.json` failing at `quote-says-who-set-the-quantities`.

Added limit: the two on-screen breakdown tables are headed by currency only.

## Limits

- The worksheet CSV export still writes "Added at" in UTC (it is data, not a document for a customer).
- A quantity of exactly 1,000,000,000 is still accepted (the stated maximum).
- The tab-lock card's words (walk 40 S5) are not changed.
- The sealed quote's totals for different currencies were already separate groups; they now say so, but no currency conversion was changed.
- The PDF layout was checked as text and positions, not as a rendered page.
- No Jev review, and no production, native or hardware claim.
