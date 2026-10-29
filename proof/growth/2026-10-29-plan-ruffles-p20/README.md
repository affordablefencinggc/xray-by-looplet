# Ruffles page 20: the direct 3D route, the tags against their openings, and the T-09 blob error (2026-10-29, w-plan)

The chief's order after wave 11: chrome-qa's FAIL on Ruffles page 20 (`C:\repos\xray-coordination\chrome-findings.md` line 103: "the direct page-20 3D route remained at Tracing your drawing" and "no text layer or tag readout"), then the T-09 `net::ERR_FILE_NOT_FOUND` seen twice in re-runs.

No register row is ticked or moved by this work. The ticked rows whose files changed are **T-01** and **D-01** (both list `src/studio/DocumentPreview.tsx`); each is re-run in its own package: `proof/growth/2026-10-29-ruffles-p20-reprove-T-01/` and `proof/growth/2026-10-29-ruffles-p20-reprove-D-01/`.

Ruffles is a real plan: it was run locally and only its numbers are kept (`logs/ruffles-local-numbers.log`). The public captures and tests use a synthetic sheet in the same tag forms (`fixture/Synthetic-Tagged-Shed.pdf`).

- Code commit `87ddeac0` on `feature/plan-ruffles-p20`, branched from integration `bdf0a98c`. Clone `C:\repos\xray-engine-w-plan`. Nothing installed.
- Development server on 127.0.0.1:8139, started through `scripts/with-app-env.mjs`; installed Chrome, headless; real pointer and keyboard input; desktop 1280x800 and tablet 834x1112.

## 1. Why the page-20 trace "never finished"

It did finish, on another page. The first automatic trace of a drawing always checked every calibrated sheet and moved the view to the sheet with the most walls, whatever page was open (`LiveWireframeViewer.tsx`: `discover || floors ? null : page`, with `discover` true until the first answer). On Ruffles, with page 20 open and its 1:100 scale locked, See it in 3D asked the engine to check 20 sheets (18 to 24 s here) while the view said "Sheet 20 of 24", Source page 20 and "Tracing your drawing", and then moved to page 9 (54 wall runs). Choosing 20 in Source page during that wait did nothing, because it already said 20; chrome-qa's harness did exactly that and timed out after 30 s waiting for "Plan sheet 20 of 24". Choosing 20 after the move traced page 20 alone in 4.4 s. Numbers: `logs/ruffles-local-numbers.log`. Chrome-qa's tested commit 872270a9 has the same rule.

The fix (`src/studio/planTraceDiscovery.ts`, used by `LiveWireframeViewer.tsx`): the plan is looked for only on the first sheet of a drawing this view has not traced yet, which is where a newly opened PDF lands. A sheet the person went to is traced as it is and the view stays on it; any answered trace counts, so a later choice of page 1 is traced as page 1 too. While it works the view says which it is doing ("Tracing sheet 20 with the local Python engine..." or the old "Checking drawing scales..."). On Ruffles after the fix: one request for page 20 with its locked scale, answered in 4.9 s (desktop) and 4.7 s (tablet), "Plan sheet 20 of 24", Openings: 4 (3 doors, 1 window, 0 not classified).

Kept as it was: a drawing opened on its first sheet still has its plan found (`regression/discovery/`, the 2026-10-25 discovery harness and fixture copied unchanged: a cover sheet then a plan; PASS at both sizes, the first request checks every sheet, the plan on sheet 2 is built, 0 console errors).

What this changes for floors: the offer to stack another sheet as a floor lists the sheets the check of every sheet found, so it follows that check only (a drawing opened on its first sheet), as it already did after any page change.

## 2. The tags against their openings

