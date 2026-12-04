# D-11 tick-ready (wk-d11, 2026-11-11)

Owner answer this relies on (relayed by the chief on 2026-11-11): "D-11 may tick when its proof passes; still no install." Nothing was
installed: the OCR is the tesseract.js already in package.json and the English data already committed under public/ocr.

The chief does the tick. wk-d11 edited none of the files named below. What follows is the exact text proposed for each.

## 1. rows.mjs: the whole proposed D-11 entry

File: `proof/growth/2026-10-22-az-pricing-rows/rows.mjs`, replacing the current `"D-11": { ... },` block (about lines 1161 to 1184).
The package path is written literally because `PKG()` prefixes "2026-10-22-". H0 is the last commit that changed any of the code paths
(`d65a25df2`, 2026-10-29); nothing in them changed since (git log on the five paths at the merged tip 2b4867d78).

```js
  "D-11": {
    title: "OCR and sheet indexing", state: "verified", date: "2026-11-11", pkg: "proof/growth/2026-11-10-d11-review-and-uncertainty", harness: "d11-review-and-uncertainty",
    acceptance: "Suggested names are reviewable and uncertainty is visible.",
    priorState: "partial",
    reading: "I read it as: the app may offer a name for a sheet taken from the sheet itself, the person looks at it and decides (Accept, Edit first or Ignore), and nothing is renamed until they do; and it is always clear where a suggested name came from and that it is not confirmed. 'Uncertainty is visible' I read as: every suggestion says it came from the page text or was read by OCR from the page image and that it is not confirmed; an OCR suggestion carries OCR's own confidence; text OCR is less than 60 percent sure of is not offered and the page says so; a page with nothing to offer says so. Page text has no confidence number because none is honest for that method. 'Sheet indexing' in the title is not read as a parsed title block or a separate sheet number: the acceptance sentence does not ask for it, and it stays a stated limit.",
    summary: "The sheet register (Drawings > Sheets & files > Sheet register) has 'Suggest names from page text'. It reads the text layer of every page of the open PDF in the browser and offers the largest usable printed text as a suggestion labelled 'Suggested name from the page text (not confirmed)'. A page with no text layer (a scan) is read by the OCR bundled with the app (tesseract.js 7.0.0 and its English data under public/ocr, run on the device): its suggestion is labelled 'Suggested name read by OCR from the page image (not confirmed, OCR confidence N%)', a line OCR is less than 60 percent sure of is never offered ('No suggested name: OCR found no text it is sure of.'), and a page image with nothing readable says 'No suggested name: OCR found no text on the page image.' Each suggestion offers Accept, Edit first and Ignore; asking renames nothing; suggestions are held in memory only. In the browser at desktop 1280x800 and tablet 834x1112 with real clicks and typing, on a synthetic five-page PDF (1 vector title, 2 clean scan, 3 linework only, 4 a scan whose title area is smudged, 5 vector title): before asking the pages are Sheet 1 to Sheet 5 with no suggestion; after asking, the summary reads '3 of 5 pages have a suggested name: 2 from their printed text, 1 read by OCR from a scanned page image. Nothing was renamed.', page 1 and page 5 show page-text suggestions with no confidence, page 2 shows 'A-102 SITE PLAN' read by OCR at 94 percent confidence, page 3 says OCR found no text on the page image, page 4 says OCR found no text it is sure of, and the names are unchanged; every page's line is fully visible in at least one viewport capture; Ignore on page 5 drops its suggestion, keeps 'Sheet 5' and leaves the saved sheet register byte for byte as it was; Edit first on page 2 opens the rename form holding the OCR text and saves the person's own wording 'A-102 SITE PLAN - CHECKED'; Accept on page 1 renames it 'A-101 GROUND FLOOR PLAN' in the saved register; after a reload both names are kept and no suggestion is. Every one of the 8 requests made while the pages were read went to the app itself, including /ocr/worker.min.js and /ocr/eng.traineddata. 16 checks at each size, 0 browser errors, 16 captures.",
    changed: [
      "No source file was changed by this item: the tree under test was clean during every run, and the code below is the earlier D-11 work (page-text suggestions 2026-10-22, OCR of scanned pages d65a25df2 on 2026-10-29).",
      "`src/studio/sheetSuggestions.ts`: the page-text suggestion; `suggestSheetNameFromOcr` with the 60 percent floor (`OCR_MIN_CONFIDENCE`) and the OCR label and confidence; `ocrLines` (unchanged, exercised end to end).",
      "`src/studio/sheetOcr.ts`: renders each page with no text layer and reads it with the bundled tesseract worker on the device, from /ocr only (unchanged, exercised end to end).",
      "`src/studio/sheetSuggestionsPdf.ts`: reads the text layer, then sends only pages with no text at all to OCR, at most 20 per request (unchanged, exercised end to end).",
      "`src/studio/SheetManager.tsx`: the button, the labelled suggestion line with Accept, Edit first and Ignore, the nothing-found wording and the summary (unchanged, exercised end to end); `src/studio/sheetSuggestions.test.ts` the unit suite.",
      "`browser/d11-review-and-uncertainty.mjs` (new in this package): the journey, with `--out` for a re-run into a scratch folder and `--red <break>` for the four route-served breaks.",
    ],
    code: ["src/studio/sheetSuggestions.ts", "src/studio/sheetSuggestionsPdf.ts", "src/studio/sheetOcr.ts", "src/studio/SheetManager.tsx", "src/studio/sheetSuggestions.test.ts"],
    suites: [{ name: "sheet suggestions", log: "tests/sheet-suggestions-suite.log", note: "sheetSuggestions.test.ts and sheetLifecycle.test.ts" }],
    red: [
      "OCR switched off (browser/d11-review-and-uncertainty-red-ocr-off.json; sheetSuggestionsPdf.ts served by a Playwright route with scanned.slice(0, 0), no source file edited, served rewritten at both sizes): pages 2, 3 and 4 read 'No suggested name: no text found on this page.', 12 of 24 checks fail at the two sizes, the OCR check among them, and the journey stops at Edit first on page 2.",
      "The 60 percent floor removed (red-floor-off.json; sheetSuggestions.ts served with the confidence test dropped): page 4 is offered as 'oe oe ee os ae me jie ee Pe oF a oo' at OCR confidence 19%; 6 of 32 checks fail (summary, page 4, the button check).",
      "'not confirmed' removed from both labels (red-unconfirmed-off.json; SheetManager.tsx served rewritten): pages 1, 2 and 5 fail their label checks at both sizes, 6 of 32.",
      "Ignore made a no-op (red-ignore-noop.json; SheetManager.tsx served with Ignore's onClick emptied): only the Ignore check fails, at both sizes, 2 of 32.",
      "Unit breaks (2026-11-11, baseline/breaks-2026-10-29-unchanged.log): the 29 Oct breaks.py run unchanged on the merged tip catches 6 of 6 (unsure OCR text offered, the OCR label lost, OCR run on pages with text, OCR shown as page text, OCR files from a CDN, line heights not measured); each file was restored by git afterwards.",
    ],
    browser: [
      "Headless Chromium at desktop 1280x800 and tablet 834x1112, a fresh browser context for each size, real clicks and key presses. Click path: Open drawing (synthetic-review-5-page.pdf) > Drawings > Sheet register > Suggest names from page text; Ignore on page 5; Edit first on page 2 > select all > type 'A-102 SITE PLAN - CHECKED' > Save name; Accept on page 1; reload > Drawings.",
      "Each page's suggestion line is read from the page (data-suggestion, data-basis, the words, the buttons); captures 01-names-before, 02-suggestions-1 to -3 (scrolled so pages 1 to 5 are each fully visible in at least one, checked with elementFromPoint), 03-after-ignore, 04-edit-first-form, 05-after-review and 06-after-reload at each size were inspected.",
      "Every request made between the Suggest click and the summary is recorded: 8 at each size, all to the app's own origin (pdf.worker.mjs, the tesseract.js bundle, /ocr/worker.min.js, /ocr/tesseract-core-relaxedsimd-lstm.wasm.js, /ocr/eng.traineddata, a blob: worker and two Vite client modules), none to another host.",
      "Unchanged baselines on the same tree: the 29 Oct journey d11-ocr.mjs passes (2 runs, 18 checks, 4 captures, OCR at 95 percent on its fixture; baseline/d11-ocr-2026-10-29-unchanged/); the 22 Oct journey fails only on its stale 'no text found on this page' line, and the derived copy with that one line changed to the app's words ('OCR found no text it is sure of') passes (2 runs, 6 captures, 0 browser errors; browser/DERIVED-2026-11-10.md).",
    ],
    limits: [
      "The suggestion is the largest printed text on the page (the tallest line OCR is sure of, for a scan), not a parsed title block: it can pick a big note, a company name or a sheet number, which is why it is labelled not confirmed and offered with Edit first. Sheet number and title are not separated.",
      "OCR reads English only (the bundled data), at most 20 scanned pages per request (OCR_PAGE_LIMIT); a later scanned page says it was not read and a second press reads the same first 20. A confident misreading is possible; the 60 percent floor keeps out only what OCR itself is unsure of.",
      "After Edit first and Save name the suggestion line stays under the sheet with its Accept button until the list is asked again or the page reloads (seen in 05-after-review at both sizes); pressing that Accept would replace the person's wording with the suggestion. Nothing is renamed without a click.",
      "Only PDFs are read; suggestions are not kept across reloads and are not shown in the Takeoff sheet rail. Rotated text and multi-language text were not tried.",
      "Tested on synthetic fixtures only (vector text, a clean 150 dpi scan, linework, one smudged scan), not on real scanned drawing sets.",
      "Verified in the live development browser at desktop 1280x800 and tablet 834x1112 only: no production-built or native acceptance is claimed, and Jev review is pending.",
    ],
  },
```

