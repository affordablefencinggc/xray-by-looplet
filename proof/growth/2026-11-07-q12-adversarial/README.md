# Q-12 Regression and adversarial tests: hostile drawings, cancels with whole-storage hashes, a stale project library (wk-b12, 2026-11-07)

Requirement: **Q-12 Regression and adversarial tests** - "Malformed files, cancellations and stale edits preserve data."

Branch `feature/proof-u09-q12-1107` in my own clone `C:\repos\xray-engine-w-reprove`, started from integration `e44a114b6` (wave 100, merged first, no rebase). Proof only: no source file is changed or committed (each expected-red break is an in-place edit, restored byte for byte, never committed). The register is not edited; proposed wording is at the end. Synthetic fixtures only (an invented SVG with a script in it, invented hostile DXF, PDF and SVG files of 6 to 470 bytes, an invented studio layout). Development server (port 8128) and headless Chromium 151 only, a fresh browser context per case; desktop 1280x800 and tablet 834x1112 with real clicks and the real file chooser; 390x844 and 820x1180 as look-only. No production, native or hardware claim. Jev review is pending and nothing here is an approval.

## Result in one paragraph

Earlier packages measured most of this row; this one adds the three parts they did not: (A) hostile but parseable DRAWINGS through the Drawings import in a real browser, (B) the SHA-256 of every IndexedDB and localStorage record around a cancel of a RUNNING operation, and (C) a STALE project library list. At 1280x800 and 834x1112, 119 of 119 checks pass per size with 0 browser errors, 4 recorded gaps per size and 10 observations. Of the 10 files (6 hostile, 1 control, 3 that are only a signature), none ran a script, none made an outside request, every one left the first stored drawing stored with the same SHA-256, the project opened after a reload and the page still answered; 3 were refused in words with nothing written (an SVG with a DOCTYPE entity, a PDF with no pages, the control) and 7 were accepted and stored as drawings (the SVG with a script, an SVG of size 1e308, a DXF with 1e308 coordinates, a truncated DXF and the three signature-only files). The 119 checks are 86 for the hostile files, 11 for the two cancels and 22 for the stale list. Cancelling the AI layout and stopping the assistant while they run wrote nothing outside the assistant's own stores and left the design byte for byte the same, also after the late reply. A stale project library list refuses Move to bin, Confirm archive and Open in words and writes nothing (the registry text is exactly what the other window left); after Refresh the same Move to bin works and the other window's rename survives. Two expected-red runs fail only the checks I wrote down, at both sizes (the first attempt of one did not compile and is kept). The row is NOT demonstrated for every store, every file path or every stale edit (see What I could not verify).

## Where each word of the row stands (and what is cited, not repeated)

| Words | Measured elsewhere (cited, not repeated) | Measured here | Not measured |
|---|---|---|---|
| "Malformed files" | `proof/growth/2026-10-27-storage-proof/README.md` (w-storage): hostile bytes seeded into 14 localStorage stores and the IndexedDB stores, both sizes, plus `src/studio/persistence/adversarialStores.test.ts`, `adversarialIndexedDb.test.ts`, `adversarialCancelFiles.test.ts` (units, with a census of every file chooser and every cancellable operation); `proof/growth/2026-11-06-i13-i14/README.md` (wk-i13): 63 browser cases over 28 of 31 import paths, SHA-256 of every record around invalid and cancelled imports; Z-09 packages `2026-10-22-z09-resource-limits`, `2026-10-29-z09-oversized-inputs`, `2026-11-05-z09-rest-of-limits`: files at and over their limits, a text file named .png and the like | six hostile DRAWINGS (SVG with script, DOCTYPE entity and non-finite size; DXF with absurd numbers and truncated; PDF with no pages), one control and three signature-only files, through the Drawings import | the Design CAD import (I-13 covered it); DWG with a real body; any file over a size limit (Z-09); a hostile file reaching the 3D, measurement or export code after it is accepted |
| "cancellations" | `proof/growth/2026-10-22-u08-cancel-and-progress/` (U-08): AI layout Cancel and assistant Stop, sentences, design byte-identical, late reply discarded; I-13 for import review Cancel and Escape | U-08 re-run unchanged (below); the same two cancels with the SHA-256 of every record before, after the cancel and after the late reply | cancel of the material scan, the AI material review, a price-sheet import (it stores nothing until Save) and any export; an assistant edit tool running when Stop is pressed (needs a seam, named in the storage-proof limits) |
| "stale edits" | B-12 packages (`2026-10-22-b12-concurrent-edit-protection`, `2026-11-04-b12-two-window-modules`, `2026-11-05-b12-model-stores-fix`, `2026-11-06-b12-remaining-stores`, `2026-11-06-b12-reprove-R-12`): the project record's lease and compare-and-swap, 16 plus 5 module stores walked with two windows, a stale writer refused and the newer bytes left as they were | the PROJECT LIBRARY list (Open, Move to bin, Confirm archive) when the registry changed under it | the other window is not a second real window: the harness writes the other window's change through the app's own registry module (the other window has no controls to click here, see B-12); Duplicate, Restore, Delete permanently and Purge on a stale list; a stale Backups dialog |
| "preserve data" | all of the above | every check below compares stored bytes, not screen text | data held outside the browser (a real disk, a native build) |

