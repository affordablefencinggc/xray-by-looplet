# D-11 OCR and sheet indexing: review and uncertainty, proof on the current tip (wk-d11, 2026-11-11)

Acceptance sentence (register row D-11): "Suggested names are reviewable and uncertainty is visible."

Proof only. No file under src/, public/, scripts/, planning/ or engine/ was changed, and no existing proof package was edited. Every run
below was made on the merged tree 2b4867d78 (feature/proof-d11-review-1110 with the integration tip bcc4fc12c merged in), with
`git status --porcelain` empty for the D-11 code paths (each result file records `source.changes` as empty). Dev server: this clone's
own Vite on http://127.0.0.1:8133/. Headless Chromium, one browser at a time, real mouse clicks and key presses.

Owner answer this relies on (relayed by the chief on 2026-11-11): "D-11 may tick when its proof passes; still no install." Nothing was
installed. The OCR is the tesseract.js 7.0.0 already in package.json, with its English data and cores already committed under public/ocr.
The chief does the tick (TICK-READY.md). The Jev review is pending; no approval is claimed.

## Result

READY to tick, with one finding recorded below (the suggestion stays offered after Edit first). The main journey passes 16 of 16 checks at
desktop 1280x800 and 16 of 16 at tablet 834x1112, 0 browser errors, 16 captures; each of the four breaks goes red at both sizes on the
check it targets.

## The fixture

`fixtures/synthetic-review-5-page.pdf` (340686 bytes, SHA-256 1013aed744a286c79dd4d58304e9297a2c985a56d1ce6c2f79b4f80418beb83e), written by
`fixtures/make-review-fixture.py` (Python 3.12.10 with Pillow, nothing installed; derived from the 29 Oct make-scanned-fixture.py; two runs
wrote identical bytes). A3 landscape, invented sheet numbers and titles only, no customer plan, name, address or imagery.

| Page | What it is | Expected | What the app showed (both sizes) |
|---|---|---|---|
| 1 | vector text "A-101 GROUND FLOOR PLAN" and a small note | page-text suggestion, no confidence | "Suggested name from the page text (not confirmed): A-101 GROUND FLOOR PLAN" |
| 2 | clean 150 dpi scan, one image, no text layer, "A-102 SITE PLAN" | OCR suggestion with confidence | "Suggested name read by OCR from the page image (not confirmed, OCR confidence 94%): A-102 SITE PLAN" |
| 3 | vector linework only, no text, no image | OCR asked, nothing found | "No suggested name: OCR found no text on the page image." |
| 4 | scan of "A-104 ROOF PLAN" with the title area faded, blurred and grained (a person can still read it) | OCR unsure, nothing offered | "No suggested name: OCR found no text it is sure of." |
| 5 | vector text "A-105 SECTIONS" and a small note | page-text suggestion | "Suggested name from the page text (not confirmed): A-105 SECTIONS" |

Page 4 was tuned with tesseract.js in Node on an image of the size the app renders (scratch work, not kept); what the app does is what the
journey reads. With the 60 percent floor removed (red run floor-off below) the app offers page 4 as "oe oe ee os ae me jie ee Pe oF a oo"
at OCR confidence 19%, which shows the page really is read and really is below the floor.

## Claims, checks and results

Journey: `browser/d11-review-and-uncertainty.mjs` (result `browser/d11-review-and-uncertainty.json`, output `browser/d11-review-and-uncertainty.out.txt`).
Click path: Open drawing (the fixture) > Drawings > Sheet register > Suggest names from page text; Ignore on page 5; Edit first on page 2 >
Ctrl+A > type "A-102 SITE PLAN - CHECKED" > Save name; Accept on page 1; reload > Drawings. Every assertion reads the page (text,
`data-suggestion`, `data-basis`, buttons, input value, the saved sheet register in localStorage, the request log).

