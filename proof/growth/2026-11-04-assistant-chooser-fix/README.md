# Assistant file chooser: a chosen file was lost behind "Files saved." - fixed and re-proved (wk-chooser, 2026-11-04)

Requirement this serves: **Z-09 Performance and resource limits** - "Oversized files fail safely without freezing or partial writes." The Z-09 proof package (`proof/growth/2026-11-04-z09-oversized-inputs/`, commit `d208c210a` on branch `feature/proof-z09-1104`, not yet on the integration branch) found the defect and did not fix it. This package fixes it and proves the fix.

## The defect and the fix

`src/studio/LiveAssistant.tsx`, the `onChange` of the input labelled "Attach files to assistant". Before:

```
void attachImages(event.target.files, uploadKind.current, uploadLibrary.current);
event.target.value = "";
```

Chromium's `FileList` is live: setting the input's value to "" empties the very list `event.target.files` returned. `attachImages` reads its files only after `await withProjectActivity(...)` (`src/studio/projectActivity.ts` awaits a Web Lock first), so by then the list was empty: nothing was stored, nothing was refused, and the panel still said "Files saved." The drop and paste routes pass arrays and were never affected.

After (one line changed, one comment added, nothing restructured):

```
// Copy the list first: resetting the value empties the live FileList, and attachImages reads its files only after awaiting the project lock.
void attachImages(Array.from(event.target.files ?? []), uploadKind.current, uploadLibrary.current);
event.target.value = "";
```

The reset is kept (choosing the same file twice must fire a change event). Code commit **`dfd4b05472be5c647d6b6dcc7b12823178461652`** on branch `feature/fix-assistant-chooser-1104`, branched from the integration tip `52c69cbf49e894d2a8a38c18a24195e66b7f2e67`. The only `src` files that differ from that tip are `src/studio/LiveAssistant.tsx` (the fix) and `src/studio/LiveAssistant.assets.scope.test.ts` (the test). The harness treats exactly those two files as "the fix" and the green evidence checks it (`src-differs-from-tip-only-by-the-fix`).

I grepped every other file input handler in `src` for the same shape. All others pass a single `File` (`files?.[0]`, which survives the reset) or reset after reading (`PhotoEvidencePanel.tsx` resets in its `finally`). I did not run those in a browser.

## What I ran

My own clone `C:/repos/xray-engine-w-quality`, branch `feature/fix-assistant-chooser-1104`. Dev server `vite dev` on 127.0.0.1:8122 started from that clone (node PID 112128 `scripts/with-app-env.mjs`, child cmd PID 114468, vite PID 58128, all created 2026-11-04 19:35:43-45; stopped at the end after an identity check). TEMP and TMP inside the clone. Headless Chromium 151.0.7922.34 driven by Playwright, a fresh context per size, desktop 1280x800 and tablet 834x1112. Every file is invented by the harness in a temporary folder inside the clone and deleted afterwards (the sparse file allocates 0 bytes).

