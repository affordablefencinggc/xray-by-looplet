# Quote PDF: the rule over the totals clears the letters under it and the line over it (w-plan's E-03 read-back)

Rows: none of its own. E-13 and E-03 (the quote PDF) list `quotePdf.ts`, so both expire with this change (see "Expiry"); no row is ticked, unticked or reworded here and the register is not edited. Jev review is pending and nothing here claims approval. No production, native or hardware claim.

The request: the chief passed on w-plan's read-back of the E-03 quote PDF at 07a71cc8d: "the rule above the Total line touches the tops of the bold Total and AUD 61.05; Liberation's ascent differs from Helvetica's, so the gap probably needs re-measuring from the font's own metrics. Fix it on a tiny branch with a test that measures the gap."

Branch `feature/editor-quote-total-rule` (clone `C:\repos\xray-engine-w-editor`), started from the integration tip 07a71cc8d. Commits: 16c20378a (the fix and its test); the proof commit follows. Gates and every number are in `tests/gates.txt`.

## What was wrong

In an issued (sealed) quote the rule over the bold 11 pt "Total ... AUD 61.05" line was drawn 8 pt over that line's baseline. The capitals of Liberation Sans Bold are 1409 units of 2048, 0.688 em, which is 7.57 pt at 11 pt, so the rule was 0.43 pt over their tops and, with half the rule's own 0.7 pt thickness, 0.08 pt clear of them: touching. (The font's capital height and descender, 1409 and -434 units of 2048 for both faces, are what the test reads from `LiberationSans-Bold.ttf` itself.) The same fixed 8 pt was used over the 10 pt bold Subtotal line of a draft or an unsealed issued quote, where it left 0.77 pt. Helvetica's published capital height is 0.718 em, so it would not have been clearer when the page was drawn in Helvetica; I did not draw an old PDF to measure that.

## What changed

`src/studio/pricing/quotePdf.ts`:

- `ruleOver(size)`: how far above a line's baseline to draw a rule that sits over it, the tallest capital of either face (0.72 em) plus 3.5 pt, rounded up to half a point: 11 pt for a 10 pt line and 11.5 pt for an 11 pt line.
- The rule over the totals of a draft or unsealed issued quote is `ruleOver(10)` over the Subtotal baseline (it was 8). In a sealed quote the heading of the approved estimate is 8 pt lower than the rule's reference line already, so it stays as it was.
- In a sealed quote the Total line is 4 pt lower than the last row (the page-break check asks for 24 pt instead of 18) and its rule is `ruleOver(11)` over it, which puts the rule 5.5 pt under the baseline of the Tax row above it, clear of that row's descenders too. Everything after the Total in a sealed quote moves down 4 pt; no text changes and the quote golden is untouched.

`src/studio/pricing/quotePdf.test.ts`, one new test: it reads the capital height and the descender from the Liberation Sans Bold file with fontkit, writes a draft, an issued and a sealed quote, takes every horizontal rule longer than 400 pt on the first page from the drawing operators, finds the nearest text line over it and under it from the pdf.js text runs, and requires 2.5 pt of clear paper between the rule and the capitals under it and between the rule and the descenders of the line over it.

## Evidence

| What | Where | Result |
|---|---|---|
| Unit tests | `quotePdf.test.ts` (one new test) and the 8 other suites of the gate | 146 of 146 pass. |
| The previous writer, measured | `tests/red-mutations.mjs` with `PREVIOUS=07a71cc8d` | the previous `quotePdf.ts` with this branch's tests: 1 test red (the new one, "draft: the rule at 631.89 is 0.77 pt clear of the capitals of Subtotal ..."), the other 21 green. |
| Deliberate breaks | `tests/red-mutations.mjs` / `.json` | 5 of 5 turn the new test red; restored 22 of 22. The rule back at 8 pt over the sealed Total; the sealed Total not lowered (the rule then runs through the Tax row's descenders); the rule back at 8 pt over the Subtotal; a capital counted as half an em; no clear paper above the capitals. |
| Capture script, green | `browser/total-rule.mjs` / `total-rule.json` | desktop-1280x800 and tablet-834x1112, headless Chromium: 5 checks at each size, 0 browser errors; 2 captures at each. |
| Capture script, red | `browser/total-rule.red.json` | the previous `quotePdf.ts` put back: the sealed check fails at both sizes (0.08 pt); 2 captures at each. |
| Gates | `tests/gates.txt` | `run-src-tests` 5331 tests, 5330 pass, 0 fail, 1 skipped; `tsc --noEmit` exit 0; `npm run build` exit 0; planning suites 34 of 34; expiry check run. |
| Expiry | `tests/newly-expired.mjs` / `.txt` | 2 rows newly expired by this branch: E-13 and E-03. |

Measured from the written PDFs (page 1, clear paper in points; the two figures are under the rule, over the capitals below it, and over the rule, under the descenders above it):

| Quote | Before | After |
|---|---|---|
| Sealed, rule over the bold "Total AUD 61.05" (11 pt) | 0.08 pt over the capitals, 2.74 pt under the Tax row | 3.58 pt over the capitals, 3.24 pt under the Tax row |
| Draft, rule over the bold "Subtotal (plus tax 10%) AUD 55.50" (10 pt) | 0.77 pt over the capitals, 9.74 pt under the line item | 3.77 pt over the capitals, 6.74 pt under the line item |

### Captures (every one opened and described)

The captures are the page drawn by pdf.js on a canvas at 2.4 times, two regions stacked with a grey strip between: on top the left of the page (labels), under it the right (amounts), cut from the same three lines. They are byte for byte the same at the two viewport sizes (same sha256), so each description holds for both.

- `runs/<viewport>/01-issued-quote-total-rule.png` (fixed): left: "Subtotal", "Tax 10% (once, on the final net)", then the rule, with clear paper under it, then the bold "Total", and the top of the "Exclusions" heading cut by the region's edge; right: "AUD 55.50", "AUD +5.55", the rule with a visible gap and the bold "AUD 61.05".
- `runs-red/<viewport>/01-issued-quote-total-rule.png` (previous writer put back): the same lines with the rule lying on the tops of the bold "Total" and of "AUD 61.05", the defect that was reported; "Exclusions" sits a line lower.
- `runs/<viewport>/02-draft-quote-subtotal-rule.png` (fixed): left: the rule under the column headings, the line item "Treated pine post (FEN-M002) 3 ea ...", the rule over the totals with clear paper under it, the bold "Subtotal (plus tax 10..." (cut at the region's right edge) and "Tax"; right: the line item's "18.50" and "AUD 55.50", the rule, the bold "AUD 55.50" and "AUD 5.55".
- `runs-red/<viewport>/02-draft-quote-subtotal-rule.png` (previous writer): the rule is closer to the bold "Subtotal" and "AUD 55.50" (a thin gap, 0.77 pt) than in the fixed capture, and a little further from the line item.

## Limits (what this does not show)

- Drawn and measured with pdf.js and the fonts' own figures only; I did not open the PDFs in Acrobat, Preview, Chrome's viewer or a printer.
- One synthetic quote (three posts at AUD 18.50, 10 percent exclusive tax, so AUD 55.50, 5.55 and 61.05). The sealed multi-currency form ("Totals by currency and tax treatment") uses the same rule code, with one rule per group; the test covers one group. A draft with several tax groups has no rule between the groups, as before.
- The test measures page 1 only and the rules longer than 400 pt (the rule under the column headings and the rule over the totals; the headings rule is 6 pt under its heading's baseline, which is about 3.7 pt clear of the descenders by the same arithmetic).
- The first run of the capture script on a cold dev server reloads once while Vite optimises pdf.js ("Execution context was destroyed"); run it again.

## Expiry

2 rows are newly expired by this branch (`tests/newly-expired.txt`: expired at the branch tip 2, already expired at 07a71cc8d 0): **E-13** and **E-03**, both pinned at ea5de14b, changed since: `src/studio/pricing/quotePdf.ts`. The chief re-pins them.

## Proposed register wording (not applied)

One sentence for E-13 and E-03 where the quote PDF's layout is described: "The rule above the totals of the draft, issued and sealed quote PDFs is drawn clear of the capitals under it and of the line over it (at least 3.6 pt in a sealed quote and 3.8 pt in a draft, measured from the font's own capital height and descender)." Code commit 16c20378a (replace with your merge commit). Proof: `proof/growth/2026-10-29-quote-total-rule/README.md`.

## Reproduce

From the clone, with its dev server on 8127 (`node scripts/with-app-env.mjs vite dev --host 127.0.0.1 --port 8127`) for the browser commands:

    node --experimental-strip-types --test src/studio/pricing/quotePdf.test.ts src/studio/pricing/quoteSeal.test.ts
    PREVIOUS=07a71cc8d node proof/growth/2026-10-29-quote-total-rule/tests/red-mutations.mjs [out.json]
    node proof/growth/2026-10-29-quote-total-rule/tests/newly-expired.mjs 07a71cc8d
    node --experimental-strip-types proof/growth/2026-10-29-quote-total-rule/browser/total-rule.mjs http://127.0.0.1:8127/
    node --experimental-strip-types proof/growth/2026-10-29-quote-total-rule/browser/total-rule.mjs http://127.0.0.1:8127/ --expect-red    (with the previous quotePdf.ts put back: git show 07a71cc8d:src/studio/pricing/quotePdf.ts; restore with git show HEAD:<path>)

The deliberate-break runner puts the file back from its own bytes; run it on a clean tree and do not run other tests while it works.