| Claim | Check (same id at both sizes) | Desktop 1280x800 | Tablet 834x1112 | Capture(s) at each size |
|---|---|---|---|---|
| Nothing is suggested until asked | five-generic-names-and-no-suggestion-before | pass | pass | 01-names-before |
| Asking renames nothing; the summary counts each kind | the-summary-counts-each-kind-and-renames-nothing ("3 of 5 pages have a suggested name: 2 from their printed text, 1 read by OCR from a scanned page image. Nothing was renamed.", 3.5 s / 3.4 s) | pass | pass | 02-suggestions-1 (tablet shows the summary) |
| | names-are-unchanged-after-suggesting | pass | pass | 02-suggestions-1 |
| Uncertainty visible: where it came from, not confirmed, no invented score for page text | page-1-page-text-suggestion-labelled-not-confirmed-without-a-confidence | pass | pass | 02-suggestions-1 |
| Uncertainty visible: OCR suggestion labelled OCR, not confirmed, with OCR's confidence | page-2-scan-read-by-ocr-labelled-not-confirmed-with-its-confidence (94% at both sizes) | pass | pass | 02-suggestions-1 |
| Uncertainty visible: a page with nothing to read says so | page-3-linework-only-says-ocr-found-no-text | pass | pass | 02-suggestions-2 |
| Uncertainty visible: text OCR is unsure of is not offered and the page says so | page-4-degraded-scan-unsure-text-is-not-offered-and-the-page-says-so | pass | pass | 02-suggestions-2, 02-suggestions-3 |
| | page-5-page-text-suggestion-labelled-not-confirmed | pass | pass | 02-suggestions-3 |
| Reviewable: every suggestion offers Accept, Edit first and Ignore; a page without one offers nothing | each-suggestion-offers-accept-edit-first-ignore-and-a-page-without-one-offers-nothing | pass | pass | 02-suggestions-1 to -3 |
| Every page's line is seen | every-page-line-is-fully-visible-in-a-viewport-capture (pages 1 to 5 across 3 captures, each line fully inside the viewport and hit by elementFromPoint at three points) | pass | pass | 02-suggestions-1 (pages 1,2), -2 (3,4), -3 (4,5) |
| Reviewable: Ignore | ignore-drops-the-page-5-suggestion-renames-nothing-and-saves-nothing (line gone, name "Sheet 5", saved sheet register byte for byte as before: it had not been written yet, 0 chars before and after; no "saved" status) | pass | pass | 03-after-ignore |
| Reviewable: Edit first on the OCR suggestion | edit-first-opens-the-rename-form-holding-the-ocr-text (the input holds "A-102 SITE PLAN", the name is still "Sheet 2") | pass | pass | 04-edit-first-form |
| | edit-first-saves-the-persons-own-wording ("A-102 SITE PLAN - CHECKED") | pass | pass | 05-after-review |
| Reviewable: Accept | accept-renames-page-1-to-its-suggestion (name "A-101 GROUND FLOOR PLAN", its line gone; the saved sheet register is now 811 chars and holds both names) | pass | pass | 05-after-review |
| Names kept, suggestions not kept | names-survive-a-reload-and-suggestions-are-not-kept | pass | pass | 06-after-reload |
| Reading stays on the device | every-request-while-reading-stays-on-this-app-and-the-ocr-data-is-the-apps-own (8 requests between the Suggest click and the summary, all to http://127.0.0.1:8133: pdf.worker.mjs, @vite/client, vite env.mjs, the tesseract.js bundle, a blob: worker, /ocr/worker.min.js, /ocr/tesseract-core-relaxedsimd-lstm.wasm.js, /ocr/eng.traineddata; 0 to other hosts) | pass | pass | (request log in the JSON) |

16 checks at each size, 32 in all, 0 failed; 0 browser errors; 16 captures in `runs/desktop-1280x800/` and `runs/tablet-834x1112/`
(01-names-before, 02-suggestions-1 to -3, 03-after-ignore, 04-edit-first-form, 05-after-review, 06-after-reload). I opened the captures
02-suggestions-2, 02-suggestions-3, 03-after-ignore, 04-edit-first-form and 06-after-reload at desktop and 02-suggestions-1 at tablet, and a
trial run's 02-suggestions-1 and 05-after-review at desktop (same screens): each shows what its check says.

### Finding: the suggestion stays offered after Edit first

After Edit first and Save name, page 2 still shows "Suggested name read by OCR from the page image (not confirmed, OCR confidence 94%):
A-102 SITE PLAN" with Accept, Edit first and Ignore under the saved name "A-102 SITE PLAN - CHECKED" (recorded at both sizes as the
observation `suggestion-line-after-edit-first-save`, lingering 1; visible in 05-after-review). From the code (SheetManager.tsx: Edit first
sets the form but does not remove the suggestion; Accept renames to the suggestion text), pressing that Accept would replace the person's
wording. Nothing is renamed without a click, so the acceptance sentence still holds; I have recorded it as a stated limit in TICK-READY.md
and did not fix it (proof only; SheetManager.tsx is listed by ticked rows D-02, D-04, D-05 and D-06). Whether it must be fixed before the
tick is a question for the chief or the owner.