1. **Reproduction first** (before any fix existed; first harness revision, since replaced, so the numbers below come from the final re-run in step 5): the chooser stored nothing for a valid .txt while the status line said "Files saved." at both sizes.
2. **Test first**: three test cases added to the existing registered suite `src/studio/LiveAssistant.assets.scope.test.ts` (no manifest change). RED on the unfixed code: `test-red-before-fix.log` (2 of 5 fail). GREEN with the fix: `test-green-after-fix.log` (5 of 5).
3. **Fix**, then the gates (section "Gates").
4. **Browser journey** `browser/chooser-fix.mjs`, in three modes, all at both sizes. The real file chooser is opened by clicking the visible "Add to assistant" button and the "Upload files - up to 500 MB each" menu item with real pointer events; Playwright answers the chooser (`page.waitForEvent("filechooser")`, `chooser.setFiles`). The chooser could be opened headlessly, so `setInputFiles` was not needed. Each check reads stored state (IndexedDB through the app's own `listAssistantFiles`) or page text, not only a screenshot.
5. **Final runs, in this order, all from the final harness file**:
   - `--baseline` on the **exact pre-fix file** (`git show 52c69cbf4:src/studio/LiveAssistant.tsx` written over the working file, blob `b84a694d...` equal to the tip's, checked by the harness and recorded in `baselineSource`; restored afterwards, blob `8ffcd7a2...` equal to HEAD's, `git status -- src` empty): `browser/chooser-fix-baseline.json`, `baseline-before-fix.log`, captures `runs-baseline/`. The defect check set is red at both sizes: 23 of 44 checks fail, exactly the expected set.
   - **Green** (`node chooser-fix.mjs http://127.0.0.1:8122/`): `browser/chooser-fix.json`, `green-both.log`, captures `runs/`. **PASS, 44/44 at desktop and 44/44 at tablet, plus 2 whole-run checks (90 in all)**, 16 captures, 0 browser errors, `source.commit` `dfd4b05472be5c647d6b6dcc7b12823178461652`, `source.changes` empty (the fix is committed), `fix.srcFilesChangedSinceTip` exactly the two files above, evidence text ASCII (`evidence-text-is-ascii`).
   - **Expected red** (`--expect-red`): the harness puts the one original line back in `src/studio/LiveAssistant.tsx` (`from`/`to` are in the evidence), waits until the dev server serves the broken module, runs both sizes, requires EXACTLY the expected checks to fail at both sizes, restores the file and waits until the server serves the original again. `browser/chooser-fix-red.json`, `red-both.log`, captures `runs-red/`. **23 of 44 fail at desktop, the same 23 at tablet, exactly the expected set** (`verdict.exact` true), blob `8ffcd7a203b2bdcf3190beaa2bb5af5c6185f7c5` before and after, `git status --porcelain -- src` empty afterwards. The baseline's failing set equals the red run's.

### What the journey does (per size)

| Step | What is done | What must hold (stored state first) |
|---|---|---|
| a | a valid 58 byte .txt through the real chooser | stored file count 0 -> 1; record name, size and SHA-256 equal the bytes written; the status line shows "Saving Chooser-note-a.txt..." then "Files saved."; chip "Remove attached file Chooser-note-a.txt", "1/20 files"; "Project files - 1" lists it |
| b | a .md and a .csv chosen at once | count +2, both records with matching SHA-256; both chips, "3/20 files"; Project files lists both |
| c | a 500 MiB + 1 byte `File` built inside the page (500 blob references to one 1 MiB blob plus a 1 byte blob; nothing on disk) put into the input with a `DataTransfer` and a change event | the status line becomes exactly "Each file must be non-empty and no larger than 500 MB." (and was something else before); nothing stored; project record unchanged; the screen never says "Saving" or "Files saved." |
| after refusal | a valid file chosen next | stored (the chooser is not wedged); this also changes the status line, so the next refusal is not read from a stale one |
| c2 | the same size as a real sparse file on disk (NTFS sparse flag, 524,288,001 bytes long, 0 allocated) through the real chooser | same refusal words, nothing stored |
| d | a `.exe` through the real chooser (the browser's accept list is bypassed by the chooser stand-in; a person can pick "All files") | exactly "Choose PDF, PNG, JPEG, WebP, TXT, Markdown, CSV, JSON, DXF, IFC or SVG files."; nothing stored |
| f | a 1 x 1 PNG through "References & inspiration" > "Add reference images" (the second entry to the same input, library only) | stored; reference card shown; "Added to References. Choose Use in message when ready." |
| e | reload the page | the stored list (names, sizes, SHA-256) is identical to before the reload, 8 files, and "Project files - 8" lists every one; nothing refused was stored |
| always | probes on the input | the browser handed the app the right files at the change event (`lengthAtChange` 1, 2, 1, 21...); after the app's handler the live list was empty (`lengthAfterAppHandler` 0) and the value "" (so the reset still happens); hostile stand-in assistant provider received 0 requests; 0 browser errors |

### Results

| Run | desktop 1280x800 | tablet 834x1112 | Source |
|---|---|---|---|
| Baseline, exact pre-fix file | 23 of 44 red (the defect set) | the same 23 | file blob `b84a694d...` = tip |
| **Green, fixed code** | **44/44 PASS** | **44/44 PASS** | commit `dfd4b0547...`, `source.changes` empty |
| Expected red (original line put back) | 23 of 44 red, exactly the defect set | the same 23 | restored, blob `8ffcd7a2...` before and after |

The 23 checks that go red (both sizes, baseline and expected-red alike): `a-small-file-stored`, `-count-up-by-one`, `-bytes-match`, `-named-while-saving`, `-attached-chip`, `-in-project-files`; `b-two-files-both-stored`, `-both-attached`, `-in-project-files`; `c-oversized-in-page-refused-in-words`, `-never-says-saved`; `c2-oversized-sparse-chooser-refused-in-words`, `-never-says-saved`; `d-disallowed-type-refused-in-words`, `-never-says-saved`; `after-refusal-valid-file-stored`; `dup-same-file-twice-stored-twice`; `self-21-files-refused-in-words`; `self-cancel-then-valid-file-stored`; `f-reference-image-stored`, `-card-shown`; `e-reload-keeps-what-was-stored`, `e-reload-project-files-lists-them`.

The 21 that stay green in the broken build are the point of the defect: the broken build still says "Files saved." (`a-small-file-saved-message` passes), still resets the input, still hands nothing to the store, so "nothing stored" after a refusal passes only because nothing is ever stored. That is why every refusal check also requires the exact refusal sentence and that the status line was different before.

### Gates

| Gate | Result | Log |
|---|---|---|
| New test, before the fix | RED: 2 of 5 fail ("the chooser must copy the chosen files before it resets the input ..."; actual `names: []`, expected `["plan-notes.txt","rates.csv"]`; and "a live FileList handed over is emptied by the input reset") | `test-red-before-fix.log` |
| New test, with the fix | 5 of 5 pass | `test-green-after-fix.log` |
| `npx tsc --noEmit` | exit 0, no output (74 s) | `gate-tsc.log` (empty: no output) |
| `node scripts/run-src-tests.mjs` (full suite, 15 batches) | **5972 tests, 5971 pass, 0 fail, 1 skipped**, exit 0 | `gate-src-tests-summary.log` (batch totals filtered from the 600 KB full output; no failing line in it) |
| `node scripts/with-app-env.mjs vite build` | exit 0 | `gate-build.log` |
| `node scripts/proof-expiry.mjs --register` and `node scripts/proof-expiry.mjs` | **no ticked row expires**: 23 verified rows, 23 current, 0 expired; 65 ticked rows outside the pricing-rows package, 65 current, 0 expired; both exit 0, and the per-row status list is identical before and after my commit | `expiry-before-commit.log`, `expiry-after-commit.log`, `expiry-pricing-rows-after-commit.log` |

Expiry detail: only X-08 and X-12 mention `LiveAssistant` in the register at all. X-08 names `LiveAssistantVoice.tsx` (a different file). X-12's current pin (`f18496c0`) lists `proposalPreview.ts`, `rejectChange.ts`, `rejectionJournal.ts`, `useAssistantChat.ts` and `ConversationView.tsx`, not `LiveAssistant.tsx`; `src/studio/LiveAssistant.tsx` appears in that register line only inside an older "earlier code commit `779f13cb`" assessment. No row's pin or `rows.mjs` code list names `LiveAssistant.tsx` or the test file, so **no re-proof folders were needed**. 33 partial rows are "stale" both before and after (unrelated, they still say partial).

## What I read myself

Every capture below is from the FINAL runs (the files in this folder) and was opened and looked at. An earlier run of a previous revision of the harness (before the text-cleaning and ASCII guard were added; same journey, same layout) was read too and looked the same.

Green, desktop 1280x800, all 8:
- `runs/desktop-1280x800/01-a-small-file-chosen-and-stored.png`: status line "Files saved. Previews and selected pages are sent to the assistant; originals stay in Project files.", "Project files - 1", chip "Chooser-note-a.txt - 0.0 MB x", "1/20 files".
- `02-b-two-files-chosen-and-stored.png`: "Project files - 3", chips Chooser-note-a.txt and Chooser-two-a.md visible (the third is below the fold of the composer), "3/20 files", "Files saved."
- `03-c-oversized-in-page-refused.png`: "Each file must be non-empty and no larger than 500 MB." with "Project files - 3" and "3/20 files" unchanged.
- `04-c2-oversized-sparse-chooser-refused.png`: the same sentence, "Project files - 4", "4/20 files".
- `05-d-disallowed-type-refused.png`: "Choose PDF, PNG, JPEG, WebP, TXT, Markdown, CSV, JSON, DXF, IFC or SVG files.", "Project files - 4", "4/20 files".
- `06-self-21-files-refused.png`: "Choose up to 20 files per selection or message.", "Project files - 6", "6/20 files".
- `07-f-reference-image-chosen-and-stored.png`: "Project files - 8", the reference card "Chooser-reference.png" with its purpose select ("Inspiration") and "Use in message".
- `08-e-after-reload-project-files.png`: after the reload "Project files - 8" open, listing Chooser-reference.png, Chooser-mixed-ok.txt and Chooser-after-cancel.txt (the list scrolls; all 8 are in the evidence JSON), composer back to "Enter to send" (attached chips are session-only; the stored files remain and can be attached again with "Attach").

Green, tablet 834x1112, all 8 (the assistant is a small floating panel there): `01` (Files saved, "Project files - 1", chip, "1/20 files"), `02` (the message is clipped at its top edge but legible; "Project files - 3", "3/20 files"), `03`, `04` and `05` (the three refusal sentences in full, counters unchanged at 3/20, 4/20, 4/20), `06` (21 files refused, "6/20 files"), `07` (only a sliver of the reference card fits in the floating panel, so the capture is weak evidence for the card; the check reads the card from the page; "Project files - 8"), `08` (Project files - 8 listing).

The defect on screen (baseline = exact pre-fix file, red = original line put back): `runs-baseline/desktop-1280x800/01` and `06` and `runs-baseline/tablet-834x1112/03`: "Files saved." and nothing else, no "Project files", no chip, for a valid .txt, for 21 files and for the 500 MiB + 1 byte file. `runs-red/desktop-1280x800/02`, `runs-red/tablet-834x1112/01`, `05` and `08`: "Files saved." for a .txt, a .exe and two files, and after the reload no "Project files" at all.

Read in the evidence JSON (not only on screen): per step the stored list before and after (names, sizes, SHA-256), the status-line history in order, the status line before the step, the chips and counters, the input's value and file count, the probe at the change event, and whether the project record changed.

Captures also filed in the screenshot library with `node C:/repos/xray-coordination/shot-filer.mjs ... --row Z-09`: `runs` and `runs-red` with label `chooser`; the baseline captures with label `chooser-baseline` (copied through a folder named `runs-red-baseline` so the filer tags them "red": its rule tags only paths containing `runs-red` as red, and these show the defect). Byte-identical captures were skipped by the filer.

## What I relied on

- The app's own code at `52c69cbf4` plus the one-line fix, in a real browser; Playwright's real file chooser interception for every on-disk file; a `DataTransfer` assigned to the input plus a change event for the page-generated 500 MiB + 1 byte `File`.
- The shared proof libraries `proof/growth/2026-10-27-lifecycle-lib/lib.mjs` and `proof/growth/2026-10-27-assistant-boundaries/browser/lib.mjs`, unchanged (page boot, evidence writer, the stand-in provider and `openAssistant`).
- The Z-09 package's account of the defect, read from commit `d208c210a` (it is on `feature/proof-z09-1104`, not on this branch); I reproduced the defect myself first and measured the mechanism with a probe on the input (the list had the right files at the change event and was empty after the app's handler, at both sizes, for a real chooser selection, a 21-file selection and an in-page `DataTransfer`).
- `git hash-object` blob equality and `git status --porcelain -- src` for the restores.

## Limits

- Chromium only (headless 151.0.7922.34). Not run in Firefox or Safari. Whether their `FileList` is emptied by a value reset is not measured here; the fix (an array copy made before the reset) does not depend on it.
- The operating-system file dialog itself and its "accept" filter are not exercised: Playwright intercepts the chooser and answers it. The "cancel" self-walk is a chooser that was opened and never answered, not a click on an OS Cancel button. The `.exe` was chosen through the stand-in; in a real dialog a person can reach it with "All files".
- The 500 MiB + 1 byte `File` in step c is a page-generated blob-reference file put into the input, not an operating-system file; step c2 is a real on-disk sparse file through the real chooser but a sparse one.
- Development server (`vite dev`) only; the production build was built (gate) but not browsed. Desktop 1280x800 and tablet 834x1112 only, no phone size.
- The test in `LiveAssistant.assets.scope.test.ts` compiles the input's real `onChange` out of the source text and runs it against a fake Chromium-style live list; it does not run a browser (the browser journey does). It is by construction tied to there being exactly one input labelled "Attach files to assistant" with an `onChange`; if that moves, the test fails loudly rather than passing silently.
- I did not run the Z-09 harness (`z09-limits.mjs`, on `feature/proof-z09-1104`) against the fixed tree. It was written to stop recording the defect once the chooser works; re-running it after the merge is the chief's call.
- Jev review is pending and no approval is claimed. No production, native or customer-data claim.

## Self-walk

All measured in the final green run at both sizes (evidence `found[...]`).

- **Empty selection**: the chooser answered with no file. The browser still fired a change event (0 files); nothing stored, status line unchanged, the input not disabled, no error.
- **Cancel the chooser**: the chooser was opened and left unanswered: no change event, nothing stored, status line unchanged, and the next chooser then stored its file normally (`self-cancel-then-valid-file-stored`).
- **21 files at once**: refused in words, "Choose up to 20 files per selection or message."; the browser handed over all 21 (`lengthAtChange` 21); nothing stored; counters unchanged. (Without the fix it said "Files saved.")
- **Duplicate names**: the same .txt chosen twice is stored twice: two records with the same name and SHA-256 and different ids, the first not replaced. That is the app's existing behaviour (the drop route does the same); not changed here.
- **Huge**: 500 MiB + 1 byte, in the page and as a real sparse file, refused in the 500 MB words with nothing stored and the project record unchanged.
- **Reload**: after all steps the page was reloaded; the stored list (8 files) was identical and Project files listed all 8.
- **Good file and bad file in one selection** (recorded, not judged): [Chooser-mixed-ok.txt, Chooser-program.exe]. The good file was stored (it appears in Project files) but was not attached (the counter stayed at 6/20) and the status line said only the type sentence. See "Other observations".

## Other observations (not fixed)

1. A selection that mixes a valid file and a refused one stores the files before the refused one and then stops: the valid file is saved to Project files but is not attached to the message, and the only words shown are the refusal of the other file. Nobody is told the first file was saved. The refused file itself is never partly written. This is the loop in `attachImages` (`validateAssistantFile` throws before `updateAttachmentSession` runs); it was invisible while the chooser lost every file. Whether it matters for "no partial writes" is the chief's call.
2. After a reload the attached chips are gone while the files stay in Project files (the attachment session is in memory). Existing design, noted because the chooser now actually stores files.
3. In the screenshot library the Z-09 worker's `17-assistant-file-chooser-says-saved` captures are filed with a `-green-` tag although they show the defect. Not touched.

## Proposed register wording (Z-09; I did not edit the register)

The chooser route to the assistant's 500 MB limit is now demonstrated, not just the drop route. Suggested text for the Z-09 update: "Assistant file chooser fixed at `dfd4b0547` (the change handler copied no files before resetting the input, so every chosen file was lost behind 'Files saved.'). In a real browser at desktop 1280x800 and tablet 834x1112, a file chosen with the real file chooser is stored with the SHA-256 of its bytes, two at once are both stored, a 500 MiB + 1 byte file (in the page, and as a sparse file on disk) is refused in the 500 MB words with nothing stored, a disallowed type and 21 files are refused in words, the reference-image entry stores, and a reload keeps what was stored; 44 checks at each size, and the same journey is red on 23 checks at both sizes with the one original line put back. Unit test in `LiveAssistant.assets.scope.test.ts` red then green."

That removes the "assistant's file chooser loses every file" boundary from Z-09. Z-09's other remaining boundaries stay as its README listed them (a real full disk and out-of-memory cannot be simulated in the web build; XLSX worksheet, row and column limits; a real IndexedDB fill), and observation 1 above is new and open. Whether the WHOLE acceptance sentence is demonstrated is for the chief to judge with the Z-09 package; this package closes the one defect that made it false for the chooser route.

Pin: Code commit `dfd4b05472be5c647d6b6dcc7b12823178461652`. Code: `src/studio/LiveAssistant.tsx`; `src/studio/LiveAssistant.assets.scope.test.ts`; `src/studio/assistant/attachmentFiles.ts`; `src/studio/assistant/AssistantFiles.tsx`; `src/studio/projectActivity.ts`. Re-proof: proof/growth/2026-11-04-assistant-chooser-fix/README.md.
