# F-03 re-run after the F-11 hook-ins (wk-f-reprove, 2026-11-06)

Row: **F-03 Submittals and shop drawing review** - Review route, due date and resubmission history persist.

Why: the F-11 change (code commit `e46832517`, merged in wave 83) put one hook-in into `constructionForm.ts` (and one into `constructionIssueText.ts`, which F-03 does not list), and F-03 lists `constructionForm.ts`, so the register's proof-expiry check marks the row expired. The new code only ADDS two issue kinds to the SITE SAFETY list (a permit past its last day, an open low or medium observation not already named). The submittal register, its review route, due date, overdue sentence and resubmission history are not meant to change. This package re-runs the row's own two harnesses, unchanged, at both sizes on a clean tree and compares the result with the last pinned run. I changed no application source and made no expected-red run (the row's standing red, the overdue rule ignoring the due date, is in `proof/growth/2026-11-04-f03-submittal-route` and breaks `submittalRegister.ts`, which the F-11 hook-in does not touch).

Result: **PASS** at desktop 1280x800 and tablet 834x1112, 0 browser errors, 0 failures, on both harnesses. Check ids, flags, counts and capture names are identical to the last pinned run.

## What I ran

- Code: branch `feature/reprove-f-rows-1106` in my own clone `C:/repos/xray-engine-w-quality`, from the wave tip `2a99900f2` (which contains `e46832517`) plus four commits that only add proof files (the copied harnesses, then the F-04, F-05 and F-12 re-proofs). HEAD for this run is `e908bf3f52f2793f6c591382068b6e00d5c37315`; `git diff 2a99900f2 HEAD -- src` is 0 bytes and the journey's evidence records `source.changes` empty (the harness refuses to run green with anything changed under `src`).
- Harnesses, copied unchanged from `proof/growth/2026-11-04-f03-submittal-route/browser` (`cmp` clean, SHA-256 equal):
  - `browser/f03-route-due-history.mjs`, SHA-256 `a83a6261de924f4cc795554e9f5abeda69a1ae00d8182b7167fa6bf40f5a79d6`.
  - `browser/f03-submittal-files.mjs`, SHA-256 `2b1e3ba10b2a8109a7c3917371c0418195c2fac68ced333a68106491912f8a09`.
- Setup: own dev server `vite dev` on 127.0.0.1:8122 from this clone (processes started by me: `node scripts/with-app-env.mjs ...` pid 77144, `cmd.exe` pid 80728, `vite.js` pid 67396, created 2026-11-06 16:16:33 to 16:16:34; stopped by me at the end after an identity check). Headless installed Chrome 157.0.8103.38 (the version recorded by the F-04 run on this machine), desktop 1280x800 then tablet 834x1112, Playwright locator clicks (trusted mouse events), typing, native select choice and a real file download; the recipient is a fresh browser context. `TEMP` and `TMP` inside the clone. Nothing installed.
- Commands (both exit 0), run from the repo root:
  - `node proof/growth/2026-11-06-reprove-F-03/browser/f03-submittal-files.mjs http://127.0.0.1:8122/ f03-baseline` -> `browser/f03-baseline.json`, log `browser/f03-baseline.log`, captures `runs-f03-baseline/`.
  - `node proof/growth/2026-11-06-reprove-F-03/browser/f03-route-due-history.mjs http://127.0.0.1:8122/` -> `browser/f03-route-due-history.json`, log `browser/f03-route-due-history.log`, captures `runs/`.

Result per harness:

| Harness | Last pinned run (428939709) | This run (e908bf3f5) |
|---|---|---|
| `f03-submittal-files.mjs` (baseline) | PASS, 5 checks at each size, 5 captures per size, 0 browser errors | PASS, 5 checks at each size, 5 captures per size, 0 browser errors |
| `f03-route-due-history.mjs` (journey) | PASS, 38 of 38 at each size, 15 captures per size, 0 browser errors | PASS, 38 of 38 at each size, 15 captures per size, 0 browser errors |

The journey is the one the last pin describes: SUB-1 "Window shop drawings", route Architect then Engineer, review due 2026-10-17, three submissions and four reviews, as-of 2026-10-20; the result "SUB-1 | 3 | In review" with exactly one issue, "Submittal SUB-1 had its review due on 2026-10-17 and is still in review, 3 days overdue."; a reload; a backup downloaded and read; the variations (same-day due, one day overdue, due date cleared, both approved, a third reviewer, the route reversed); and a recipient context that imports and restores the backup twice.

## What I read

I opened these captures with the image reader:

- `runs/desktop-1280x800/01-route-and-due-date.png` and `runs/tablet-834x1112/01-route-and-due-date.png` (first captures): Submittal 1 with as-of 2026-10-20, id SUB-1, title Window shop drawings, route Architect, Engineer, due date 2026-10-17.
- `runs/desktop-1280x800/06-result-overdue.png`: "Where each submittal stands as of 2026-10-20", SUB-1, 3, In review, and "Submittal SUB-1 had its review due on 2026-10-17 and is still in review, 3 days overdue."
- `runs/desktop-1280x800/15-restored-again-result.png` and `runs/tablet-834x1112/15-restored-again-result.png` (last captures): after the second import and restore on the recipient, the same table and the same single overdue sentence.
- `runs-f03-baseline/desktop-1280x800/01-files-registered.png`, `.../tablet-834x1112/01-files-registered.png`, `.../desktop-1280x800/05-after-reload.png` and `.../tablet-834x1112/05-after-reload.png` (the baseline's first and last captures): the registered "Window shop drawings rev 0" file, and after the reload the two submissions linked to the project files by fingerprint (`f074dfcec3cc...` and `c8ff48b6c88b...`) with "No issues reported by this check."

The other 31 of the 40 captures were not each opened; the harnesses read page text and stored state for every check (38 per size in the journey).

## Compared with the last pinned run

Compared with `proof/growth/2026-11-04-f03-submittal-route/browser/f03-route-due-history.json` and `f03-baseline.json` (pinned at `428939709`):

- Structure: check ids, flags and order identical for both harnesses at both sizes; capture names identical; `browserErrors` empty in both.
- Bytes: all 10 baseline captures and 28 of 30 journey captures are byte-identical to the last pin's. The two that differ are `09-backup-saved-and-downloaded.png` at each size: decoded and compared pixel by pixel, 388 (desktop) and 338 (tablet) pixels differ, all in the one text strip of the backup status line. I put the old and new desktop strip side by side enlarged: the line reads "saved 11/4/2026, 1:16:25 AM" in the old capture and "saved 11/6/2026, 4:31:31 PM" in the new one, the date and time the backup was saved. Nothing else differs.
- The F-11 sentences: this journey enters no permit and no observation (the worksheet's site safety section stays empty), so it shows neither "Permit ... has expired" nor "Observation ... is still open, with ...". A text search of both evidence files for those phrases finds 0. The submittal sentences read exactly as the last pin documented them. Every F-03 check still holds.

## Limits

As in the register row: the route, history, reviews, as-of date and fingerprints are typed; persistence is the worksheet's per-project draft save in this browser's localStorage and, in a backup, the `industryDrafts` record, not a submittal system of record; nothing sends a submittal to a reviewer; the recipient is a fresh browser context on the same machine, not another device or a clean machine; the as-of date is typed (the clock is never read); a past due date on a submittal that needs resubmission is unit-level only; a worksheet text field over 2000 characters locks the worksheet behind raw validation JSON until reload (the saved draft is intact), left unfixed; synthetic fixtures only; headless Chrome on a development server at two sizes; mouse and keyboard events, no real finger; no qualified review. No production, native, hardware or customer-data claim. Jev review is pending; this is not an approval.

Pin: Code commit `e908bf3f52f2793f6c591382068b6e00d5c37315`. Code: `src/studio/industries/construction/submittalRegister.ts`; `src/studio/industries/construction/constructionForm.ts`; `src/studio/industries/construction/ConstructionDraftPanel.tsx`; `src/studio/industries/construction/ConstructionDraftResult.tsx`; `src/studio/industries/projectRecords.ts`; `src/studio/industries/construction/constructionSubmittalForm.test.ts`. Re-proof: proof/growth/2026-11-06-reprove-F-03/README.md.