### Observation: the blank page wording

On the 22 Oct fixture's completely blank page the app says "No suggested name: OCR found no text it is sure of." (not "OCR found no text on
the page image" as the census and the 29 Oct README predicted); on this package's linework page it says "OCR found no text on the page
image." Both offer no name. See browser/DERIVED-2026-11-10.md.

## Red runs

Each break is served by a Playwright route that rewrites ONE module as the dev server sends it (the transformed text was checked with curl
first); no source file was edited. Command: `node browser/d11-review-and-uncertainty.mjs http://127.0.0.1:8133/ --red <name>`. A red is
valid only if the rewritten module was served at both sizes and the named check failed at both. Result files
`browser/d11-review-and-uncertainty-red-<name>.json` and `.out.txt`; one capture per size kept in `runs-red/<name>/<size>/` (the JSON
lists every capture taken, with its SHA-256; the others were deleted).

| Break | Module and rewrite | Served rewritten (desktop, tablet) | Expected check red at both sizes | All failed checks | Kept capture (opened) |
|---|---|---|---|---|---|
| ocr-off | sheetSuggestionsPdf.ts: `scanned.slice(0, OCR_PAGE_LIMIT)` to `scanned.slice(0, 0)` | 1, 1 | page-2-scan-read-by-ocr-labelled-not-confirmed-with-its-confidence | 12 of 24: summary, pages 2, 3 and 4 ("No suggested name: no text found on this page."), the button check, and the journey stopped at Edit first on page 2 (no suggestion to edit) | 02-suggestions-2: pages 2 to 4 read "no text found on this page" |
| floor-off | sheetSuggestions.ts: `line.confidence >= OCR_MIN_CONFIDENCE && usable(line.text)` to `usable(line.text)` | 2, 2 | page-4-degraded-scan-unsure-text-is-not-offered-and-the-page-says-so | 6 of 32: summary ("4 of 5 ... 2 read by OCR"), page 4 offered at "OCR confidence 19%", the button check | 02-suggestions-2: page 4's 19% garbage suggestion |
| unconfirmed-off | SheetManager.tsx: "(not confirmed, OCR confidence " to "(OCR confidence " and "Suggested name from the page text (not confirmed): " to "Suggested name from the page text: " | 2, 2 | page-1-page-text-suggestion-labelled-not-confirmed-without-a-confidence | 6 of 32: pages 1, 2 and 5 | 02-suggestions-1: pages 1 and 2 without "not confirmed" |
| ignore-noop | SheetManager.tsx: Ignore's `onClick: () => setSuggestions(...)` to `onClick: () => {}` | 2, 2 | ignore-drops-the-page-5-suggestion-renames-nothing-and-saves-nothing | 2 of 32: the Ignore check only | 03-after-ignore: page 5's suggestion still shown |

(Served counts of 2 are the first load and the reload.) 0 browser errors in every red run.

Unit breaks: the 29 Oct `breaks.py`, unchanged (git blob d98519469ed0), run on the merged tree: 6 of 6 RED (unsure OCR text offered, the OCR
label lost, OCR run on pages with text, OCR shown as page text, OCR files from a CDN, line heights not measured); afterwards
`git status --porcelain -- src` printed 0 lines (`baseline/breaks-2026-10-29-unchanged.log`). No browser was open while it ran.

## Baselines, unchanged, on the same tree (`baseline/`)

- Unit suite `src/studio/sheetSuggestions.test.ts` as run-src-tests runs one suite: 8 of 8 pass (`baseline/unit-suite-sheetSuggestions.log`).
  The pair rows.mjs names for D-11 (sheetSuggestions.test.ts and sheetLifecycle.test.ts): 23 of 23 pass (`baseline/sheet-suggestions-suite.log`).
