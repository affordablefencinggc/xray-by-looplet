# F-05 re-run after the F-11 hook-ins (wk-f-reprove, 2026-11-06)

Row: **F-05 Tasks and punch lists** - Assigned location-based defect closes only with recorded evidence.

Why: the F-11 change (code commit `e46832517`, merged in wave 83) put one hook-in into `constructionForm.ts` and one into `constructionIssueText.ts`, and F-05 lists both, so the register's proof-expiry check marks the row expired. The new code only ADDS two issue kinds to the SITE SAFETY list (a permit past its last day, an open low or medium observation not already named). The punch list, its closure rule and its sentences are not meant to change. This package re-runs the row's own two harnesses, unchanged, at both sizes on a clean tree and compares the result with the last pinned run. I changed no application source and made no expected-red run (the four standing reds in `proof/growth/2026-11-04-f05-closure` break `constructionForm.ts` closure lines, `punchList.ts` and `draftStorage.ts`, none of which the F-11 hook-in touches).

Result: **PASS** at desktop 1280x800 and tablet 834x1112, 0 browser errors, 0 failures, on both harnesses. Check ids, flags, counts and capture names are identical to the last pinned run.

## What I ran

- Code: branch `feature/reprove-f-rows-1106` in my own clone `C:/repos/xray-engine-w-quality`, from the wave tip `2a99900f2` (which contains `e46832517`) plus two commits that only add proof files (the copied harnesses, then the F-04 re-proof). HEAD for this run is `9e7c9774439dffde43b33c2a3b71d03227b7d772`; `git diff 2a99900f2 HEAD -- src` is 0 bytes and the green evidence records `source.changes` and `source.changesAfterRun` empty (the baseline records `srcChanges` empty).
- Harnesses, copied unchanged from `proof/growth/2026-11-04-f05-closure/browser` (`cmp` clean, SHA-256 equal):
  - `browser/f05-closure.mjs`, SHA-256 `fbe689f471a810b113fbdce9f6d1c3d20743de4c5cb9b7d6890da8d6ec989c70`.
  - `browser/f05-f04-photos-baseline.mjs`, SHA-256 `bda31de8c0133beef982b8c5ed6713ded899a30ca2f88126b806fde8b8172eef`.
- Setup: own dev server `vite dev` on 127.0.0.1:8122 from this clone (processes started by me: `node scripts/with-app-env.mjs ...` pid 77144, `cmd.exe` pid 80728, `vite.js` pid 67396, created 2026-11-06 16:16:33 to 16:16:34; stopped by me at the end after an identity check). Headless installed Chrome 157.0.8103.38 (the version F-04's run minutes earlier recorded on this machine; this harness does not record it, and the last pinned run's evidence names none either), desktop 1280x800 then tablet 834x1112, real pointer events on the drawing (`page.mouse`), typing, native select choice and the photo file chooser. `TEMP` and `TMP` inside the clone. Nothing installed.
- Commands (both exit 0), run from the repo root:
  - `node proof/growth/2026-11-06-reprove-F-05/browser/f05-closure.mjs http://127.0.0.1:8122/ green` -> `browser/green.json`, log `browser/green.log`, captures `runs-green/`.
  - `node proof/growth/2026-11-06-reprove-F-05/browser/f05-f04-photos-baseline.mjs http://127.0.0.1:8122/ baseline` -> `browser/baseline.json`, log `browser/baseline.log`, captures `runs-baseline/`.
- One thing about the harness and the folder: `f05-closure.mjs` hard-codes its OWN old folder (`packageRel = "proof/growth/2026-11-04-f05-closure"`) in the cleanliness check that refuses to run if anything outside the package is changed. In a copied folder that check would count my own output folder as a change. I kept the harness byte for byte and, for the length of the run only, hid this one new folder from `git status` with a local line in my clone's `.git/info/exclude` (never committed; removed again afterwards). `src/**` was never excluded.

Result per harness:

| Harness | Last pinned run (428939709) | This run (9e7c97744) |
|---|---|---|
| `f05-closure.mjs` (green) | PASS, 15 checks at each size, 10 captures per size, 0 browser errors | PASS, 15 checks at each size, 10 captures per size, 0 browser errors, source clean after |
| `f05-f04-photos-baseline.mjs` | PASS, 6 checks at each size, 7 captures per size, 0 browser errors | PASS, 6 checks at each size, 7 captures per size, 0 browser errors |

