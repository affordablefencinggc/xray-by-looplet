# D-11: a scanned sheet's printed text read by the bundled OCR

Row D-11 (OCR and sheet indexing). Proposed: the "no optical character recognition" part of its remaining boundary is closed; the row stays partial for the other named limits (see the end). Synthetic fixture only. Jev review is pending and no approval is claimed. Development browser only: no production, native or hardware claim.

## Nothing was installed

The OCR the app already ships was used. Checked before any code: `package.json` lists `tesseract.js` (^7.0.0); `package-lock.json` locks `tesseract.js` 7.0.0 and `tesseract.js-core` 7.0.0 from the npm registry; the engine, its WebAssembly cores and the English language data are committed under `public/ocr/` (`eng.traineddata`, sha256 7d4322bd..., since commit 51061bf9) and are served by the app itself. The browser walk records every OCR request: all went to the app (`/ocr/worker.min.js`, `/ocr/tesseract-core-relaxedsimd-lstm.wasm.js`, `/ocr/eng.traineddata`), none to another host.

## What changed (code commit d65a25df)

- `src/studio/sheetSuggestions.ts`: `suggestSheetNameFromOcr` picks the tallest line OCR read with at least 60 percent confidence (tesseract's own measure) and returns it labelled `basis: "OCR"` with that confidence; text OCR is unsure of is never offered ("OCR found no text it is sure of"); a page image with nothing readable says "OCR found no text on the page image". `ocrLines` flattens tesseract's blocks to lines with their height.
- `src/studio/sheetOcr.ts` (new): renders each page with no text layer and reads it with the bundled tesseract worker, on this device; a page that fails to read says so.
- `src/studio/sheetSuggestionsPdf.ts`: after the text layer is read, only the pages with no text at all ("no text found on this page") go to OCR, at most 20 at a time; a page with text keeps its page-text answer.
- `src/studio/SheetManager.tsx`: an OCR suggestion reads "Suggested name read by OCR from the page image (not confirmed, OCR confidence 95%): SCANNED SITE PLAN" with Accept, Edit first and Ignore; the summary counts OCR suggestions apart ("2 of 3 pages have a suggested name: 1 from their printed text, 1 read by OCR from a scanned page image. Nothing was renamed."). A drawing with no scanned page reads exactly as before.
- Never vector text: OCR text exists only as a suggested name in memory until the person accepts it. It is not added to the page's text, the PDF, the tag readers or the plan trace (Python reads the PDF itself). `logs/plan-trace-on-fixture.log`: the scanned pages are refused by the plan trace as before.
- `src/studio/persistence/adversarialCancelFiles.test.ts`: the new module is listed as view-only in the cancel register (the source-test gate requires every file that can cancel to be listed).

## Evidence

- Tests first: four new tests in `src/studio/sheetSuggestions.test.ts` (already in the source-test manifest) failed for the missing exports before the code existed. Deliberate breaks: `breaks.py`, `logs/breaks.log`, 6 of 6 caught (unsure text offered, the OCR label lost, OCR run on pages with text, OCR shown as page text, OCR files fetched from a CDN, line heights not measured).
- Fixture `fixtures/synthetic-scanned-3-page.pdf` (`fixtures/make-scanned-fixture.py`): page 1 prints "GROUND FLOOR PLAN" as PDF text; page 2 is one greyscale image (no text layer) lettered "SCANNED SITE PLAN" with a small note; page 3 is an image with linework only.
- Browser `browser/d11-ocr.mjs`, headless, 1280x800 and 834x1112, every capture read. Green `browser/d11-ocr.json` (18 checks, 4 captures in `runs/`, 0 browser errors, clean tree at 4218e687): page 1 is suggested from its page text; page 2 is read by OCR at 95 percent confidence and labelled so; page 3 says OCR found no text on the page image; nothing is renamed until Accept; Accept names page 2 "SCANNED SITE PLAN" and it survives a reload with the suggestions gone; OCR took about 2.5 s; every OCR file came from the app. Red `browser/d11-ocr-red-ocr-off.json` (OCR switched off in `sheetSuggestionsPdf.ts`): 10 checks fail at both sizes, page 2 says "no text found on this page" (`runs-red-ocr-off/`).
- Plan trace unchanged: the matrix's 103 plans read exactly as before (`logs/matrix.log`); the owner's plan, counts only, all 14 sheets identical (`logs/owner-plan-counts.log`).
- Gates (`logs/gates.log`) at adab9888: run-src-tests 4863 tests, 4862 pass, 0 fail, 1 skipped; tsc exit 0; build exit 0; Python 460 OK; planning suites 34 of 34; proof-expiry 15 verified rows current, 0 expired. D-11's own pinned proof (ab137009) is now stale, as expected: its code changed here.

## Limits

- One synthetic scan, clean black lettering at 150 dpi. Real scans (skew, noise, handwriting, low resolution) were not tried; the 60 percent floor keeps doubtful text out, but a confident misreading is possible, which is why the suggestion is labelled, unconfirmed and offered with Edit first.
- English only (the bundled language data). At most 20 scanned pages are read per request; the rest are said not read.
- The suggestion is still the tallest text, not a parsed title block, and sheet number and title are not separated.
- The earlier D-11 browser proof (`proof/growth/2026-10-22-d11-sheet-name-suggestions`) expected a blank page to say "no text found on this page"; a blank page now goes to OCR and says "OCR found no text on the page image", so that old journey would need its expectation updated if re-run.

## Found outside this slice (reported, not fixed)

- At start-up the app loads a script from https://grok.com/grok-app-builder/extensions.js (and fonts from Google Fonts). Seen in the network record of this walk; not investigated.

## Proposed register wording for D-11 (the chief applies it)

Partial, with one named boundary closed: a scanned (image-only) PDF page now gets a suggested name read by the OCR bundled with the app (tesseract.js 7.0.0 and English data under public/ocr, run on the device, nothing fetched from elsewhere), labelled "read by OCR from the page image (not confirmed, OCR confidence N%)"; text below 60 percent confidence is not offered; OCR text is only a suggestion and never joins the page text or the plan trace. Code `d65a25df`, cancel register `adab9888`; proof `proof/growth/2026-10-29-d11-ocr-scanned-sheets/` (synthetic three-page set: page-text, OCR at 95 percent, and nothing found; desktop and tablet; red with OCR off). Remaining: real scans not tested; English only; the suggestion is the tallest text, not a parsed title block; sheet number and title not separated.
