# N-08 slice: import containment routes and segments from a plain CSV

Requirement: **N-08 Cable tray and containment routes** - Lengths, fill and clearances follow actual routing. The register said route lengths are typed. This slice adds a bounded import on the shared reader. The row stays partial and unticked.

## What it does

Under the segment list there is an Import containment routes and segments from a CSV box (paste or file upload). Columns: route, segment, length m, circuits, and optionally allowance m. One row is one straight segment; the route's circuits (comma separated, quoted) and allowance are repeated on each of its rows and must agree. A row becomes a segment with its length sourced to the file and line; the first row of each route becomes the route, with its circuits and, when given, its allowance sourced to the file and line.

- Every problem is a sentence naming its line: a blank, Unknown, zero or non-numeric length ("not taken as zero ... Unknown is never turned into zero"), a blank route or segment, blank or repeated circuits, an allowance that is neither blank nor a plain number above zero, a route whose rows disagree on circuits or allowance (refused, not resolved by guessing), a route already in the list, a row with the wrong number of fields, a missing, repeated or unrecognised column (no alias), an unclosed quote, a file over 200,000 characters, lists over 500 routes or 5,000 segments.
- All or nothing; the same file again is refused rather than doubled.
- A blank allowance means none supplied (it stays blank).
- Nothing is judged at import: the containment check judges imported routes exactly as typed ones (a unit test shows an identical result apart from the source text, including 17.5 m for R1).

## Evidence

Code commit `94940617440cb2bf3f6d8a34dfb81813d8b5e02b`: `src/studio/industries/electrical/containmentImport.ts` and the box added to `ElectricalDraftPanel.tsx`; unit tests `containmentImport.test.ts` (5). Browser (`browser/n08-containment-import.mjs`, real pointer events and a real file chooser, 1280x800 and 834x1112, synthetic file): a file with an Unknown length, a route whose rows disagree and a bad allowance is refused naming lines 2, 4 and 5 and adds nothing; a good file adds 2 routes and 3 segments with file-and-line sources and a blank allowance left blank; Calculate gives R1 15.5 + 2 = 17.5 m and C1 on R1 and R2 at 22.5 m (order 23 m); the same file again is refused; the rows survive a reload. Captures at both viewports were inspected. Break on purpose: with non-numeric lengths accepted again the unit tests and the harness fail (tests/red-unknown-length-accepted.log); the file was then restored. tsc clean, full src suite 0 failures, smoke 90 screens with 0 problems.

## Limits (why the row stays partial)

Lengths come from a plain table, not measured from a route on a plan. Tray or conduit fill and clearances are not modelled, and no support spacing or bend radius is checked. One bad line stops the whole file; a route must be repeated consistently on each row. Verified in the live development browser at the two viewports only, on synthetic data; no qualified review, Jev review pending, no production, native or hardware claim.