## Unchanged harness first

`browser/u08-cancel-and-progress.mjs` is a byte-for-byte copy (`cmp` identical) of `proof/growth/2026-10-22-u08-cancel-and-progress/browser/u08-cancel-and-progress.mjs`. Run once on the tip: **PASS**, 2 checks per size ("AI layout: busy status + Cancel; cancel message in words; design byte-identical; late reply discarded" and "Live assistant: Stop button while pending; stopped message; late reply discarded; Send back"), 8 captures, the `checks` section equal to the 2026-10-22 run's. Class: unchanged, still holds. Result in `browser/u08-cancel-and-progress.json`.

## The journey (`browser/q12-journey.mjs`, result `browser/q12-journey.json`)

Storage is measured with the Z-09 and I-13 technique (`browser/storage-lib.mjs`, a verbatim copy of `proof/growth/2026-11-06-i13-i14/browser/lib.mjs`). UI-memory keys are left out of every diff. Statuses: check = must hold; GAP = a deficiency recorded and never counted as a pass; observation = a recorded fact. First full run (`browser/q12-journey-run1-FAIL-two-stale-open-expectations.json`, 88 checks per size, 86 pass): the two failures were my expectations for a stale Open (the sentence is plain but names an internal id and does not say what to do, which I had required as a refusal word, and a refused Open adds a line to the app's recovery journal, which I had counted as a write). I split the checks (in words / says what to do, a GAP / journal line, an observation) and replaced my first signature-only DXF fixture (six bytes `0 EOF`, which `documents.ts detectKind` does not recognise, so it was refused) with the three inputs `detectKind` does accept. Final run on the committed harness at `1ca0258bf`, source tree clean: **PASS, 119 of 119 checks per size, 4 gaps, 10 observations, 0 browser errors.**

### A. Hostile drawings (each in a fresh context; a good drawing is stored first)

Per file the journey checks: it has an outcome; no script ran (`window.__xrayPwned` unset), also after a reload and a visit to every main screen with the file stored; no request went to the invalid host named in the fixture; the first drawing is still stored with the same SHA-256; the page still answers; no uncaught error; the project opens after a reload with the first drawing. A refusal must also be in words (no schema or exception text) and write nothing (the SHA-256 of every record unchanged).

| File (bytes) | Outcome | What the person reads / sees |
|---|---|---|
| SVG with a script element, onload, an embedded page with an onerror image and an external image (470) | accepted, stored as a drawing | the sheet opens and draws the rectangle; a small broken-image icon sits at the top-left corner (consistent with the fixture's `foreignObject` image whose source is `x`; I did not isolate it) |
| SVG with a DOCTYPE and an internal entity (246) | refused | "No plans were imported. 1 selected file needs attention: entity.svg: entity.svg has a .svg extension but has unrecognised file contents. Export it again in the correct format."; nothing written |
| SVG of size 1e308 with a non-finite view box (131) | accepted, stored | not captured (the page answered, the project reloaded) |
| DXF with coordinates 1e308, -1e308 and NaN (130) | accepted, stored | not captured |
| DXF cut off in the middle of an entity (51) | accepted, stored | not captured |
| PDF with a catalogue and a trailer and no pages (77) | refused | "... no-pages.pdf: The PDF page tree is compressed or missing, so its actual page count cannot be verified in the browser."; nothing written. The words are plain; the reason they give is not the true one (the file has no pages) |
| control: six bytes that end a DXF (`0 EOF`) (6) | refused | "... has a .dxf extension but has unrecognised file contents. Export it again in the correct format."; nothing written |
| signature-only: DWG `AC1018` (6), DXF `0 SECTION` (10), SVG `<svg/>` (6) | accepted, stored (GAP, owner question 2 of 2026-10-28 re-measured) | for the DXF the sheet shows "Plan preview unavailable. No supported LINE, LWPOLYLINE or POLYLINE geometry was found in this ASCII DXF." |

### B. Cancel while running, whole-storage hashes

With a slow stub for `/api/architect-ai` and the assistant provider (4 s delay, as the U-08 harness does) and a demonstration design loaded.

- AI layout: Generate, then Cancel at once. The alert reads "AI layout cancelled. Your design is unchanged." (no "abort" text); the proposal preview never appears after the late reply; the SHA-256 of every record is the same before, after the cancel and after the late reply; the architectural design record is byte for byte the same.
- Live assistant: send a message, press Stop. The panel reads "Assistant stopped. Completed tool actions remain in the project; review the activity below before retrying."; the late reply never appears; only the assistant's own stores changed at Stop (assistant context entries, chat history, governed-work events, listed as an observation) and none of the project's own records; the design is byte for byte the same; nothing changes after the late reply.

### C. Stale project library (fresh context, project 1 named "Stale subject", a second project opened so project 1 is a row)

The code first (read before the harness was written): every write takes the registry text the list was read from and refuses if the stored text differs at all ("The project library changed. Refresh it before trying again."); then checks the entry is listed and not already binned; and compares again at write time. So each scenario is refused by the first guard.

| Scenario (what the other window did) | Pressed | Sentence | Wrote nothing | Notes |
|---|---|---|---|---|
| deleted the project and its record | Open | "Project job-... has no shelved record to open." | yes, except one line in the app's recovery journal (observation) | plain words, but it names an internal id and does not say what to do (GAP `stale-open-deleted-does-not-say-what-to-do`); the deleted project is still listed afterwards |
| already moved it to the bin (dated 2026-01-01) | Move to bin | "The project library changed. Refresh it before trying again." | yes; the bin date is still the other window's | |
| archived it after this window opened the archive review | Confirm archive | the same sentence | yes | |
| renamed a different project (nothing about this row changed) | Move to bin | the same sentence | yes | after Refresh the same button works and the other window's rename is still in the registry (`stale-unrelated-change-recovers-after-refresh`); the guard is conservative: any change since the list was read refuses |

In every case the open project was unchanged and there was no uncaught error.

### Gaps recorded (4 per size, never passes)

1. `signature-only-dwg-file-is-accepted-as-a-drawing`, 2. `signature-only-dxf-file-is-accepted-as-a-drawing`, 3. `signature-only-svg-file-is-accepted-as-a-drawing`: owner question 2 of 2026-10-28 ("should a signature-only DWG, DXF or SVG be refused as too small to be a drawing?") re-measured: still accepted, at 6, 10 and 6 bytes.
4. `stale-open-deleted-does-not-say-what-to-do`.

## Expected-red runs: predictions written before the run

Each break is an in-place edit of the source file, run at both sizes with only its own group (`--group=stale` or `--group=cancel`), then restored byte for byte (the result JSON records `restored: true`; `git status --short -- src` was empty after each run). The predictions are in the `BREAKS` table of `browser/q12-journey.mjs` and were committed before the run they predict (`2bf822b1d`).

| Break (file) | Prediction (committed before the run) | Result |
|---|---|---|
| `stale-bin-guards-removed`: the three staleness guards of Move to bin removed together (the registry compare in `guardedEntry`, the already-binned line, the compare in `writeRegistry`; `projectRecycleBin.ts`) | `stale-bin-twice-refused-in-words`, `stale-bin-twice-wrote-nothing`, `stale-bin-keeps-the-first-bin-date`, `stale-unrelated-change-refused-in-words`, `stale-unrelated-change-wrote-nothing`, `stale-unrelated-change-step-error` | RED AS EXPECTED, exactly those six at both sizes (`browser/q12-journey-red-stale-bin-guards-removed-stale.json`). With the guards gone Move to bin answers "Stale subject moved to the recycle bin. ..." and the registry changes; the bin date becomes the new one (2026-11-07, not the other window's 2026-01-01); the unrelated-change scenario's recovery step then finds no Move to bin button because the row has already gone. 15 of 21 checks pass in this group |
| `ai-layout-cancel-inert`: the Cancel button no longer calls `abort` (`ArchitectAi.tsx`, the statement becomes `void 0;`) | `ai-layout-cancel-says-so`, `ai-layout-cancel-late-reply-is-discarded`; `ai-layout-cancel-wrote-nothing` and the byte-for-byte design check predicted to stay green | RED AS EXPECTED, exactly those two at both sizes (`browser/q12-journey-red-ai-layout-cancel-inert-cancel.json`); the alert is empty 700 ms after Cancel and the proposal preview is drawn when the late reply arrives. FIRST ATTEMPT kept as `...-FIRST-ATTEMPT-the-break-was-a-syntax-error.json`: the first edit replaced the statement with a comment, which left an `if` with no body, so the file did not compile, the app never hydrated and both sizes ended in `cancel-step-error` after a 120 s timeout. That was a fault in the break, not in the prediction, and the prediction was not changed |

What the two reds do NOT show: that the hostile-file checks (part A, 86 of the 119) can fail. I did not write an expected-red break for part A, so those checks are shown to pass and are not shown capable of failing. The cancel group is shown capable of failing for the AI layout Cancel only (not for the assistant Stop), and the stale group for Move to bin only (not for Open or Confirm archive).

## Look-only at 390x844 and 820x1180 (`browser/q12-phone-look.mjs`, `browser/q12-phone-look.json`)

Plain viewports, not the multi-view-audit device frame: that frame cannot host this app headless (the `$_TSR` error recorded in my notes), so this is said as what it is. Look-only, synthetic data, a fresh context per size, nothing asserted, 0 browser errors, no sideways scroll at either size on any screen visited.

- Refused drawing (a PDF with no pages): the card "Plan source needs attention: No plans were imported. 1 selected file needs attention: no-pages.pdf: The PDF page tree is compressed or missing, so its actual page count cannot be verified in the browser." is at the top of the Drawings screen and inside the window at both sizes (top 249 px at 390x844, 206 px at 820x1180). `runs/phone-390x844/13-refused-drawing.png` opened.
- Stale library, Move to bin: "The project library changed. Refresh it before trying again." was inside the window when measured right after the press (top 282 px at 390x844, 735 px at 820x1180) and the stale row is still listed. The capture `14-stale-library-refused.png` is scrolled by the harness and at 390x844 shows the sentence at the bottom edge of the window, partly under the bottom bar; I rely on the measure for "in the window" and on the capture for how it looks. At 820x1180 the capture shows the sentence above the list.
- AI layout cancelled: Cancel and the sentence "AI layout cancelled. Your design is unchanged." are both inside the window (sentence top 506 px at 390x844, 870 px at 820x1180) and Generate AI proposal is available again. `15-ai-layout-cancelled.png` opened.

## Captures

Opened and read in this session: desktop and tablet `01-svg-script`, `02-signature-only-dxf`, `03-ai-layout-cancelled`, `04-assistant-stopped`, `05-stale-bin-refused`, `06-stale-open-refused`, `07-stale-unrelated-refused` (14 captures), and the phone captures `13`, `14`, `15` at 390x844 and `14` at 820x1180. What I saw: 01 the rectangle with a broken-image icon at the top-left; 02 "Plan preview unavailable" for the ten-byte DXF with the reason in words; 03 the peach alert "AI layout cancelled. Your design is unchanged." under a Generate button that is available again; 04 the assistant's red "Assistant stopped..." line with the AI layout alert still showing; 05 and 07 "The project library changed. Refresh it before trying again." above a list that still shows the project; 06 "Project job-... has no shelved record to open." above a list that still shows the deleted project. No capture shows the refused-file sentence of part A (the journey reads it from the page state); the phone capture of a refused PDF does.

## What I relied on without opening

- The refusal sentences of part A are read from the app's document error state by the harness and stored in the JSON; I opened the JSON and the phone capture, not a desktop or tablet capture of them.
- The assistant's own store names in the Stop observation (JSON only).
- The unchanged U-08 copy writes its own captures into this folder (`01-ai-layout-working`, `02-ai-layout-cancelled`, `03-assistant-working` at both sizes): I did not open them and rely on its JSON. Its fourth capture has the same name as one of my journey's (`04-assistant-stopped.png`), which the journey wrote later, so the SHA-256 that `browser/u08-cancel-and-progress.json` records for that file no longer matches the file; the file in the folder is the journey's capture, the one I opened.
- The B-12, I-13, storage-proof and Z-09 results cited above are cited from their READMEs; I did not re-run them.

## What I could not verify

- The other window is simulated (written through the app's own registry module), not a second real window, and a real second window's lease was not exercised (B-12 did that).
- What the viewer, the measurement tools and the exports do with the accepted hostile drawings (1e308 sizes and coordinates, a truncated DXF); only that the page answered, the project reopened and the stored bytes are the same.
- A real disk, a native build, the device frame and any screen reader.

## Register notes for the chief (not edited here)

- The Q-12 row lacks the 2026-10-27 re-assessment by w-storage (the hostile-seeded browser journey of fourteen stores at both sizes, `adversarialIndexedDb.test.ts`, `adversarialCancelFiles.test.ts`, 2026-10-29 `q12-backup-import-refusal`); its boundary sentence still reads as before those packages.
- Proposed wording, Q-12 stays partial: "Re-assessed 2026-11-07 (Jev review pending). In a real browser at 1280x800 and 834x1112 (119 checks per size): hostile drawings (an SVG with a script and an external image, a DOCTYPE entity, a 1e308 size, a DXF with absurd numbers and a truncated one, a PDF with no pages) never ran a script, never made an outside request and left the first stored drawing byte for byte as it was; three were refused in words with nothing written, eight accepted. Cancelling the AI layout and stopping the assistant while running write nothing outside the assistant's own stores (SHA-256 of every record), also after the late reply. A stale project library list refuses Move to bin, Confirm archive and Open in words and writes nothing; Refresh then works. Remaining: signature-only drawings are accepted (owner question), a refused Open names an internal id and does not say what to do, the other window is simulated, and what the viewer and exports do with accepted hostile drawings was not measured."

## Owner questions (for the ROAD file; I do not decide them)

1. Signature-only drawings (re-measured, still open since 2026-10-28): a 6-byte DWG, a 10-byte DXF and a 6-byte SVG are accepted and stored as drawings (the DXF sheet then says no geometry was found). Refuse them as too small to be a drawing, or leave them? `src/studio/documents.ts` is listed by B-04, I-10, T-09, D-01 (my lookup, not `proof-expiry.mjs`).
2. A stale Open of a deleted project says "Project job-... has no shelved record to open." (an internal id, no instruction) and leaves the deleted project listed. May the sentence say "This project is no longer listed. Refresh the library." as Move to bin's guard already does? The text is in `src/studio/projectRegistry.ts:440` (B-01, B-04, B-07 list it).
3. After "The project library changed. Refresh it before trying again." the stale list stays on screen until Refresh is pressed. Should the library refresh itself after that refusal (so the next press acts on the current list)? `src/studio/ProjectLibrary.tsx` (B-01, B-03, B-04, B-07).
4. Drawings with absurd extents (an SVG of size 1e308, a DXF with 1e308 coordinates) are accepted without a word. Should a drawing whose size is not a finite, plausible length be refused in words at import?

## Expiry

`node scripts/proof-expiry.mjs --register` on the committed tip `23255c663` (proof folders only differ from integration `e44a114b6`; `git diff --name-only e44a114b6 HEAD` lists nothing outside `proof/growth/2026-11-07-u09-*`, `-q12-*` and the derived folder): "25 verified rows: 25 current, 0 expired, 0 unpinned. 33 partial rows with a pinned proof: 2 fresh, 31 stale" and "75 ticked rows outside the pricing-rows package: 75 current, 0 expired". Full output: `proof/growth/2026-11-07-u09-validation-empty-states/logs/proof-expiry-register-at-23255c663.log`. Expiring rows: NONE.

Pin: Code commit `e44a114b697a298a1af701c48a3e2aaae7a2e85f`. Code: `src/studio/documents.ts`; `src/studio/DocumentPreview.tsx`; `src/studio/projectRecycleBin.ts`; `src/studio/ProjectLibrary.tsx`; `src/studio/projectRegistry.ts`; `src/studio/projectArchive.ts`; `src/studio/architect/ArchitectAi.tsx`. Re-proof: proof/growth/2026-11-07-q12-adversarial/README.md.