The 15 checks are the same ids in the same order: `defect-marked-on-a201-p1`, `photo-stored-in-project`, `empty-punch-list-refused`, `closed-without-who-and-when-refused`, `closed-without-evidence-refused`, `closed-without-evidence-never-counted-closed`, `t9-located-and-closed-with-stored-photo`, `typed-fingerprint-closure-counts`, `unassigned-open-task-reported`, `overdue-reported-and-due-on-as-of-date-not`, `huge-input-handled`, `duplicate-task-id-refused`, `photo-removed-counted-open`, `located-survives-reload`, `over-limit-input-refused-not-saved`.

## What I read

I opened these captures with the image reader:

- `runs-green/desktop-1280x800/01-defect-marked.png` and `runs-green/tablet-834x1112/01-defect-marked.png` (first captures): A-201 Level 1 plan, scale locked, Mark 01 placed (the green marker), Measurements 1 and Takeoff evidence 1.
- `runs-green/desktop-1280x800/06-punch-result.png`: "As of 2026-10-22: 3 open, 0 in progress, 2 closed." with T9 and T11 located on A-201 revision P1 at (260, 240.2) by Mark 01, T9 closed with the stored photo (fingerprint `c414cd0e204d...`), "Task T10 is still open and has no one assigned." and "Task T11 was due on 2026-10-20 and is still open, 2 days overdue."
- `runs-green/desktop-1280x800/10-over-limit-refused.png` and `runs-green/tablet-834x1112/10-over-limit-refused.png` (last captures): the known unfixed observation recorded in the register row, a field one character over 2000 shows the raw validation JSON ("Too big: expected string to have <=2000 characters", path `punchTasks`, 1, `title`) with the "Download unsaved inputs" button, and the worksheet is not saved with it.
- `runs-baseline/desktop-1280x800/01-defect-marked.png`, `.../tablet-834x1112/01-defect-marked.png`, `.../desktop-1280x800/07-after-reload.png` and `.../tablet-834x1112/07-after-reload.png`: the baseline's first and last captures. After the reload and the photo removal: "As of 2026-10-22: 1 open, 0 in progress, 0 closed.", T9 on A-201 revision P1 as marked by Mark 01 ((260, 240.2) desktop, (260, 240) tablet, as before), "Task T9's evidence photo Synthetic-door-fixed.png is no longer in the project, so it is not counted as evidence." and "Task T9 is marked closed, but none of its evidence counts, so it is counted as open."

The other 25 of the 34 captures were not each opened; the harnesses read page text and stored state for every check.

## Compared with the last pinned run

Compared with `proof/growth/2026-11-04-f05-closure/browser/green.json` and `baseline.json` (pinned at `428939709`):

- Structure: check ids, flags and order identical for both harnesses at both sizes; capture names identical; `browserErrors` empty in both.
- Bytes: 32 of 34 captures are byte-identical to the last pin's (all 17 tablet captures are, green and baseline). The two that differ are the desktop "photo removed" captures (`runs-green/desktop-1280x800/08-photo-removed.png`, `runs-baseline/desktop-1280x800/06-photo-removed.png`): decoded and compared pixel by pixel, ONE pixel differs by at most 1 in a colour channel. Not a layout or wording change.
- The F-11 sentences: neither journey enters a permit or an observation (they are punch list and daily site report journeys), so neither shows "Permit ... has expired" or "Observation ... is still open, with ...". A text search of both evidence files for those phrases finds 0. Every F-05 check still holds, including the closure refusals, the counted-open rule after the photo is removed and the located task after a reload.

## Limits

As in the register row: a worksheet text field over 2000 characters shows raw validation JSON and locks the worksheet behind it until reload (the saved draft is intact), left unfixed; closure is a recorded claim, not a check that the evidence shows the defect fixed; synthetic fixtures only; headless Chrome on a development server at two sizes; mouse-driven pointer events, no real finger; no qualified review. No production, native, hardware or customer-data claim. Jev review is pending; this is not an approval. No expected-red run was made here: the row's four standing reds stay as proved.

Pin: Code commit `9e7c9774439dffde43b33c2a3b71d03227b7d772`. Code: `src/studio/industries/construction/punchList.ts`; `src/studio/industries/construction/constructionForm.ts`; `src/studio/industries/construction/ConstructionDraftPanel.tsx`; `src/studio/industries/construction/ConstructionDraftResult.tsx`; `src/studio/industries/projectRecords.ts`; `src/studio/industries/construction/constructionIssueText.ts`; `src/studio/industries/construction/constructionPunchForm.test.ts`. Re-proof: proof/growth/2026-11-06-reprove-F-05/README.md.