Every number in the entry was printed by a run in this package (README.md gives the file for each).

## 2. Register row D-11 (`PROFESSIONAL-A-Z-CHECKLIST.md`, about line 758)

Tick it (`- [x]`), state verified, and add a new dated clause before the earlier ones. Proposed clause:

"State: verified (2026-11-11; Jev review pending). Suggested names are reviewable and uncertainty is visible, proved end to end on the current code with no source change: on a synthetic five-page PDF a page-text suggestion and an OCR suggestion (read by the bundled tesseract.js on the device, 'not confirmed, OCR confidence 94%') are offered, a linework page says OCR found no text, a smudged scan says OCR found no text it is sure of (below the 60 percent floor), Ignore drops a suggestion and saves nothing, Edit first opens the form with the OCR text and saves the person's wording, Accept renames, and after a reload the names are kept and suggestions are not; every request while reading stayed on the app; desktop 1280x800 and tablet 834x1112, 16 checks each, four route-served breaks each red at both sizes. Code commit `d65a25df`. Code: `src/studio/sheetSuggestions.ts`; `src/studio/sheetSuggestionsPdf.ts`; `src/studio/sheetOcr.ts`; `src/studio/SheetManager.tsx`; `src/studio/sheetSuggestions.test.ts`. Proof: `proof/growth/2026-11-10-d11-review-and-uncertainty/steps/D-11.md`."