- The 29 Oct journey `d11-ocr.mjs`, byte-identical copy (SHA-256 f8e283d18000591f... same as the original), run from this package's browser/
  folder so its relative imports resolve, then moved with its outputs to `baseline/d11-ocr-2026-10-29-unchanged/` (the screenshot paths in its
  JSON are relative to that folder): PASS, 2 runs, 18 checks, 4 captures, 0 browser errors, source.commit 2b4867d78, changes empty. Page 2
  read by OCR at 95% confidence, page 3 "OCR found no text on the page image", OCR requests to the app only.
- The 22 Oct journey, unchanged: red on its stale line 90 only; the derived copy with that one line changed passes (2 runs, 6 captures,
  0 browser errors). Details and the diff: `browser/DERIVED-2026-11-10.md`.

## Look only, not evidence (global multi-view rule)

The shared multi-view-audit device frame cannot host this app headless (it throws "$_TSR is not defined"), so the same screen was opened as
plain headless viewports at 390x844 (phone) and 820x1180 (tablet) by `browser/phone-look.mjs`: open the fixture, Suggest names (renames
nothing), scroll to page 2's line, one capture each, nothing else pressed. `runs-look/phone-390x844/look-suggestions.png`: the OCR line
wraps and is readable with its 94% and its three buttons; the sheet list's inner scroller shows about one row at a time and the top tabs
are cut at "De..." (scroll sideways). `runs-look/tablet-820x1180/look-suggestions.png`: the summary and page 2's line read in full. Both:
document scrollWidth equals innerWidth (390, 820), 5 suggestion lines, 0 page errors (`runs-look/phone-look.json`). A look, not evidence.

## What is NOT proved (limits)

- The suggestion is the tallest text on the page, not a parsed title block; sheet number and title are not separated.
- OCR is English only (the bundled data) and reads at most 20 scanned pages per request (OCR_PAGE_LIMIT); no journey had more than 3
  scanned or blank pages, so the "not read by OCR" summary and the second-press behaviour were not exercised.
- Synthetic scans only (one clean 150 dpi scan, one locally smudged scan, linework); no real scanned drawing set; rotated or multi-language
  text not tried. A confident misreading is possible; the floor keeps out only what OCR itself is unsure of.
- The suggestion stays offered after Edit first (finding above).
- Development browser only (Vite dev server); no production build or installed app; no hardware claim.
- The Jev review is pending; no approval is claimed.

## Files

- `fixtures/make-review-fixture.py`, `fixtures/synthetic-review-5-page.pdf`
- `browser/d11-review-and-uncertainty.mjs` (+ `.json`, `.out.txt`, four `-red-<name>.json/.out.txt`), `browser/phone-look.mjs` (+ `.out.txt`)
- `browser/d11-sheet-name-suggestions-derived.mjs`, `browser/d11-sheet-name-suggestions.json` (its result), `browser/d11-sheet-name-suggestions-derived.out.txt`, `.attempt-1.out.txt`, `browser/DERIVED-2026-11-10.md`
- `runs/<size>/` (main journey and the derived journey's 01-generic-names-before, 02-suggestions-shown, 03-names-after-reload), `runs-red/`, `runs-look/`
- `baseline/` (unit logs, breaks log, the two unchanged older journeys with their outputs)
- `chains/chain-rest.sh` and `chain-rest.log` (the order the browser runs were made in)
- `TICK-READY.md`

## Expiry checks on the committed tree

Run on the committed package commit 31823c92a (the tree differs from the integration tip bcc4fc12c only by this package's 71 files):

- `node scripts/proof-expiry.mjs`: "25 verified rows: 25 current, 0 expired, 0 unpinned. 33 partial rows with a pinned proof: 2 fresh, 31 stale."
- `node scripts/proof-expiry.mjs --register`: "75 ticked rows outside the pricing-rows package: 75 current, 0 expired".

Not run here, by the brief (the chief runs them on the merge): the full source test run, `npx tsc --noEmit`, `npm run build`.
Dev server: started by this worker on 8133 (vite node pid 83164, created 2026-11-11 00:21:54 local), stopped after an identity check
(name, command line, parent chain in the clone, creation second); port 8133 then answered nothing.
