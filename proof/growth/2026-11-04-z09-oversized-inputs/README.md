# Z-09 Performance and resource limits: oversized XLSX, design backup and assistant attachment (wk-z09, 2026-11-04)

Requirement: **Z-09 Performance and resource limits** - "Oversized files fail safely without freezing or partial writes."

Earlier proof this builds on: `proof/growth/2026-10-22-z09-resource-limits/` (a 101 MiB PDF, the design with browser storage full) and `proof/growth/2026-10-29-z09-oversized-inputs/README.md` (101 MiB SVG and DXF, a photo, a CSV price sheet, a 201 MiB backup, a full drawing and photo store). That README listed what it did not run: an oversized XLSX price workbook, the design backup (8 MB limit) and assistant attachments (500 MB limit). This package runs those three on the current integration tip.

No application source was changed. `git status --porcelain -- src` was empty before the green run, after it and after every expected-red run; the only edits to `src/**` were the five named temporary breaks below, each restored from the bytes read first and compared by git blob hash.

**One real defect was found and is NOT fixed** (section "Defect found"): the assistant's file chooser silently loses every file it is given and says "Files saved." The assistant's drop target works and refuses the oversized file in words, so the 500 MB limit itself is proven; the chooser route to it is not.

## What I ran

My own clone `C:/repos/xray-engine-w-quality`, branch `feature/proof-z09-1104` from the integration tip `e2de7e4386cdd7f14cbc4d70ecb681ff556b5a80`. Dev server `vite dev` on 127.0.0.1:8122 started from that clone (PID 44272, stopped at the end after an identity check). Headless Chromium 151.0.7922.34 driven by Playwright, a fresh profile per run, desktop 1280x800 and tablet 834x1112, real clicks and the real file choosers. TEMP and TMP inside the clone. Every file is invented by the harness in a temporary folder and deleted afterwards.

1. **Baseline** (unchanged earlier harness): `browser/z09-oversized-inputs.mjs` is a byte-for-byte copy (`cmp` identical) of `proof/growth/2026-10-29-z09-oversized-inputs/browser/z09-oversized-inputs.mjs`. Run once at `e2de7e438`: **PASS**, 2 viewports, 12 captures, 0 browser errors, `source.changes` empty (`browser/z09-oversized-inputs.json`, log `baseline-run.log`, captures `runs/*/01-*` to `06-*`).
2. **New journey**: `browser/z09-limits.mjs` (files made by `browser/z09-files.mjs`). Each check reads page text or stored state, not only a screenshot; a failed check is recorded and the journey continues.
   - **XLSX** (Estimate > Import price sheet, the real file input). Real workbooks (one sheet "Prices", three rows) plus one padding part, so a build without the limit under test accepts them and shows the worksheet picker.
     - Zip bomb, honest ZIP directory: 67,295 bytes compressed, 67,108,864 (64 MiB) expanded.
     - Zip bomb, LYING directory: the same file, but the central directory claims the padding part is 1000 bytes, so only the bytes actually streamed out of the inflater can catch it.
     - Expansion boundary: expanded exactly 20 MiB (22,267 bytes compressed) is accepted; expanded 20 MiB + 1 byte is refused.
     - Size boundary: exactly 2 MiB (2,097,152 bytes) is accepted; 2 MiB + 1 byte (2,097,153) is refused.
     - Self-walk: a zero-byte .xlsx, and the 64 MiB bomb chosen a second time.
   - **Design backup** (Design > Architectural workspace > Load demonstration, then Restore, the real file chooser). A real backup downloaded from the app with the Backup button, renamed "Z09 incoming backup", then padded with white space (valid JSON) to exactly 8 MiB (8,388,608) and to 8 MiB + 1 byte (8,388,609).
   - **Assistant attachment** (500 MB limit). A hostile stand-in provider (the `installProvider` fixture of the assistant-boundary proofs, answering 502 with hostile text) sits behind the assistant route and must never be called. The oversized File exists only inside the page: 500 MiB + 1 byte (524,288,001) made of 500 references to one 1 MiB blob plus a 1-byte blob, so no 500 MB is ever written to disk. It is DROPPED on the assistant panel (a `drop` event with a `DataTransfer`), because the chooser route loses files (see Defect). The chooser route was also driven with a real file chooser and a sparse file (NTFS sparse flag, 0 bytes allocated, 524,288,001 bytes long).
