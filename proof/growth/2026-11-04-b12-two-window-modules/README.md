# B-12 Concurrent edit protection: six saved records, two windows, a real click each (wk-b12, 2026-11-04)

Requirement: **B-12 Concurrent edit protection** - "Stale writer cannot silently overwrite a newer revision."

Earlier proof this builds on: `proof/growth/2026-10-22-b12-concurrent-edit-protection/` (the project record only: the second window opens
read-only, Take Over Session moves editing, a newer revision written into storage is refused). Its two stated gaps were that the per-module
records (price books, design and the rest) were never walked with two windows in a browser, and that the displaced window's edit was made by
calling the store, not by a click. This package walks six saved records with two windows and a real click, and breaks each record's
compare-and-swap on purpose to show the journey goes red.

Proof only. No application source was changed (`src/**` clean before, during the green runs and after every expected-red run). Jev review is
pending; nothing here claims approval or a production, native or customer-data result.

## What I ran

Clone `C:/repos/xray-engine-w-lifecycle`, branch `feature/proof-b12-1104`. The branch was cut from the integration tip `0454f5cbb`; while
I was writing up, the session was interrupted and the tip moved to `52c69cbf49e894d2a8a38c18a24195e66b7f2e67` (the only `src` change in
between is the C-11 wall-length parameter code in `src/studio/architect/parameters.ts`, `parameterSchema.ts`, `ParametersSection.tsx`).
I fast-forwarded to the new tip and **re-ran everything below at `52c69cbf4`**; the numbers and captures in this folder are all from that
re-run. (A first complete chain at `0454f5cbb` gave the same result, 103 of 103 at both sizes and six confirmed reds; it was discarded. Its
captures had already been filed in the screenshot library, so the library holds both sets.)

Dev server `vite dev` on 127.0.0.1:8123 from this clone (process chain 13012, 57068, 51400, started 2026-11-05 05:30:28 to 05:30:29,
log without "already in use", warmed with one visit). Headless Chromium 151.0.7922.34 driven by Playwright, one browser context with two pages
on the same profile (they share localStorage, IndexedDB and the Web Lock), desktop 1280x800 and tablet 834x1112, Playwright locator clicks,
typing, native select choice and the file chooser (no tap).

1. **Baseline, unchanged.** `browser/b12-baseline.mjs` is the 2026-10-22 harness copied byte for byte (`cmp` identical, SHA-256 `fadf81c9...`).
   Run at `52c69cbf4`: **PASS at both sizes**, 3 captures each, 0 browser errors, `source.changes` empty (`browser/baseline.json`,
   `browser/baseline.log`, captures in `runs-baseline/`).
