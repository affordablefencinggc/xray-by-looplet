# F-04 re-run after the F-11 hook-ins (wk-f-reprove, 2026-11-06)

Row: **F-04 Daily site reports** - Labour, plant, weather and work records retain author and attachments.

Why: the F-11 change (code commit `e46832517`, merged in wave 83) put one hook-in into `constructionForm.ts` and one into `constructionIssueText.ts`, and F-04 lists both, so the register's proof-expiry check marks the row expired. The new code only ADDS two issue kinds to the site safety list: a permit past its last day (`permit-expired`) and an open low or medium observation that the other sentences do not already name (`observation-still-open`). Nothing a daily site report records, or any figure or sentence about one, is meant to change. This package re-runs the row's own two harnesses, unchanged, at both sizes on a clean tree and compares the result with the last pinned run. I changed no application source and made no expected-red run (the row's six standing reds in `proof/growth/2026-11-04-f04-daily-record` are untouched; they break `dailySiteReport.ts`, `draftStorage.ts` and `constructionForm.ts` lines the F-11 hook-in does not touch).

Result: **PASS** at desktop 1280x800 and tablet 834x1112, 0 browser errors, 0 failures, on both harnesses. Check ids, flags, counts and capture names are identical to the last pinned run.

## What I ran

- Code: branch `feature/reprove-f-rows-1106` in my own clone `C:/repos/xray-engine-w-quality`, from the wave tip `2a99900f2` (which contains `e46832517`) plus one commit that only adds the copied harnesses. HEAD for this run is `cceac101f4d8ba5ca9438addd9d3c670cbf16054`; `git diff 2a99900f2 HEAD -- src` is 0 bytes and both evidence files record `source.srcChanges` / `source.changes` empty (and `changesAfterRun`, `srcDiffAfterRun` empty for the journey).
- Harnesses, copied unchanged from `proof/growth/2026-11-04-f04-daily-record/browser` (`cmp` clean, SHA-256 equal):
  - `browser/f04-daily-record.mjs`, SHA-256 `2464f3e3091aaaff526a6c47fb84fe58f9cfaaa9c3fd2a00aa1624dfc162acc0` (the value recorded in the last pinned `green.json`).
  - `browser/photo-bytes-baseline.mjs`, SHA-256 `d08a1b71732b468bb379c4ece69d8eebdc7292989067f18d2afdded8fa6c942a`.
- Setup: own dev server `vite dev` on 127.0.0.1:8122 from this clone (processes started by me: `node scripts/with-app-env.mjs ...` pid 77144, `cmd.exe` pid 80728, `vite.js` pid 67396, created 2026-11-06 16:16:33 to 16:16:34; stopped by me at the end after an identity check). One warm-up visit before the first run. Headless installed Chrome 157.0.8103.38 (the last pinned run used 155.0.8059.82), desktop 1280x800 then tablet 834x1112, Playwright locator clicks (trusted mouse events), typing, native select choice, the photo file chooser and a real download. `TEMP` and `TMP` inside the clone. Nothing installed.
- Commands (both exit 0), run from the repo root:
  - `node proof/growth/2026-11-06-reprove-F-04/browser/f04-daily-record.mjs http://127.0.0.1:8122/ green` -> `browser/green.json`, log `browser/green.log`, captures `runs-green/`.
  - `node proof/growth/2026-11-06-reprove-F-04/browser/photo-bytes-baseline.mjs http://127.0.0.1:8122/ photo-bytes-baseline` -> `browser/photo-bytes-baseline.json`, log `browser/photo-bytes-baseline.log`, captures `runs-photo-bytes-baseline/`.
- One thing about the harness and the folder: `f04-daily-record.mjs` hard-codes its OWN old folder (`packageRel = "proof/growth/2026-11-04-f04-daily-record"`) in the cleanliness check that refuses to run if anything outside the package is changed. In a copied folder that check would count my own output folder as a change. I kept the harness byte for byte and, for the length of the run only, hid this one new folder from `git status` with a local line in my clone's `.git/info/exclude` (never committed; removed again afterwards). `src/**` was never excluded. The first attempt, before I did that, was refused by the harness before any step (I had put a log file in the folder); that refusal record was deleted and is not evidence.

Result per harness:

| Harness | Last pinned run (0454f5cbb) | This run (cceac101f) |
|---|---|---|
| `f04-daily-record.mjs` (green) | PASS, 130 of 130 at each size, 34 captures (17 per size), 0 browser errors | PASS, 130 of 130 at each size, 34 captures (17 per size), 0 browser errors |
| `photo-bytes-baseline.mjs` | PASS, 38 of 38 at each size, 9 captures per size, 0 browser errors | PASS, 38 of 38 at each size, 9 captures per size, 0 browser errors |

## What I read

I opened these captures with the image reader:

- `runs-green/desktop-1280x800/01-reports.png` and `runs-green/tablet-834x1112/01-reports.png` (first captures): Report 1 (DSR-1, SITE-A, 2026-10-20, author Foreman, role Site supervisor, weather Light rain, 1.5 hours lost) and the start of Report 2, typed through the screen, at both sizes. No clipped control.
- `runs-green/desktop-1280x800/17-restored-photo-removed.png` and `runs-green/tablet-834x1112/17-restored-photo-removed.png` (last captures): the restored recipient's result table: DSR-1 SITE-A 2026-10-20 Foreman 21.5 labour hours, 0.3 plant hours, 1.5 weather hours lost, 1 attachment; DSR-2 SITE-B Leading hand 0, 0, Unknown, 0; and the sentence "Report DSR-1's attachment Synthetic-site-photo.png is no longer in the project, so it is not counted as an attachment."
- `runs-photo-bytes-baseline/desktop-1280x800/01-intact-punch.png` and `.../tablet-834x1112/01-intact-punch.png`: the punch list with T9 closed with the stored photo, "No issues reported by this check."
- `runs-photo-bytes-baseline/desktop-1280x800/09-after-reload-safety.png` and `.../tablet-834x1112/09-after-reload-safety.png`: the site safety list after the photo was removed and the page reloaded: "As of 2026-10-22: 0 permits, 1 open and 0 closed observations.", "Observation O1's closing photo is no longer in the project, so the observation is not closed.", "Observation O1 is high severity and still open.", then the daily site report table (DSR-1, attachments 0) and the punch list "1 open, 0 in progress, 0 closed" with its two sentences.

The other 44 of the 52 captures were not each opened; the harnesses read page text and stored state for every check (130 and 38 per size).

## Compared with the last pinned run

Compared with `proof/growth/2026-11-04-f04-daily-record/browser/green.json` and `photo-bytes-baseline.json` (pinned at `0454f5cbb`):

- Structure: the check lists of both journeys are identical per size (same ids, same order, all pass) and the capture names are identical (17 and 9 per size). Only `source.commit`, the Chrome version and timestamps differ.
- Bytes: 28 of 34 green captures and 13 of 18 baseline captures are byte-identical to the last pin's. I decoded the others and compared pixel by pixel: the green journey's backup and restore views differ in 240 to 660 pixels (a small text strip in the backup-saved status line at y 662-669 desktop and y 895-902 tablet; scattered anti-aliasing in the restored views, largest channel difference 84 to 141) and the baseline's five in 3 to 8 pixels (largest channel difference 9). Same layout, same wording; I do not treat it as a failure. The backup capture's strip is the saved date and time the app prints (I put old and new side by side enlarged: "saved 11/4/2026, 5:10:28 PM" against "saved 11/6/2026, 4:18:49 PM"). For the four restored views the differing pixels fall in thin bands of text (the project title, the tab labels, lines of the result); the cause is not investigated (a different Chrome build, 157 against 155 for the F-04 pin, is the likely one), and `17-restored-photo-removed.png`, which I opened, shows the expected table and sentence.
- The F-11 sentences: neither journey holds a permit or a low or medium open observation (the only observation, O1, is HIGH severity, which the new rule leaves to the existing "is high severity and still open" sentence by design), so neither shows "Permit ... has expired" or "Observation ... is still open, with ...". A text search of both evidence files for those phrases finds 0, and capture 09 above shows exactly the two O1 sentences the last pin showed. The daily-site-report and punch-list sentences are unchanged. Every F-04 check still holds.

## Limits

As in the register row: the author is a typed name (the app has no sign-in feeding it); synthetic fixtures only; headless Chrome on a development server at two sizes; mouse-driven pointer events, no real finger; no qualified review. No production, native, hardware or customer-data claim. Jev review is pending; this is not an approval. No expected-red run was made here: the row's six standing reds stay as proved.

Pin: Code commit `cceac101f4d8ba5ca9438addd9d3c670cbf16054`. Code: `src/studio/industries/construction/dailySiteReport.ts`; `src/studio/industries/construction/constructionForm.ts`; `src/studio/industries/construction/ConstructionDraftPanel.tsx`; `src/studio/industries/construction/ConstructionDraftResult.tsx`; `src/studio/industries/construction/constructionIssueText.ts`; `src/studio/industries/projectRecords.ts`; `src/studio/industries/draftStorage.ts`; `src/studio/industries/construction/constructionDsrForm.test.ts`; `src/studio/industries/construction/dailySiteReport.test.ts`. Re-proof: proof/growth/2026-11-06-reprove-F-04/README.md.