The engine already read "12-30asw" and "30-30roller door" (the shorthand reader, 55e242f7 and its fixes 4a4e1fc1, is in chrome-qa's 872270a9 too; their page-20 run never got a page-20 model, and the view had no tag text to show anyway): on Ruffles page 20 it gives a window 3000 wide and 1200 high to the 2997 mm gap and roller doors 3000 x 3000 to the 2999 and 2997 mm gaps (3 tags found, 3 matched). The view only counted them ("3 of the 3 window and door tags ... sit at an opening") and showed no tag.

Changed:
- The opening record carries how the sheet tagged it (`tagForm`: printed, schedule or shorthand), the code and the type it usually means (`tagCode`, `tagType`) (`engine/python/xray/plan_trace.py`, schema in `src/studio/sourceBuilding.ts`).
- Under the openings line, "Tags on this sheet and their openings" lists each tag as the sheet prints it with what it states, how its code was read, the gap the trace measured and how the opening is drawn, and a Show on plan button that marks the opening on the 2D outline (`src/studio/OpeningTagReadout.tsx`, `src/studio/openingTagReadoutModel.ts`, `src/studio/openingTagReadout.css`).
- The 2D outline, which draws no text of its own, writes each tag on the side of its opening where the sheet prints it, clear of the opening, with a line to it.
- A door taller than the walls the model assumes (2.7 m) is drawn with its head 100 mm under their top. Its note called that "the stated door height"; it now says the stated 3000 mm is taller than the walls and why the head is lower, and so does the readout.

Ruffles page 20 after the fix (local, numbers only): 3 rows, "12-30asw" (window, 3000 x 1200 stated, gap 2997 mm, head 2100, sill 900) and twice "30-30rollerdoor" (roller door, 3000 x 3000 stated, gaps 2999 and 2997 mm, drawn 2600 mm high under the 2.7 m walls); the outline writes the three tags. The turned text of "30-30roller door" is read back without its space; the readout shows it as read.

## 3. The T-09 blob: error

Yes: DocumentPreview's clean-up revoked a blob: URL that an image was still loading. React removes the `<img>` and then runs the effect clean-up in the same commit, and a removed image keeps loading; when it had not finished, the revoked URL failed under it. `diagnostics/t09-blob/` is T-09's harness with instrumentation added (its steps and assertions unchanged): before the fix, 2 of 5 runs at 834x1112 failed T-09's "No browser console errors", and both failed URLs have the same timeline (milliseconds after the URL was made): the image takes it in the page (36, 33), the clean-up revokes it (149, 156; no image in the page shows it by then), the image is reported removed not finished (172, 184; the observer reports after the fact) and the detached image fails (231, 242). Earlier the same session saw 1 failure in 12 tablet runs and 0 in 6 desktop runs; the wave 9 and wave 11 T-09 tablet attempts 1 failed with the same message (not instrumented then).

The fix (`src/studio/blobUrlRelease.ts`, used by `DocumentPreview.tsx`): a page's URL is revoked at once only when no image is loading it, and otherwise as soon as each image loading it has loaded or failed (listeners on the image itself, so a removed image still reports; an image given another URL stops holding the old one). After the fix: 30 of 30 runs at 834x1112 on 87ddeac0 pass, 0 failed blob requests, while 19 of them had an image removed still loading, the exact case that failed before. Every run before and after makes 7 page URLs and revokes 6 (the last page is still on screen), so nothing is kept longer than its image needs.

## What was run

- `browser/p20-route-and-tags.mjs` (this package, synthetic fixture), `node proof/growth/2026-10-29-plan-ruffles-p20/browser/p20-route-and-tags.mjs http://127.0.0.1:8139/`: exit 0 on 87ddeac0 with a clean tree (`srcChanges` empty); log `browser/p20-route-and-tags.log`, evidence `browser/p20-route-and-tags.json`.
  - A, both sizes: page 2 chosen in Drawings, See it in 3D: the only request is for page 2 (selected), the view said "Tracing sheet 2 with the local Python engine..." while it worked, then "Plan sheet 2 of 2", Source page 2, "Plan sheet 2 - 4 wall runs - 0 openings", and no other request in the 2.5 s after.
  - B, both sizes: page 1 chosen in Source page: one request for page 1 (selected, not the check of every sheet); "Plan sheet 1 - 8 wall runs - 3 openings (2 doors, 1 window, 0 not classified)"; 3 readout rows in order "12-30asw" (window: 3000 x 1200 stated, the opening measures 2822 mm, head 2100, sill 900), "30-30roller door" twice (door: 3000 x 3000 stated, openings 2822 and 3316 mm, drawn 2600 mm high under the 2700 mm walls); Show on plan says "Showing the opening tagged "12-30asw" on the plan (sheet 1)."; the outline writes 3 tags, each with 0 px overlap with its opening's box on screen; 0 console errors.
- The same harness with `--expect-red` against a tree with the old rule put back on purpose (`planTraceDiscovery.ts` returning null on any first trace; recorded as `srcChanges` in its evidence; restored afterwards, `git diff` empty): `browser/p20-route-and-tags-red.json` and `.log`. Both sizes: page 2 chosen, the only request checks every sheet (automatic, page 1), and the view moves to "Plan sheet 1 of 2", Source page 1.
- `regression/discovery/browser/discovery.mjs` (copied unchanged from `proof/growth/2026-10-25-plan-trace-discovery`, with its fixture): exit 0, evidence `regression/discovery/browser/discovery.json`, log `discovery.log`. The copy sits two folders deeper than the original, so its own `srcChanges` field looked at a wrong path (git printed a warning); the tree was clean (`git diff` empty before and after).
- `diagnostics/t09-blob/browser/blob-diagnostic.mjs`, once per run folder (`OUT=<folder> VW=834 VH=1112 BASE=http://127.0.0.1:8139/`), summarised by `diagnostics/t09-blob/summarise.mjs` into `before/summary.json` (5 runs, with the instrumented copy on this branch before the DocumentPreview change) and `after/summary.json` (30 runs on 87ddeac0). Only each run's `browser-results.json` is kept, not its captures.
- `logs/ruffles-local-numbers.log`: the Ruffles numbers before and after.

## Tests, red and green

All in suites the manifest already registers (no change to `scripts/src-test-files.json`, which E-03 lists):
- `src/studio/planTrace.test.ts`: the request rule, the progress text, the viewer's use of both. Red with the old rule: `logs/h0-p20-red-rule-broken.log` (1 of 18 fails); green `logs/h0-p20-green.log`.
- `src/studio/planTraceNotes.test.ts`: the readout rows and their wording for shorthand, printed and schedule tags, Show on plan's highlight, where the outline writes each tag, the viewer's use. Red with no rows: `logs/h0-tags-red-no-rows.log` (3 of 25 fail); green `logs/h0-tags-green.log`.
- `src/studio/documentPreview.test.ts`: a released URL waits for the image loading it (load or failure), an image given another URL, two images on one URL, the preview's use. Red with release revoking at once: `logs/h0-blob-red-revoke-at-once.log` (3 fail); green `logs/h0-blob-green.log`.
- `engine/python/xray/test_plan_trace.py`: the tag form, code and type on the opening, and the capped-head note. Red against plan_trace.py as at bdf0a98c: `logs/h0-engine-red-before.log` (2 fail); red with only the capped-head wording off: `logs/h0-engine-red-capped-note.log`; green with the four plan-trace suites (327 pass): `logs/h0-engine-green.log`.
- Gates on the tree committed as 87ddeac0 (`logs/gates-src.log`): `node scripts/run-src-tests.mjs` 14 batches, 5377 tests, 0 failures; `npx tsc --noEmit` exit 0; planning suites 34 of 34; `npm run build` exit 0.

## Captures

All opened:
- `runs/desktop-1280x800/01-direct-page-2.png`, `runs/tablet-834x1112/01-direct-page-2.png`: "Synthetic-Tagged-Shed.pdf - Plan sheet 2 of 2", Source page 2, the four-wall model.
- `runs/*/02-tag-readout.png`: "Tags on this sheet and their openings (3)" with the three rows and their Show on plan buttons, under "Plan sheet 1 - 8 wall runs - 3 openings".
- `runs/*/03-tags-on-plan.png`, `runs/*/04-tags-on-plan-lower.png` (outline zoomed three steps with Zoom +): the 12-30asw opening marked, "12-30asw" written below it with a line to it, "30-30roller door" to the right of the inner wall's opening and above the bottom wall's, each clear of its opening.
- `runs-red/*/01-direct-page-2.png`: page 2 had been chosen; the view shows "Plan sheet 1 of 2", Source page 1.
- `regression/discovery/runs/*/01-cover-then-plan-builds.png`: "Synthetic-Cover-Then-Plan.pdf - Plan sheet 2 of 2", the plan built.

## Not changed here, for the chief

- On Ruffles page 20 optional wall framing is refused for the walls of the two roller doors: 3 x HTTP 422 from `/api/wall-framing` ("its head (2.565 m) plus a 290 mm lintel is taller than the 2.565 m wall"), each a "Failed to load resource" console error, before and after this work. The doors are tagged 3000 mm high and the model's walls are an assumed 2.7 m; whether a sheet whose doors are taller than that should raise its walls is a modelling decision.
- The outline's labels are page-sized text: at the whole-sheet fit they are small, and readable once zoomed (the captures use Zoom +).

## Limits

Development server and headless Chrome. One synthetic sheet in the Ruffles forms and Ruffles itself locally (numbers only). No production, native, hardware or customer-data claim. Jev review pending; not an approval.