2. **The per-module two-window harness.** `browser/b12-two-window-modules.mjs` (SHA-256 `9bb07a2c...`, the same file for green and every red).
   Per module and per size it runs three variants, and every check reads page text or stored bytes (localStorage, or IndexedDB for the project
   materials), never only a picture:
   - **lease** (9 checks): before anything is edited the second window opens read-only and creates or changes no record
     (`lease-empty-store-untouched-by-second-window`); window A makes a real-click edit and it is stored; the second window shows "Project is
     currently open in another window (Read-Only Mode)" and "Editing tools stay closed in this window", offers Take Over Session, has none of the
     module's controls (control count 0) and writes nothing; Take Over Session is clicked and window B makes its own real-click edit, built on A's;
     window A becomes read-only, has none of the module's controls left, and the stored bytes stay exactly as B left them.
   - **cas** (7 checks): window A edits by real clicks; a second page stands in for a writer with no lease (another tab on an older build) and
     writes a newer revision straight into storage, then is closed; in window A, where an init script swallows `storage` events so that the
     compare-and-swap in the save path is the only guard, a REAL click edit is made. The refusal text must appear
     (`cas-refusal-shown`), the stored bytes must still equal the newer record (`cas-newer-bytes-preserved`), the refused text must not be stored
     (`cas-refused-edit-not-stored`), the same edit is made a second time (`cas-repeat-attempt-preserved`), and the way forward must work and show
     the newer record (`cas-reload-adopts-newer`: the app's "Reload latest revision" button for the project record, a page reload for the others).
   - **live** (2 to 3 checks, only for the three modules that listen for other windows' writes): the same newer write with `storage` events
     delivered; the old window is told at once and, for price books, its next real edit starts from the newer library.

   | Module | Stored in | Window A real-click edit | Window B edit after takeover | Newer record the lease-less writer stores | Refusal text the check waits for |
   |---|---|---|---|---|---|
   | project record | localStorage `xray:fencing-job:v2` | Takeoff, item name, Add item ("Item from window A") | "Item from window B" | revision +5, name "Newer revision from another writer" | "A newer revision of this project was saved by another window ..." |
   | price books | `xray:price-books:v1:<job>` | Estimate, Import price sheet (CSV chooser), fields, Review import, Save reviewed price book | Library, Rename price book, Save name | revision +5, book name "Newer rates from another writer" | "Price books changed in another window. Reload before saving; this import has not been applied." |
   | design | `xray:architect:v1:<job>` | Design, + Level | + Level again | revision +5, name "Newer design from another window" | "Design changed in another window. Reload before editing." |
   | industry drafts | `xray.industry-drafts.v1:<job>` | Estimate, Construction worksheet, type the punch as-of date 2026-10-21 | 2026-10-22 | library and slot revision +5, as-of 2026-12-31 | "This draft changed in another window. Your inputs remain visible; download them before reloading." |
   | project materials | IndexedDB `xray-project-materials-v1` / `inventories` | Takeoff, Quantities & components, Project material takeoff, Source documents, Register active drawing | type a scope reason, tick Exclude Structural | revision +5, Structural excluded "Newer scope from another writer" | "The material inventory changed in another window, so this change was not saved and the newer copy was kept. ..." |
   | reference price sheet | `xray:reference-price-sheet:v2:<job>` | Settings, Price sheets, Currency USD, Save price sheet | GBP | currency NZD | "Project reference rates changed in another window. Reload before saving; your previous saved rates are unchanged." |

   The refused edit in the cas variant is: project record "Item that must not overwrite", price books a rename, design another + Level, drafts
   2026-10-23, project materials a different scope reason, reference price sheet EUR.
3. **Green** at both sizes (`browser/green-desktop.json`, `browser/green-tablet.json`, logs beside them, captures in `runs-green-desktop/`
   and `runs-green-tablet/`): **PASS, 103 of 103 checks at each size**, 0 retries, 0 browser errors, 33 captures per size.
   `source.commit` `52c69cbf49e894d2a8a38c18a24195e66b7f2e67`, `source.changes` `""`, `sourceAfter.changes` `""`, nothing changed outside this folder.

   | Module | lease | cas | live |
   |---|---|---|---|
   | project record | 9/9 | 7/7 | 2/2 |
   | price books | 9/9 | 7/7 | 3/3 |
   | design | 9/9 | 7/7 | 2/2 |
   | industry drafts | 9/9 | 7/7 | - |
   | project materials | 9/9 | 7/7 | - |
   | reference price sheet | 9/9 | 7/7 | - |

   In every module's cas variant the real click landed (no click error recorded) and the refusal text was on screen.
4. **Expected red**, one run per module (`--expect-red=<module>`, cas variant only). The harness refuses to start if `git status` shows a change
   outside this folder, makes ONE single-line break of that module's compare-and-swap, waits until the dev server serves the broken file (served
   hash changes), runs both sizes, restores the file from the bytes it read first, and requires that at each size exactly five checks fail:
   `cas-refusal-shown`, `cas-newer-bytes-preserved`, `cas-refused-edit-not-stored`, `cas-repeat-attempt-preserved`, `cas-reload-adopts-newer`,
   while `cas-first-edit-stored` and `cas-storage-events-muted-in-old-window` stay green.

   | Module | The one break (file:line) |
   |---|---|
   | project record | `src/studio/persistence.ts:125` the `expectedRaw` comparison removed |
   | price books | `src/studio/pricing/priceBooks.ts:284` the stored-bytes comparison removed |
   | design | `src/studio/architect/persistence.ts:56` `if (false && storage.getItem(key) !== session.raw)` |
   | industry drafts | `src/studio/industries/draftStorage.ts:46` `if (false && (current?.revision ?? 0) !== expectedRevision)` |
   | project materials | `src/studio/projectMaterialsPersistence.ts:81` `if (false && !sameStored(...))` |
   | reference price sheet | `src/studio/pricing/referencePriceSheet.ts:89` `if (false && storage.getItem(key) !== session.raw)` |

   Results (`browser/red-<module>.json`, logs, captures in `runs-red-<module>/`): all six **EXPECTED-RED-CONFIRMED**, at both sizes 2 of 7 checks
   pass and exactly the five above fail, 0 retries, 0 browser errors. A break at one layer is not masked by another: the window's `storage`
   listener is muted in the cas variant, and in each red capture the stale edit really landed.
5. **Restore, byte for byte.** After the last red run `git status` shows only this untracked folder, `git diff -- src` is empty, and for all six
   broken files `git hash-object <file>` equals `git rev-parse HEAD:<file>` (persistence.ts `2078459c`, priceBooks.ts `1bf68e1f`,
   architect/persistence.ts `723454fa`, draftStorage.ts `ae4029ea`, projectMaterialsPersistence.ts `78d2da08`, referencePriceSheet.ts `240c2264`).
   Each red JSON records `restore.sha256Equal: true` and `diffStatAfter: ""`. The same JSON also has `restore.servedRestored: false`: that is the
   harness's own served-file hash comparison, which does not hold for Vite's transformed output, so I checked by hand instead: the dev server now
   serves each of the six guards and none of the break markers (curl, six of six).

## What I read myself

Every file below was opened as an image. The six baseline captures I read one by one at full size. For the final run (`52c69cbf4`) I read the
green and red captures on contact sheets I made in my scratchpad outside the repo (desktop 640 px per picture, tablet 430 px, the "read-only"
screens 300 px), which is legible for headings, banners, notices and the values typed into fields; the earlier chain at `0454f5cbb` (same
journey) I had read one picture at a time at full size.

- `runs-baseline/<size>/01-second-window-read-only.png`: the card "Project is currently open in another window (Read-Only Mode)", "Editing tools stay closed in this window", Take Over Session and Retry, nothing else.
- `runs-baseline/<size>/02-first-window-now-read-only.png`: after the takeover the first window shows the same card, naming the holder's id.
- `runs-baseline/<size>/03-newer-revision-refused.png`: header "Not saved: needs attention", "A newer revision of this project was saved by another window ...", buttons Reload latest revision, Download unsaved revision from this window, Download saved project record (wraps to a second row on tablet, no overflow).
- Green `01` and `02` for all six modules at both sizes: the same read-only card; the id of the holder differs per run, nothing of the module is on screen.
- Green `03-second-window-edited.png`, six modules, both sizes: the window that took over after its own edit: project record lists "Item from window A" and "Item from window B"; price books "Renamed in window B"; design "3 levels, Saved revision 3" with Level 2 in the selector; drafts "2026-10-22" in the punch as-of box under "Draft inputs saved on this device"; materials "Scope set in window B" with Structural ticked; reference sheet GBP with "Project reference rates saved on this device."
- Green `04-refused-newer-revision-preserved.png`, six modules, both sizes: project record: header "Not saved: needs attention" and the full-width "NEWER REVISION EXISTS" card with Reload latest revision; price books: "Not confirmed saved. Price books changed in another window. Reload before saving; this import has not been applied. Your previous saved copy is unchanged." with Retry save, the library still named "Rates from window A" and the refused name still typed in the field; design: red banner "Design changed in another window. Reload before editing." with Reload saved design and Download preserved original, header "Not saved: needs attention (the design)", tools greyed; drafts: "This draft changed in another window. Your inputs remain visible; download them before reloading." with Download unsaved inputs; materials: "The material inventory changed in another window, so this change was not saved and the newer copy was kept ..." with Retry restore; reference sheet: "Project reference rates changed in another window. Reload before saving; your previous saved rates are unchanged." with EUR still shown in the box.
- Green `05-after-reload-newer.png`, six modules, both sizes: the newer record on screen: project record titled "Newer revision from another writer"; price books "Newer rates from another writer"; design "Design: Newer design from another window" with 2 levels; drafts the Construction worksheet open with no draft warning (the punch box is off-screen in the picture; the check reads 2026-12-31 from the field); materials "Exclude Structural from scope - Newer scope from another writer"; reference sheet NZD.
- Green `06-live-notice.png`, project record, price books, design, both sizes: project record the "NEWER REVISION EXISTS" card with "Another window saved a newer revision of this project. Saving from this window is paused ..."; price books "Supplier library changed in another window. Saved rates were reloaded; review any pending import again." above "Newer rates from another writer"; design the red banner and greyed tools.
- Red `04` and `05`, six modules, both sizes (24 files): the stale edit went through. 04 shows project record "Last change: Added takeoff item 'Item that must not overwrite'" and the item listed, price books titled "Rename that must not overwrite", design "3 levels, Saved revision 3", drafts 2026-10-23 in the box with "Draft inputs saved on this device", materials "Scope change that must not overwrite" ticked, reference sheet EUR with "saved on this device"; no refusal anywhere. 05 shows the newer record is gone: items still include the overwriting ones, price books "Rename that must not overwrite 2", design "Untitled architectural design" with 4 levels, reference sheet AUD; for drafts and project materials the pictures are scrolled away from the changed field and the scope list, and it is the check's text and stored-byte read that shows the newer record is gone.

## What I relied on

- The page text and the stored bytes read by each check (`browser/*.json`), not the pictures alone; the pictures are for reading.
- `git hash-object` against `git rev-parse HEAD:<path>` for the restore, the served-file check by curl, and `git status` / `git diff -- src` empty before and after.
- The earlier B-12 package and the Q-12 unit suite (`src/studio/persistence/adversarialStores.test.ts`) for the stores not walked here.
- Source read: `persistence.ts` (`expectedRaw`), `priceBooks.ts` (`persistPriceBooks`), `architect/persistence.ts` (`writeArchitect`), `draftStorage.ts` (`updateIndustryDraft`), `projectMaterialsPersistence.ts` (`saveMaterialDatabase`), `referencePriceSheet.ts` (`persistReferencePriceSheet`), `workspaceLock.ts` (lease), to choose what to break and what text to wait for.

## Limits

- The newer revision is written into storage by the harness, standing in for another tab on an older build with no lease. A real second build was not run.
- Six records, not every store. Not walked in a browser here: component inventory, bill of materials state, source takeoff, fencing recipes, sheet references, connection trial, model revision / issue / presentation / federation records, workspace settings, building appearance, framing defaults, export log, project shelf and scale recovery note. I did not look for click paths for them; they keep their Q-12 unit-level coverage.
- In the cas variant the old window's `storage` events are swallowed by a harness init script so the save-path guard is what is tested. With events delivered (live variant) only the project record, price books and design react; drafts, project materials and the reference price sheet have no such listener, so there the old window learns only when its next save is refused (the cas variant covers that case).
- The lease path has no click for the displaced window: after a takeover it has none of the module's controls (asserted, control count 0) and shows only the read-only card, so "an edit by click in the old window" is only possible, and is done, in the cas variant, where that window still holds the lease.
- The reference price sheet compares stored bytes and has no numeric revision; the other five do.
- The drafts guard compares the per-worksheet revision and the library generation, not the whole library: a writer that changed a different worksheet is merged by design (source comment), not refused. My newer record bumps the same worksheet.
- Chromium only, the Web Locks path, the dev server; no BroadcastChannel fallback, no production build, no native app, no other browser. Desktop 1280x800 and tablet 834x1112 only.
- The "huge" self-walk (an 8 MB payload, a 2000 character field) was not repeated in the browser here; Q-12 covers the 8 MB hostile payload at unit level.
- The final-run captures were read on contact sheets (see above), not one by one at full size.
- The two harness files contain a few non-ASCII characters, only inside the `clean()` regex literals (the baseline is an unchanged copy of the 2026-10-22 file; editing mine would change the harness hash the evidence records). All proof text, JSON and logs in this folder are ASCII.

## Self-walk (empty, duplicate, huge, reload)

- **Empty:** `lease-empty-store-untouched-by-second-window`, six modules, both sizes: the second window opens with no saved record for five of the modules and creates none (the project record already exists and is unchanged).
- **Duplicate:** `cas-repeat-attempt-preserved`: the refused edit is made a second time. Price books, design and the reference sheet were clicked and refused again; for the project record, drafts and project materials the module has nothing left to click (the page is replaced by the notice, the draft inputs and the checkbox are disabled), which the check records as "could not be clicked" and the bytes stay the newer record.
- **Huge:** not walked here (see Limits).
- **Reload:** `cas-reload-adopts-newer`: the way forward the app offers works and the window then shows the newer record, six of six, both sizes. A reload of the window that holds the lease releases it and the waiting read-only window takes it (by design), so the harness closes the stand-in window first.

## Observations (not fixed, not defects against the acceptance)

1. No module silently overwrote: all six refused the stale write, kept the newer bytes and said so in words.
2. After a refused write in price books, drafts, project materials and the reference price sheet the project header still says "Saved on this device" (the refusal is shown in the module's own panel). Only the project record ("Not saved: needs attention") and the design ("... (the design)") move the header. A person looking only at the header would not see the refusal.
3. A window that had not become ready 90 s after its Take Over Session click happened twice in my development runs (drafts, desktop; price books, desktop). For the price books case the harness recorded the page text: the read-only card with no error sentence. It did not recur in the final runs (0 retries at both sizes). Not diagnosed; the harness retries a lease run once in a fresh context and would record the retry in the JSON.
4. Closing or reloading the lease holder hands the project to a waiting read-only window without anyone clicking (the lease is released and re-taken). That is the lease working as built.

## Proposed register wording (for the chief)

Honest answer: the sentence "Stale writer cannot silently overwrite a newer revision" is now demonstrated, with real clicks at desktop and tablet and a red run per guard, for the project record, price books, design, industry drafts, project materials and the reference price sheet. It is **not** demonstrated for every store the register's remaining line names: component inventory and bill of materials state (and the other stores listed under Limits) were not walked with two windows. Suggested wording for the B-12 Remaining line:

"Two windows, real clicks, desktop and tablet (proof/growth/2026-11-04-b12-two-window-modules): for the project record, price books, design, industry drafts, project materials and the reference price sheet, the second window opens read-only without writing, Take Over works, the displaced window has no controls, and a newer revision written into storage by a writer with no lease is refused with the module's own words on a real click, the newer bytes stay byte for byte, and each refusal goes red when that one compare is removed (6 of 6, both sizes). Remaining: the other stores (component inventory, bill of materials state, source takeoff, fencing recipes, sheet references, connection trial, model-review records, the three preference stores, export log) are covered at unit level only (Q-12); the newer revision is written by the harness, not by a second build; after a refused write four of the modules leave the project header at 'Saved on this device'. Chromium and the dev server only; no production, native or customer-data claim."

Whether that is enough to move B-12 off partial is the chief's call; I would leave it partial because of the stores not walked.

## Files

`browser/b12-baseline.mjs` (unchanged copy), `browser/b12-two-window-modules.mjs`, `browser/run-all.sh` (the chain I ran: green desktop, green tablet, then the six reds; its comment says the two greens run in parallel, but because of where the `&` sits they ran one after the other), `browser/baseline.json` and `.log`, `browser/green-desktop|tablet.json` and `.log`, `browser/red-<module>.json` and `.log`; captures in `runs-baseline/`, `runs-green-desktop/`, `runs-green-tablet/`, `runs-red-<module>/` (96 PNG in all). Captures were filed with `node C:/repos/xray-coordination/shot-filer.mjs ... --row B-12 --apply`.

Pin: Code commit `52c69cbf49e894d2a8a38c18a24195e66b7f2e67`. Code: `src/studio/persistence/workspaceSessionManager.ts`; `src/studio/persistence/workspaceLock.ts`; `src/studio/persistence.ts`; `src/studio/persistence/workspaceLock.test.ts`; `src/studio/persistence/workspaceSessionManager.scope.test.ts`; `src/studio/pricing/priceBooks.ts`; `src/studio/architect/persistence.ts`; `src/studio/industries/draftStorage.ts`; `src/studio/projectMaterialsPersistence.ts`; `src/studio/pricing/referencePriceSheet.ts`. Re-proof: proof/growth/2026-11-04-b12-two-window-modules/README.md.