3. **Green** (`node z09-limits.mjs http://127.0.0.1:8122/`): `browser/z09-limits.json`, **PASS, 57/57 checks at each size (114)**, 18 captures in `runs/*/10-*` to `18-*`, 0 browser errors, `source.commit` `e2de7e4386cdd7f14cbc4d70ecb681ff556b5a80`, `source.changes` empty.
4. **Expected red**, five named breaks (`--expect-red=<name>`). The harness applies the break, waits until the dev server serves the broken module, runs both sizes, requires EXACTLY the named checks to fail at both sizes, restores the file, waits until the server serves the original, and compares git blob hashes. Evidence: `browser/z09-limits-red-<name>.json` (field `redVerdict`), captures `runs-red/<name>/`.

| Break | The one deliberate change | Layers it passes through | Checks that must go red (both sizes) |
|---|---|---|---|
| `expansion-limit` | `priceWorkbook.ts`: `WORKBOOK_EXPANDED_LIMIT` 20 MiB to 1 GiB | one constant feeds the ZIP-directory check AND the streamed-output check; a third check (size and CRC per entry) speaks different words | `xlsx-bomb-64mib-refused`, `-words`; `xlsx-bomb-limit-plus-one-refused`, `-words`; `xlsx-bomb-lying-directory-words` |
| `size-limit` | `priceBooks.ts`: `PRICE_CSV_LIMIT` 2 MiB to 64 MiB | one constant feeds the panel's check (`PriceBookPanel.tsx`), the reader's check (`priceWorkbook.ts`) and the stored record's schema | `xlsx-size-limit-plus-one-refused`, `-words` |
| `size-limit-panel-only` | `PriceBookPanel.tsx`: the panel's size check removed, nothing else | shows the layers are separate: the reader behind it still refuses | `xlsx-size-limit-plus-one-words` only |
| `backup-8mb` | `ArchitectWorkspace.tsx`: 8 MiB to 64 MiB | one check | `backup-over-limit-words`, `backup-over-limit-no-review-screen` |
| `attachment-500mb` | `attachmentFiles.ts`: `MAX_ASSISTANT_FILE_BYTES` 500 MiB to 4 GiB | one constant feeds `validateAssistantFile` in the attach handler and again inside `storeAssistantFile` | `assistant-over-limit-words`, `assistant-over-limit-nothing-stored`, `assistant-boundary-limit-plus-one-throws` |

### Results

| Run | desktop 1280x800 | tablet 834x1112 | Browser errors | Source after |
|---|---|---|---|---|
| Baseline (unchanged earlier harness) | PASS | PASS | 0 | clean |
| **Green** `browser/z09-limits.json` | **PASS 57/57** | **PASS 57/57** | 0 | `source.changes` empty before; `git status -- src` empty after |
| Red `expansion-limit` | 35/40 (the 5 listed) | 35/40 (same 5) | 0 | restored, blob `12d17018...` before and after |
| Red `size-limit` | 38/40 (the 2 listed) | 38/40 (same 2) | 0 | restored, blob `1bf68e1f...` before and after |
| Red `size-limit-panel-only` | 39/40 (the 1 listed) | 39/40 (same 1) | 0 | restored, blob `fa80973d...` before and after |
| Red `backup-8mb` | 38/40 (the 2 listed) | 38/40 (same 2) | 0 | restored, blob `1fd16ae7...` before and after |
| Red `attachment-500mb` | 37/40 (the 3 listed) | 37/40 (same 3) | 0 | restored, blob `4804b702...` before and after |

What the red runs showed on screen and in the stored data:

- `expansion-limit`: the 64 MiB-expanded bomb (67,295 bytes) and the 20 MiB + 1 byte workbook were ACCEPTED (worksheet picker shown, `data-price-import-state="choose-sheet"`). The lying-directory bomb was still refused, by the third layer, in different words: "Workbook ZIP entry failed its size or checksum check." So for a lying directory there are three independent refusals (directory total, streamed total, per-entry size and CRC); removing the first two leaves the third, and the check on the plain-words sentence goes red.
- `size-limit`: the 2 MiB + 1 byte workbook was accepted and its worksheet picker shown.
- `size-limit-panel-only`: with only the panel's check removed, the 2 MiB + 1 byte workbook was still refused, by the reader, as "Choose a non-empty XLSX file up to 2 MB." (the panel's sentence reads "CSV or XLSX"). The file-refused check stayed green; only the words check went red. That is the masking the brief warned about, shown rather than assumed.
- `backup-8mb`: the 8 MiB + 1 byte backup reached the "Review the design backup before replacing the current design." screen at both sizes. The harness pressed "Cancel change", so nothing was replaced and the store-unchanged checks stayed green.
- `attachment-500mb`: the 500 MiB + 1 byte file went past the limit. On the desktop run it was captured mid-save ("Saving Z09-oversized-attachment.txt - 54%"); on the tablet run it finished and the panel lists "Z09-oversized-attachment.txt - 500.0 MB" with "Project files - 2". The harness waited for the save to finish before reading the stored list (a build without the limit stored a 500 MiB file in the throwaway browser profile, discarded with it).

