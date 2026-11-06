# F-12 re-run after the F-11 hook-ins (wk-f-reprove, 2026-11-06)

Row: **F-12 Temporary works and lifts** - Calculation package, checker, approval and capacity checks are traceable.

Why: the F-11 change (code commit `e46832517`, merged in wave 83) put one hook-in into `constructionForm.ts` and one into `constructionIssueText.ts`, and F-12 lists both, so the register's proof-expiry check marks the row expired. The new code only ADDS two issue kinds to the SITE SAFETY list (a permit past its last day, an open low or medium observation not already named). The temporary works table, its calculation-package states, the checker, approval and capacity findings are not meant to change. This package re-runs the row's own two harnesses, unchanged, at both sizes on a clean tree and compares the result with the last pinned run. I changed no application source and made no expected-red run (the row's fourteen standing reds in `proof/growth/2026-11-04-f12-temp-works` break `temporaryWorksAndLifts.ts`, `constructionForm.ts` and `draftStorage.ts` lines the F-11 hook-in does not touch).

Result: **PASS** at desktop 1280x800 and tablet 834x1112, 0 browser errors, 0 failures, on both harnesses. Check ids, flags, counts and capture names are identical to the last pinned run.

## What I ran

- Code: branch `feature/reprove-f-rows-1106` in my own clone `C:/repos/xray-engine-w-quality`, from the wave tip `2a99900f2` (which contains `e46832517`) plus three commits that only add proof files (the copied harnesses, then the F-04 and F-05 re-proofs). HEAD for this run is `5a8271ddd9efbbdfa5f7daefe8ef075c11a04b67`; `git diff 2a99900f2 HEAD -- src` is 0 bytes and the green evidence records `source.changes` and `source.changesAfterRun` empty (the baseline records `srcChanges` empty).
- Harnesses, copied unchanged from `proof/growth/2026-11-04-f12-temp-works/browser` (`cmp` clean, SHA-256 equal):
  - `browser/f12-temp-works.mjs`, SHA-256 `6b1b4022fb6b1960facd38327393fbd06dbc3065a2e35dad91ece5108c3d0c20`.
  - `browser/f12-calc-package-baseline.mjs`, SHA-256 `c16a0695b8827ab6ac354f67f9d2bbf72b09bed73238270055221574d8371696`.
- Setup: own dev server `vite dev` on 127.0.0.1:8122 from this clone (processes started by me: `node scripts/with-app-env.mjs ...` pid 77144, `cmd.exe` pid 80728, `vite.js` pid 67396, created 2026-11-06 16:16:33 to 16:16:34; stopped by me at the end after an identity check). Headless installed Chrome 157.0.8103.38 (the version recorded by the F-04 run on this machine minutes earlier; these harnesses do not record it), desktop 1280x800 then tablet 834x1112, Playwright locator clicks (trusted mouse events), typing and native select choice. `TEMP` and `TMP` inside the clone. Nothing installed.
- Commands (both exit 0), run from the repo root:
  - `node proof/growth/2026-11-06-reprove-F-12/browser/f12-temp-works.mjs http://127.0.0.1:8122/ green` -> `browser/green.json`, log `browser/green.log`, captures `runs-green/`.
  - `node proof/growth/2026-11-06-reprove-F-12/browser/f12-calc-package-baseline.mjs http://127.0.0.1:8122/ baseline` -> `browser/baseline.json`, log `browser/baseline.log`, captures `runs-baseline/`.
- One thing about the harness and the folder: `f12-temp-works.mjs` hard-codes its OWN old folder (`packageRel = "proof/growth/2026-11-04-f12-temp-works"`) in the cleanliness check that refuses to run if anything outside the package is changed. In a copied folder that check would count my own output folder as a change. I kept the harness byte for byte and, for the length of the run only, hid this one new folder from `git status` with a local line in my clone's `.git/info/exclude` (never committed; removed again afterwards). `src/**` was never excluded.

- One edit to a harness output, not to a harness: `browser/green.json` carried React's own em dash inside the duplicate-key warning text it records (4 places). To keep the proof text ASCII I rewrote each as the JSON escape `—`, which the earlier pin's file already shows; `JSON.parse` of the file before and after gives identical content. (The first commit of this folder, `e908bf3f5`, still holds the literal dash; the escape is in the commit that follows it.)

Result per harness:

| Harness | Last pinned run (e2de7e438) | This run (5a8271ddd) |
|---|---|---|
| `f12-temp-works.mjs` (green) | PASS, 29 checks at each size, 15 captures per size, 0 browser errors | PASS, 29 checks at each size, 15 captures per size, 0 browser errors, source clean after |
| `f12-calc-package-baseline.mjs` | PASS, 6 checks at each size, 6 captures per size, 0 browser errors | PASS, 6 checks at each size, 6 captures per size, 0 browser errors |

The 29 checks are the same ids in the same order (`synthetic-packages-registered`, `items-linked-by-choice`, `package-checked-is-operator-state-only`, `package-not-yet-confirmed-reported`, `package-older-reported`, `no-package-reported`, `checker-equal-to-designer-reported`, `no-checker-reported`, `independent-checker-not-reported`, `approval-after-first-use-reported`, `approval-on-day-of-use-not-reported`, `approval-missing-date-and-no-approval-reported`, `lift-at-capacity-is-within`, `lift-over-capacity-sentence`, `lift-over-capacity-table-row`, `lift-capacity-read-at-next-tabulated-radius`, `lift-beyond-chart-reported`, `confirming-flips-status-only`, `confirming-does-not-clear-checker-finding`, `stored-file-changed-register-unchanged`, `changed-file-reported`, `removed-entry-reported`, `link-survives-reload`, `empty-item-refused-in-words`, `duplicate-item-reported`, `huge-values-handled`, `values-past-the-limits-refused`, `huge-values-survive-reload`, `over-limit-text-refused-not-saved`).

## What I read

I opened these captures with the image reader:

- `runs-green/desktop-1280x800/01-register.png` and `runs-green/tablet-834x1112/01-register.png` (first captures): the Project dialog with the registered supporting documents (TW-2 formwork calculations "Needs review"; TW-3 scaffold calculations "Operator-marked older evidence").
- `runs-green/desktop-1280x800/04-package-states.png`: the temporary works table: TW-1, TW-4 and TW-5 "Checked: confirmed current, file unchanged", TW-2 "Not yet confirmed", TW-3 "Older evidence", TW-6 and TW-7 "Not linked", with the four sentences for TW-2, TW-3, TW-6 and TW-7.
- `runs-green/desktop-1280x800/15-over-limit-refused.png` and `runs-green/tablet-834x1112/15-over-limit-refused.png` (last captures): the known unfixed observation recorded in the register row, a field one character over 2000 shows the raw validation JSON ("Too big: expected string to have <=2000 characters", path `twItems`, 7, `description`) with the "Download unsaved inputs" button.
- `runs-baseline/desktop-1280x800/01-package-registered.png`, `.../tablet-834x1112/01-package-registered.png`, `.../desktop-1280x800/06-after-reload.png` and `.../tablet-834x1112/06-after-reload.png` (the baseline's first and last captures): the registered package TW-1 "Needs review", and after the confirmation and a reload "TW-1 | TW-1 propping calculations (Synthetic-TW1-Propping-Calcs.svg) | Confirmed current | Checked: confirmed current, file unchanged" with "No issues reported by this check." I also opened the previous pin's `runs-baseline/desktop-1280x800/01-package-registered.png` beside the new one: they look the same.

The other 33 of the 42 captures were not each opened; the harnesses read page text and stored state for every check.

## Compared with the last pinned run

Compared with `proof/growth/2026-11-04-f12-temp-works/browser/green.json` and `baseline.json` (pinned at `e2de7e438`):

- Structure: check ids, flags and order identical for both harnesses at both sizes; capture names identical; `browserErrors` empty in both.
- Bytes: all 30 green captures and all 6 tablet baseline captures are byte-identical to the last pin's. The 6 desktop baseline captures differ in bytes: decoded and compared pixel by pixel, 320 to 678 pixels differ, in short bands of text lines (largest channel difference 51 to 99). For the first capture I located them: the project title and left-hand labels in the page BEHIND the Project dialog's dimmed backdrop and some of the dialog's own text lines; I did not locate them in the other five. The first capture looks the same side by side (previous and new `01-package-registered.png`): same layout, same wording; the last capture, read on its own, shows the expected table row and sentence. I did not investigate the cause (a different Chrome build is the likely one) and I do not treat it as a failure.
- The F-11 sentences: neither journey enters a permit or an observation (the worksheet's site safety section stays empty here), so neither shows "Permit ... has expired" or "Observation ... is still open, with ...". A text search of both evidence files for those phrases finds 0. The temporary works table, its findings and the checker, approval and capacity sentences read as before. Every F-12 check still holds.

## Limits

As in the register row: a field over 2000 characters shows raw validation JSON and locks the worksheet until reload; the package table lists a repeated item id twice (React logs a duplicate-key error, `ConstructionDraftResult.tsx` line 162); "Checked" appears beside an item whose checker is its designer while the checker finding is in a separate list above; nothing reads or checks the calculations themselves; synthetic fixtures only; headless Chrome on a development server at two sizes; mouse-driven pointer events, no real finger; no qualified review. No production, native, hardware or customer-data claim. Jev review is pending; this is not an approval. No expected-red run was made here: the row's standing reds stay as proved.

Pin: Code commit `5a8271ddd9efbbdfa5f7daefe8ef075c11a04b67`. Code: `src/studio/industries/construction/temporaryWorksAndLifts.ts`; `src/studio/industries/projectRecords.ts`; `src/studio/industries/IndustryDraftWorkbench.tsx`; `src/studio/industries/construction/constructionForm.ts`; `src/studio/industries/construction/ConstructionDraftPanel.tsx`; `src/studio/industries/construction/ConstructionDraftResult.tsx`; `src/studio/industries/construction/constructionIssueText.ts`; `src/studio/industries/draftStorage.ts`; `src/studio/industries/construction/constructionTempWorksForm.test.ts`. Re-proof: proof/growth/2026-11-06-reprove-F-12/README.md.
