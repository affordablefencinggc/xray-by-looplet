# I-13: the assistant multi-file selection is checked as a whole (wk-i13, 2026-11-07)

Worker `wk-i13`, own clone `C:\repos\xray-engine-w-assistant`, branch `feature/fix-assistant-batch-1107` from integration `c79f8ba3b` (wave 91). The register was not edited. Synthetic files only. Development server and headless Chromium at desktop 1280x800 and tablet 834x1112, real pointer events, files chosen through a real file chooser: no production, native or hardware claim. Jev review is pending. No package was installed.

## The defect and the fix

`2026-11-06-i13-i14` recorded it: a selection of several files in the assistant stored the good files before it reached a bad one (`synthetic-note.txt` then `synthetic-setup.exe` stored the note and said only "Choose PDF, PNG, JPEG, WebP, TXT, Markdown, CSV, JSON, DXF, IFC or SVG files."). The module `assertAssistantBatchStorable` (`src/studio/assistant/assistantImportCleanup.ts`, merged earlier) checks every file of a selection before the first is stored. The hook was not made then because ticked row X-12 names `LiveAssistant.tsx` in its register text.

The change, fix commit `155e447bb1119b03848857d3e38f14bef6234036`: in `src/studio/LiveAssistant.tsx`, one import and one awaited line in `attachImages`, after the 20-file check and before the loop that stores each file:

    await assertAssistantBatchStorable(Array.from(files));

## Test first (new suite `src/studio/assistant/assistantBatchHook.scope.test.ts`, 3 tests, to register)

A scope test on the source (`attachImages` runs in the browser): the import is present; the awaited call is inside `attachImages`, before the `for (const file of Array.from(files))` loop and before the first `storeAssistantFile(`; and it comes after the "Choose up to 20 files per selection or message." check so that sentence keeps its place.

- Red before the hook: 3 of 3 fail on the unchanged `LiveAssistant.tsx` (`logs/scope-red-before-hook.log`).
- Green after: 3 of 3 (`logs/scope-green.log`); `assistantImportCleanup.test.ts` still 5 of 5.
- Red again with the hook removed (2 of 3 fail) and with the import removed (1 of 3 fails), each by one deliberate edit of `LiveAssistant.tsx` with the file restored byte for byte (`logs/scope-break-1-hook-removed.log`, `logs/scope-break-3-import-removed.log`: blob before and after equal).

## Browser (`browser/`, the I-13 harness copied unchanged from `proof/growth/2026-11-06-i13-i14/browser/`, `cmp` identical for all nine files, then two edits recorded here)

Edits in this copy only: `groups-more.mjs` turns the recorded `assistant-mixed-batch` defect into five checks (`-refused-in-words`: the sentence now ends "No file from this selection was saved."; `-no-file-stored`: zero records added to `xray-assistant-files-v1`; `-storage-unchanged` and `-storage-unchanged-late`: the SHA-256 of every IndexedDB and localStorage record equal before, right after, and after the next tab click; `-page-still-answers`); `i13-breaks.mjs` gains the break `assistant-batch-hook-removed`. The two NCC cases of the same group are untouched.

Green, on the fix commit, `source.changes` empty (`browser/i13-imports-assistant-desktop.json`, `browser/i13-imports-assistant-tablet.json`): **17 of 17 checks at desktop 1280x800 and 17 of 17 at tablet 834x1112**, zero browser errors. In each, the mixed selection reads "Choose PDF, PNG, JPEG, WebP, TXT, Markdown, CSV, JSON, DXF, IFC or SVG files. No file from this selection was saved.", `filesStoredBeforeTheBadOne` 0, no record added; the earlier assistant cases `ncc-text-named-pdf` ("This file does not contain a PDF header.") and `ncc-pdf-header-broken` ("Invalid PDF structure.") pass with the same checks as before (storage unchanged).

Expected red, the hook removed (`browser/i13-imports-red-assistant-batch-hook-removed-assistant-desktop.json` and `-tablet.json`): at both sizes the case returns to the defect and exactly the four declared checks fail (`-refused-in-words`, `-no-file-stored`, `-storage-unchanged`, `-storage-unchanged-late`): the sentence has no "No file ... saved" ending and two records are added (a `metadata` and a `content` record in `xray-assistant-files-v1`, the note). `redVerdict`: exactly the expected checks failed at every size, restored byte for byte (blob `3e2d179d...` before and after, `git status -- src` empty).

Fixture note: `fixtures/synthetic-setup.exe` is ignored by the repository `.gitignore` (`*.exe`) and so is not in the commit; `node fixtures/make-synthetic-setup.mjs` recreates it (the same ignored file was used by the earlier package `2026-11-06-i13-i14`, which has no generator for it).

## What I opened

`runs/desktop-1280x800/77-assistant-mixed-batch.png` and `runs/tablet-834x1112/77-assistant-mixed-batch.png` (final green runs): the assistant panel after the mixed selection. There is no "Project files . 1" row any more (the pre-hook capture in `2026-11-06-i13-i14` showed it). The refusal sentence itself is below the visible part of the chat in these captures; it is read from the page and written in the JSON (`observations`). The capture also still shows "Invalid PDF structure." from the NCC case that ran just before in the same context. The red captures (`runs-red/`) were not opened and are not claimed; the red verdict rests on the JSON checks.

## Gates (`tests/`)

On `155e447bb`: source tests with the new suite added by `tests/run-src-tests-with-new.mjs` (the repo's runner logic; `scripts/src-test-files.json` is not edited): 6,196 tests, 6,195 pass, 0 fail, 1 skipped (as before), every batch exit 0; `npx tsc --noEmit` exit 0; `npm run build` exit 0.

## Rows that expire (both methods, on the committed tree, before any re-proof)

`node scripts/proof-expiry.mjs --register`: 24 verified rows, 24 current, 0 expired; 74 ticked rows outside the package, 74 current, 0 expired (`logs/proof-expiry-register-committed.log`). `proof/growth/2026-10-22-az-pricing-rows/rows.mjs`: no entry lists `LiveAssistant.tsx`; X-12 is a package row whose list is `proposalPreview.ts`, `ProposalPreviewFigure.tsx`, `PermissionControls.tsx`, `rejectChange.ts`, `rejectionJournal.ts`, `rejectionJournal.test.ts`, `chatHistory.ts`, `useAssistantChat.ts`, `ConversationView.tsx`, and it prints `X-12 current  code unchanged since f18496c0`. `LiveAssistant.tsx` is named only in X-12's register text (a `Code:` list at line 523), and the register-wide scan skips package rows: so nothing expires by either method, X-12 included. X-12 was re-proved anyway on the chief's request: `proof/growth/2026-11-07-reprove-X-12/README.md`.

## Limits

Development server only; the 3-file wiring test pins the source, the behaviour is shown by `assistantImportCleanup.test.ts` (the module) and by this browser run; drag and drop onto the assistant panel goes through the same `attachImages` and was not run separately; a selection that is all valid is not re-run here (the unchanged chooser path is covered by `2026-11-05-z09-rest-of-limits`).

Pin: Code commit `155e447bb1119b03848857d3e38f14bef6234036`. Code: `src/studio/LiveAssistant.tsx`; `src/studio/assistant/assistantImportCleanup.ts`; `src/studio/assistant/assistantBatchHook.scope.test.ts`. Re-proof: proof/growth/2026-11-07-assistant-batch/README.md.