## What I read myself

Every capture I rely on, opened and looked at. Green (final run, both sizes):

- `runs/desktop-1280x800/10-xlsx-zip-bomb-refused.png` and `runs/tablet-834x1112/10-...`: Estimate > Price books > Import price sheet; the notice reads exactly "Workbook expands beyond the 20 MB reading limit. Export only the supplier sheet you need."; no file name or worksheet picker is shown. (The second notice on the tablet capture, "Firecrawl: Supplier research provider not configured...", is a different panel's line and unrelated.)
- `11-xlsx-lying-directory-bomb-refused.png` (both sizes): the same sentence for the lying-directory bomb. It looks the same as 10 because the screen shows only the sentence; which file was chosen is in the evidence JSON (`found.xlsx["xlsx-bomb-lying-directory"]`).
- `12-xlsx-over-2mib-refused.png` (both sizes): "Choose a non-empty CSV or XLSX file up to 2 MB." for the 2,097,153 byte workbook.
- `13-xlsx-exactly-2mib-accepted.png` (both sizes): "Z09-exactly-2MiB.xlsx - 2,097,152 bytes" with the "Workbook worksheet" picker ("Choose a worksheet"; the options list "Prices", read from the page in the evidence).
- `18-xlsx-empty-file-refused.png` (both sizes): the zero-byte workbook gets the same 2 MB sentence.
- `14-design-backup-over-8mb-refused.png` (both sizes): Design > Architectural workspace; a red banner "Design backup exceeds 8 MB." with a dismiss button; the design is still "Courtyard studio / demonstration"; no review screen.
- `15-design-backup-exactly-8mb-reaches-review.png` (both sizes): the 8,388,608 byte backup passes the size check and reaches "Review design change": Backup to restore "Z09 incoming backup | revision 2", Current design to be replaced "Courtyard studio / demonstration | revision 2", with "Cancel change" and "Confirm design change". It was cancelled.
- `16-assistant-over-500mb-refused.png` (both sizes): the assistant panel shows "Each file must be non-empty and no larger than 500 MB." above the composer; the earlier small dropped file is the only attachment ("1/20 files", "Project files 1").
- `17-assistant-file-chooser-says-saved.png` (both sizes): after a small valid file is chosen through the real file chooser, the panel says "Files saved. Previews and selected pages are sent to the assistant; originals stay in Project files." while "Project files 1" and "1/20 files" are unchanged: the defect, as a person sees it.

Red captures read (both sizes): `runs-red/expansion-limit/*/10-...` (desktop: the bomb accepted, worksheet picker, "Z09-zip-bomb-64MiB.xlsx - 67,295 bytes") and `*/11-...` (tablet: lying directory refused as "Workbook ZIP entry failed its size or checksum check."); `runs-red/size-limit/*/12-...` (the 2 MiB + 1 byte file accepted, picker shown); `runs-red/size-limit-panel-only/*/12-...` ("Choose a non-empty XLSX file up to 2 MB."); `runs-red/backup-8mb/*/14-...` (the review screen for the 8 MiB + 1 byte backup); `runs-red/attachment-500mb/*/16-...` (mid-save 54% on desktop; "500.0 MB" attached on tablet). The other red captures were produced by the same journey and not all opened; the verdicts come from the JSON checks.

Read in the evidence JSON (not only on screen): the refusal sentences and timings of every case, `data-price-import-state`, the stored project and price-book records before and after, the stored design bytes before and after, the stored assistant file list (names and sizes), the provider request count (0) and every request body size (none).

## What I relied on

- The app's own code (src at `e2de7e438`) in a real browser; Playwright's real file chooser for XLSX, backup and the chooser-route defect; a `drop` event with a `DataTransfer` for the page-generated 500 MiB + 1 byte File.
- `fflate` (already in `node_modules`, used by the app itself) to build the invented workbooks in node; the same files were first run through the app's own `readPriceWorkbook` in node as a sanity check (at limit accepted, +1 refused, lying directory refused, exactly 2 MiB accepted, 2 MiB + 1 refused).
- The shared proof libraries `proof/growth/2026-10-27-lifecycle-lib/lib.mjs` and `proof/growth/2026-10-27-assistant-boundaries/browser/lib.mjs`, unchanged.
- The browser's long-task observer (tasks over 50 ms), checked in every viewport run by blocking the page for 130 ms on purpose and requiring it to be reported (it was: 130 ms at both sizes).
- Responsiveness measured as a real click on a main tab ("Takeoff") until that tab reports `aria-current="page"`, straight after each refusal.
- `git hash-object` blob equality and `git status --porcelain -- src` for the restore.

Measured, green run, both sizes:

- Refusal appeared within 36 to 350 ms of choosing the file for every refused XLSX (the at-limit workbooks that are accepted take 405 to 806 ms to read in the worker). The backup and attachment refusals were on screen when the next read ran (the harness waits for the text, up to 15 s and 10 s respectively; it records no time for them).
- A tab click straight afterwards answered in 62 to 203 ms (limit 1000 ms) at every step, desktop and tablet.
- Longest main-thread task seen by the observer during any refusal: 75 ms on desktop, 54 ms on tablet (both under 100 ms). The XLSX bombs are inflated in a worker, so the page never held them.
- No request to the assistant provider (0), and no request body over 1 MiB, in either run.

## Defect found (not fixed, per the brief)

**The assistant's file chooser loses every file and says "Files saved."**

- File and lines: `src/studio/LiveAssistant.tsx` lines 832-833, the `onChange` of the `Attach files to assistant` input: `void attachImages(event.target.files, uploadKind.current, uploadLibrary.current); event.target.value = "";`. `attachImages` (lines 606-613) reads `Array.from(files)` inside `await withProjectActivity(async () => {...})`, and `src/studio/projectActivity.ts` lines 90-92 `await holdWebLock("shared")` BEFORE it calls the action. So the loop runs after the handler has returned and after `event.target.value = ""` emptied the FileList it was handed (Chromium empties the FileList object when the input's value is reset; probed in the page: the list had length 1 at the change event and 0 one microtask later).
- Input: any file chosen through "Add to assistant" > "Upload files - up to 500 MB each" with the real file chooser: a valid 53-byte .txt, and a sparse 524,288,001-byte file.
- Output (both sizes, both files): the panel says "Files saved. Previews and selected pages are sent to the assistant; originals stay in Project files."; the project's assistant file count is 1 before and 1 after; nothing is attached. For the oversized file the person is not told it is too large; for the small file the person is told it was saved when it was not.
- The drop path (`onDrop`, `event.dataTransfer.files`, not emptied) works: the small file is stored, and the 500 MiB + 1 byte file is refused with "Each file must be non-empty and no larger than 500 MB." and nothing stored.
- `git log -S` points at `865f69a23` (attachImages wrapped in withProjectActivity) and `35f52718c` (the lock awaited before the action) as where the pieces arrived. I did not bisect further.
- Chromium only (headless 151). Not checked in Firefox or Safari. Not fixed; the evidence is in `browser/z09-limits.json` under `defects` (one entry per size) and `runs/*/17-*`. The harness is written to record the defect only while it is present and to keep passing once it is fixed, so the same harness should re-prove the chooser route after a fix (not tried, since nothing was fixed).

## Limits

- A real full disk and an out-of-memory condition were not simulated and cannot be in the web build: the browser owns storage quota and memory, and the app can only react to what the browser reports (a `QuotaExceededError`, a failed worker). The reaction to a full store is covered elsewhere in this row (injected `QuotaExceededError`, `proof/growth/2026-10-29-z09-oversized-inputs/README.md`) and in B-13 and Q-12; this package adds nothing to it. No native, production or customer-data claim.
- The 500 MiB + 1 byte File is a page-generated File (blob references), dropped with a synthetic `drop` event, not a real operating-system drag. The chooser route was run with a real chooser and a sparse file but, because of the defect, it never reaches the limit.
- The design backup was padded with white space so that it is valid at exactly 8 MiB; a real 8 MiB backup full of data would meet the same size check, which runs before any parsing.
- Only the limits named here were run: XLSX compressed size (2 MB) and expanded size (20 MB), the design backup (8 MB), the assistant file size (500 MB). Not run: the XLSX worksheet, row and column limits (50 sheets, 5,100 rows, 40 columns), 20 files per selection, the assistant CSV price import tool, drawings or photos near their limits with real content, IndexedDB filled for real.
- Responsiveness is a timed click plus a long-task observer, not a frame-time trace.
- Headless Chromium against the development server at desktop 1280x800 and tablet 834x1112 only (the brief's sizes); no phone-size run, no production build.
- Jev review is pending and no approval is claimed.

## Self-walk

- **Empty**: a zero-byte .xlsx is refused with the 2 MB sentence, no file shown, project unchanged (desktop and tablet capture 18). A zero-byte attachment was checked at the validator only (`validateAssistantFile({size: 0})` refuses with the 500 MB sentence), not through the screen.
- **Duplicate**: the same 64 MiB bomb chosen a second time is refused again with the same words and the project unchanged. The 20 MiB boundary file and the 2 MiB boundary file were each chosen once; the file input resets after every choice, so choosing the same file again fires again.
- **Huge**: the 64 MiB-expanded bomb (honest and lying), the 500 MiB + 1 byte attachment, the 8 MiB + 1 byte backup and the 2 MiB + 1 byte workbook are the huge cases; the boundary pairs (20 MiB, 2 MiB, 8 MiB accepted; one byte more refused; the validator at exactly 500 MiB accepted and 500 MiB + 1 refused) show each limit sits exactly where the words say it does.
- **Reload**: after all steps the page was reloaded; the project record, the price books, the stored design and the assistant file list (two small files, no 500 MiB file) were byte-identical to before the reload, and a tab click answered in 71 ms (desktop) and 62 ms (tablet).

## Proposed register wording

Z-09 stays **partial**; the whole acceptance sentence is NOT demonstrated, for two reasons.

Closed by this package (proof only, no code change):
- In a real browser at desktop and tablet, an XLSX that is under 2 MB compressed and 64 MiB expanded was refused in plain words ("Workbook expands beyond the 20 MB reading limit. Export only the supplier sheet you need."), whether its ZIP directory told the truth or lied about the size; expanded exactly 20 MiB was accepted and 20 MiB + 1 byte refused; an XLSX of exactly 2 MiB was accepted and 2 MiB + 1 byte refused ("Choose a non-empty CSV or XLSX file up to 2 MB."); an empty .xlsx was refused.
- A design backup of exactly 8 MiB reached the review screen (cancelled) and 8 MiB + 1 byte was refused ("Design backup exceeds 8 MB.") with no review screen and the stored design byte-identical.
- A 500 MiB + 1 byte attachment dropped on the assistant was refused ("Each file must be non-empty and no larger than 500 MB.") with nothing stored, no request to the provider, and a small file dropped afterwards stored normally.
- In every case the project, price books and stored design were unchanged, a tab click straight afterwards answered within 0.21 s, the longest task seen was 75 ms, and after a reload everything stored was as before.
- Each limit was shown to be the thing that stops the file by raising it (five named breaks, exactly the named checks red at both sizes, source restored byte for byte).

Remaining boundary:
- **The assistant's file chooser loses every file and reports "Files saved."** (defect above): an oversized file chosen that way is not refused in words, and a valid file is reported saved when it was not. Nothing is written and nothing freezes, so it fails safely, but the words are false. The row should not read as fully proved until this is fixed and the chooser route re-run (the harness already drives it).
- A real full disk and out-of-memory are out of scope for the web build (see Limits); the XLSX worksheet, row and column limits, the 20-files limit and a real IndexedDB fill were not run here.

Pin: Code commit `e2de7e4386cdd7f14cbc4d70ecb681ff556b5a80`. Code: `src/studio/documents.ts`; `src/studio/architect/ArchitectWorkspace.tsx`; `src/studio/architect/persistence.ts`; `src/studio/persistence/adversarialStores.test.ts`; `src/studio/architect/authoredSheetSet.test.ts`; `src/studio/pricing/priceWorkbook.ts`; `src/studio/pricing/priceBooks.ts`; `src/studio/pricing/PriceBookPanel.tsx`; `src/studio/pricing/priceWorkbookClient.ts`; `src/studio/assistant/attachmentFiles.ts`; `src/studio/LiveAssistant.tsx`; `src/studio/projectActivity.ts`. Re-proof: proof/growth/2026-11-04-z09-oversized-inputs/README.md.