Proposed "Remaining" sentence (replaces "Partial: no optical character recognition ... Sheet number and title are not separated."):

"Remaining (limits of the verified row): the suggestion is the tallest text, not a parsed title block, and sheet number and title are not separated; OCR is English only and reads at most 20 scanned pages per request; after Edit first the suggestion stays offered under the sheet until the list is asked again; synthetic scans only; development browser only, no production or installed-app claim."

## 3. What the package route still needs (the chief's H1/H2, not done here)

- `tests/typecheck-and-build.log`, `tests/src-tests.log` and `tests/sheet-suggestions-suite.log` in this package: written by
  `node proof/growth/2026-10-22-az-pricing-rows/tools/refresh-proof.mjs --h0 d65a25df2 --rows D-11 --url http://127.0.0.1:<port>/`
  (it re-runs `browser/d11-review-and-uncertainty.mjs`; the harness already writes `browser/d11-review-and-uncertainty.json` with result PASS,
  `source.commit`, empty `source.changes`, two runs and a `screenshots` list of viewport-size PNGs). `baseline/sheet-suggestions-suite.log`
  here is the same suite pair run by hand (23 of 23 pass) for reference.
- `steps/D-11.md` from `tools/gen-steps.mjs`, the walkthrough entry, `verify.mjs` and `verification.log` from `tools/pin-verify.mjs`
  (verify-common checks `steps/D-11.md` quotes the acceptance, names H0 and lists every limit, and that the register line cites the steps path and `d65a25df`).

## 4. Other places that name D-11 as partial or say there is no OCR

- `planning/professional-coverage/audit-crosswalk.test.mjs` lines 327 to 329: `state "partial"`, `checked false`, `assessmentText /assessed 2026-10-22/`.
  Proposed: `state "verified"`, `checked true`, `assessmentText /2026-11-11/`. Line 339 already excludes D-11 from its unticked loop (no change).
- `CLAUDE.md` line 35: "D-11 (no OCR) and D-12 (...) are partial". Proposed: "D-12 ... is partial" with D-11 counted among the verified
  document rows (14 of 15), or drop the D-11 clause. (D-12 is in fact verified since 2026-11-04 per rows.mjs; the chief may want to fix that clause too.)
- `PROFESSIONAL-A-Z-CHECKLIST.md` line 40 (the list of ticked rows) and the reconciliation counts: regenerated by `node planning/professional-coverage/generate.mjs` after the tick, with `public/industry-coverage/` (catalogue.json, index.html, requirements.csv).
- `planning/WHERE-TO-SEE-IT.md` line 116: describes only page-text suggestions and points at the 22 Oct package. Proposed: add "a scanned page is read by OCR on the device and labelled with its confidence" and point at this package. Not a state claim; optional.
- `C:\repos\xray-coordination\CODEX-HANDOVER-2026-11-09.md` about line 332 says "there is no OCR" (census note); outside the repo.
- Historical text that should stay as history: walkthrough.md entries of 2026-10-22, the coordination snapshot of 2026-10-31.
