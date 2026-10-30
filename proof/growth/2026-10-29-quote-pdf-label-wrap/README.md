# Quote PDF: a long breakdown label wraps left of its amount (2026-10-30, worker w-quality)

Branch `feature/qs-e08-component-csv` in `C:\repos\xray-engine-w-quality`. The branch carries integration `7683fbe5d` (waves 26 to 29, merged at `28cd4e335`; `9253473d` is inside it).

- **Code commits:** `9141ea63f` (the fix), `e8074abea` (tests: the 8 pt gap from the item's own indent; a sealed quote whose label has a run of spaces pinned byte for byte as made at `4f839ef28`), `41b001027` (test: the page end).
- **Rows:** E-13 and E-15. This closes the open long-label defect written on both rows on 2026-10-29 (found by w-editor). Neither row is claimed verified here; Jev review is pending.
- **Expiries:** `quotePdf.ts` changed, so E-03 and E-13 are newly expired (see `gates/gates.txt`). Not re-pinned here.
- **No new test file.** The tests are in `src/studio/pricing/quoteSeal.test.ts`, already in the manifest.
- Development browser only (headless Chromium, the app's dev server from this clone). No production, native or customer-data claim.

## What was wrong (measured)

The breakdown under "Approved estimate" (sealed quote) and "Estimate - draft, not yet approved" (draft quote) drew each label on one line. With the previous writer (`quotePdf.ts` at `9141ea63f^`) in the browser journey below:
- the 150-character fixed preliminary ran from x 60.0 to 593.8 pt and the 200-character percentage preliminary to 597.8 pt, on the same baseline as their amounts at x 468 (`AUD 500.00`, `AUD 34.64`): pdf.js reads both pairs as overprinted;
- the A4 page is 595.28 pt wide and the right margin is 547.28 pt, so the end of each label is off the page: the text layer stops at "... weekly inspection" and "... edge protection, edg", and the rest of each label is not printed at all.

## What changed (`9141ea63f`)

`src/studio/pricing/quotePdf.ts`, the breakdown rows (one loop serves the sealed and the draft quote):
- the room for a label is from its own indent (48 pt, or 60 pt for an "of which" item) to 8 pt before the amount column at 468 pt;
- a label that fits is drawn exactly as before (a single `text` call, white space untouched, so sealed PDFs of quotes with short labels keep their bytes);
- a label that does not fit is broken by the font kit's own wrapper at that width; the first line carries the amount, each further line is 13 pt lower at the same indent;
- the page-end check reserves room for all the lines of a row, so a wrapped label is never split from its amount across a page.

## Evidence

### Unit tests (`src/studio/pricing/quoteSeal.test.ts`)
- Before the fix (`gates/tests-before-fix-at-4f839ef2.log`, made by the previous session at `4f839ef2`): 15 tests, 14 pass, 1 fail: "sealed: the long label takes more than one line".
- After (`gates/unit.log`, at `41b001027`): `quoteSeal.test.ts` and `quotePdf.test.ts`, 29 tests, 29 pass. Three tests are about the wrap: a sealed and a draft quote with a 148-character label (amount on the first line, every line ends 4 pt or more before the column and inside the margin, 13 pt apart, every word in order); one-letter words that fill each line to within a word of the 8 pt limit from the item's indent; 1 to 40 measured lines moving a two-line and a three-line label through every offset from a page end (nothing under the bottom margin, the label and its amount on one page; 80 placements).
- **Broken on purpose** (`tests/red-mutations.mjs`, `gates/mutations.json`): 8 mutations of `quotePdf.ts`, each alone, each turns at least one test red; the suites are 29/29 again after each restore. They are: no wrap (the defect as found); every label run through the wrapper (the byte-for-byte sealed golden goes red); no 8 pt gap; the room measured from the page margin instead of the indent; the amount on the last line; 12 pt instead of 13; extra lines at the page margin instead of the indent; no page-end room (red at 28 lines).

### Browser journey (`browser/label-wrap.mjs`)
Headless Chromium at desktop 1280x800 and tablet 834x1112, a fresh profile per viewport, real clicks and key presses. In Estimate: a typed priced line "Synthetic fence panel ..." (155 characters, 7 each at AUD 148.57, tax excluded 10%); a fixed preliminary of AUD 500.00 whose label is exactly 150 characters; a 3.33% percentage preliminary whose label is 200 characters (the form's maximum; its printed row adds the basis). Then Review quote for issue, Download draft quote PDF, Mark quote as issued (approved by, exclusions), Download issued quote PDF. Each PDF is saved in `runs/<viewport>/` and read back in node with pdfjs-dist (text runs and positions).
- **Green** at `30fab33e2` (`browser/label-wrap.json`): PASS, 2 runs, 76 checks (38 a viewport), 10 captures, 4 PDFs. Per PDF: the line description wraps to 3 lines, rightmost end 296.17 pt before the Qty column at 303, 12 pt apart, every word in order, "7" on its first line; the fixed item wraps to 2 lines (rightmost end 447.72 pt), the percentage item to 3 lines (445.22 pt), both 13 pt apart, every word in order, `AUD 500.00` and `AUD 34.64` on the first line at x 468; no two of the 49 (draft) or 59 (issued) text runs cross; the rightmost run ends at 541.59 pt, inside the 547.28 pt margin; the bold Total is `AUD 1732.09`, the review's total. No browser errors. `41b001027` adds only a test after this run; no file the journey depends on changed.
- **Expected red** with `quotePdf.ts` from `9141ea63f^` in the working tree (`browser/label-wrap.red.json`, `runs-red/`): failed at both sizes, 16 of 38 checks a viewport (one line each, ends at 593.79 and 597.79 pt, words missing, the two overprints, past the margin), as described above. The file was restored with `git checkout` afterwards.

### Captures (each opened and looked at)
- `runs/*/02-draft-pdf-page-1.png`, `04-issued-pdf-page-1.png`: the whole page 1 drawn by pdf.js. The description wraps in its column; under "Estimate - draft, not yet approved" / "Approved estimate - Rev A" the two "of which" items wrap under their own indent on 2 and 3 lines, with `AUD 500.00` and `AUD 34.64` on their first lines and clear space between the text and the amounts; Tax `AUD +157.46`, rule, `Total AUD 1732.09`; exclusions, approval and record details on the issued one. One page each.
- `runs/*/03-draft-pdf-breakdown.png`, `05-issued-pdf-breakdown.png`: the breakdown band zoomed to the viewport width; the same, legible.
- `runs-red/*/02..05`: the previous writer: each item label runs straight through its amount (the glyphs of "delivery, erection" and "AUD 500.00" are drawn on top of each other; likewise "scaffold tags" and "AUD 34.64") and off the right edge of the page.
- `runs/*/01-review-breakdown.png` and `runs-red/*/01-review-breakdown.png`: the in-app review; see the new finding below.

## New finding, not fixed (outside this slice)

In Estimate > Review quote for issue the breakdown table's Amount column is squeezed when labels are long, so the figures break in the middle at both sizes: "10 / 39. / 99" for 1039.99, "+0. / 00", and at the tablet size even the heading "Amo / unt" (`runs/*/01-review-breakdown.png`, green and red alike). The labels take the width and the amount cell can break anywhere: `.price-books th, .price-books td { overflow-wrap: anywhere }` in `src/studio/pricing/priceBooks.css`, and `BreakdownTable` in `src/studio/pricing/PriceBookPanel.tsx` does not give the amount cell the existing `price-scalar` class (nowrap). A one-line fix would be `className="price-scalar"` on the two amount cells of `BreakdownTable`, or `.price-table-wrap tr[data-row-kind] td:last-child { white-space: nowrap; overflow-wrap: normal; }` in `priceBooks.css`. Not done here: it is not the PDF defect this delivery closes, and a change to either file expires ticked pricing rows. The same table renders the sealed approval panel; that panel was not captured with long labels here.

## Limits
- Labels are wrapped by the font kit's own wrapper (`pdfFonts.ts`); a single word wider than the room is broken at the room's edge, as in every other wrapped paragraph of the quote.
- Proved in the development browser and in node only. Jev review is pending.

## Proposed register wording

**E-13** (verified; the chief re-pins): replace the open-defect note with: "Long-label defect closed 2026-10-30 (w-quality): in the issued (sealed) and draft quote PDFs a breakdown label that does not fit left of the amount column wraps there, 13 pt a line under its own indent, with the amount on its first line; a label that fits is drawn exactly as before (sealed PDF bytes pinned). In the browser at both sizes a 150-character fixed preliminary and a 200-character percentage preliminary print on 2 and 3 lines ending at least 20 pt before the amount column, nothing overprints and nothing passes the margin; the previous writer printed both labels through their amounts and off the page. Code commits `9141ea63f`, `e8074abea`, `41b001027`. Proof: `proof/growth/2026-10-29-quote-pdf-label-wrap/README.md`."

**E-15** (partial; stays partial for its own remaining items): the same sentence, replacing its copy of the open-defect note.
