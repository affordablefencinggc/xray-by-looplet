# B-12 Concurrent edit protection: every saved store walked with two windows, a real click where one exists (wk-b12, 2026-11-04 and 2026-11-05)

Requirement: **B-12 Concurrent edit protection** - "Stale writer cannot silently overwrite a newer revision."

Earlier proof this builds on: `proof/growth/2026-10-22-b12-concurrent-edit-protection/` (the project record only). Its stated gaps were that the per-module records
were never walked with two windows in a browser, and that the displaced window's edit was made by calling the store, not by a click.

This is one folder, two passes, one harness. The first pass (commit `620942a28`) walked six records. The second pass, asked for by the chief because the register's
Remaining line names "price books, design, inventory, BOM state and the rest", looked for a real screen path that saves each store the first pass left out, ran the
same journey wherever one exists, and says per store why where none does. Every number below is from the final chain at the commit in the Pin line.

Proof only. No application source was changed (`src/**` clean before, during every green run and after every expected-red run). Jev review is pending; nothing
here claims approval or a production, native or customer-data result.

## Result in one paragraph

Twelve saved stores were walked in a browser at desktop 1280x800 and tablet 834x1112 with real clicks and each keeps a newer record safe: nine refuse the stale write in
their own words, three re-read the stored record at the moment of the write and merge into it (the other writer's content stays). For each of the twelve, removing that
one guard turns the journey red at both sizes. **Four stores do NOT keep a newer record safe from a stale window's real click, and say nothing: the 3D model issues,
the model revision history, the 3D presentation record and the viewer appearance. That is a DEFECT, reported below with file and line; it is not fixed.** Two stores have
no web control that edits them (component inventory, bill of materials state); one was walked through the store's own action (not a click), one was not walked.
Source takeoff, sheet references, model federation and the recorded model view are not walked, each with its reason. So the whole acceptance sentence is **not**
demonstrated, and for the four defective stores it is shown false in the scenario tested.

## Store by store

"Lease" is the second-window journey: the second window opens read-only and writes nothing, Take Over works, the displaced window has none of the module's controls
and the stored bytes stay as the new editor left them. "Stale" is a record written into storage by a writer that holds no lease (stand-in for another tab on an older
build), then one more real edit in the old window, whose `storage` events are swallowed by an init script so that the save path's own guard is all that stands in the
way. "Red" is one guard removed, journey run again at both sizes.

| Store | Where a person edits it | Walked | What a stale window's click does | Red |
|---|---|---|---|---|
| project record | Takeoff, Add item | click: lease, stale, live | refused: "A newer revision of this project was saved by another window ..." | red |
| price books | Estimate: import, rename | click: lease, stale, live | refused: "Price books changed in another window. Reload before saving; this import has not been applied." | red |
| design | Design, + Level | click: lease, stale, live | refused: "Design changed in another window. Reload before editing." | red |
| industry drafts | Estimate, Construction worksheet | click: lease, stale | refused: "This draft changed in another window. Your inputs remain visible; ..." | red |
| project materials (IndexedDB) | Takeoff, Source documents | click: lease, stale | refused: "The material inventory changed in another window, so this change was not saved and the newer copy was kept. ..." | red |
| reference price sheet | Settings, Price sheets | click: lease, stale | refused: "Project reference rates changed in another window. Reload before saving; ..." | red |
| fencing recipe decisions | Estimate, Accept assumption | click: lease, stale | refused: "The recipe decision changed in another window, so this change was not saved and the newer copy was kept. Reload the saved copy to continue." with a Reload button | red |
| connection trial | Takeoff, Quantities & components, Save connection review | click: lease, stale | refused: "Saved review changed in another session. Saving is blocked. Retry restore to recover it." | red |
| export log and sign-off | Checks, Evidence & exports, Save sign-off | click: lease, stale (merge) | not refused, by design: every write re-reads the log, so the newer export entry stays and this window's sign-off lands on top | red (re-read removed) |
| workspace settings (skin, snap, vectors, manual) | plan preview buttons on Takeoff | click: lease, stale (merge), live | merge: only the changed field is written over the re-read record; the newer field (skin) stays; the other window's change is adopted at once with events on | red |
| framing defaults | Settings, Framing | click: lease, stale (merge), live | merge, as above (the newer door-jack count stays) | red |
| component inventory | **no screen control edits or saves it** | store action: lease, stale (NOT a click) | refused: "The component inventory changed in another window, so this change was not saved and the newer copy was kept. Reload the saved copy to continue." | red |
| model issues | Visualise, 3D issues, Save issue | click: stale probe | **DEFECT: the newer issue is gone, no word** | no guard exists |
| model revision history | Visualise, Save current revision | click: stale probe | **DEFECT: the newer revision is gone, no word** | no guard exists |
| 3D presentation record | Visualise, Start presentation, comments | click: stale probe | **DEFECT: the newer comment is gone, no word** | no guard exists |
| viewer appearance | Visualise, Visual settings | click: stale probe | **DEFECT: the newer environment is replaced, no word** | no guard exists |
| bill of materials state | no web control writes it | **not walked** | - | - |
| source takeoff | screen only for the Altitude sample drawing | **not walked** | - | - |
| sheet references | no writer on any screen | **not walked** | - | - |
| model federation alignment | Visualise, Federation | **not walked** | - | - |
| recorded model view | Visualise, record a view | **not walked** | - | - |

Why each "not walked" is not walked:

- **Component inventory.** Nothing on any screen adds, edits or saves a component; the Components screen only filters, searches and selects. Its autosave (a store
  subscription) writes whenever the inventory held in the store changes, and the only buttons that write ("Retry save", "Retry restore", "Replace with empty
  inventory") appear after the store is already in an error state. The journey therefore edits through the store's own `setComponentInventory` action in the page.
  **That is not a click.** What is real: the app's autosave, the stored bytes, and the words of the notice on the Components screen.
- **Bill of materials state.** Written by a build attempt. "Generate BOM" exists only in the desktop host; in the web host, with all four recipe assumptions accepted
  (I did that by clicks), the panel offers only "Reopen". The store action that stands in for a failed build, `failBomGeneration`, writes nothing when no build is
  pending, and starting a build from the store needs a compiled build request, which I did not set up inside the time-box. The stale-writer refusal is in
  `src/studio/bomPersistence.ts` (stale revision compare) and its unit test (Q-12). Not walked in a browser.
- **Source takeoff.** Its screen exists only when the active drawing is the Altitude sample (SHA-256 `0136bfd4...`), which is not a public fixture and cannot be
  synthesised; the standing rule is synthetic fixtures only.
- **Sheet references.** `saveSheetReferences` has no caller on any screen; references live in the design (covered by the design journey) and the old separate record is
  read once for migration. There is no write to walk.
- **Model federation alignment and recorded model view.** Federation needs two models loaded and typed alignment fields; the recorded view is one latest-view
  snapshot per drawing. I did not probe either. Their writers (`writeFederationRecord`, `writeStoredModelView`) check stored bytes only for readability, the same shape
  as the four defective stores, so I expect the same result, but that is a reading of the code, not a run.

## The defect (not fixed)

Four writers read the stored bytes only to check that they parse, and then replace the whole record with the list or value the open screen holds in memory. A newer
record written by a window without the lease is therefore replaced, with no refusal and no notice. The probe (`browser/b12-model-review-probe.mjs`, run at both sizes
at `4e53382bd`) does this with real clicks in window A, in the authored design in Visualise:

1. Window A saves a revision, one issue, one presentation comment, and picks the "Blueprint" preset (all by clicks).
2. A second page, which holds no lease, uses the app's own writers (`writeModelIssues`, `writeModelRevisions`, `writeModelPresentation`, `saveAppearance`) to store a
   NEWER issue, revision, comment and appearance (environment "sunset"). The harness checks that all four are stored (`afterNewer`).
3. Window A makes one more real click of each kind: Save issue, Save current revision, Add viewer comment, pick the "Carbon" preset.
4. Stored result, both sizes: issues `["Issue from window A, second", "Issue from window A, first"]` (the newer writer's issue is gone); revisions `["Revision 2",
   "Revision 1"]` (gone); comments `["Comment from window A, first", "Comment from window A, second"]` (gone); environment `"studio"` (the newer `"sunset"` is gone).
   Window A shows no error element, no "another window" wording, and its header still reads "Saved on this device".

Where: `src/studio/modelIssues.ts:167-177` (`writeModelIssues`, setItem at line 174), `src/studio/modelComparison.ts:166-176` (`writeModelRevisions`, setItem at line 173),
`src/studio/modelPresentation.ts:109-130` (`writeModelPresentation`, setItem at line 127), `src/studio/buildingAppearance.ts:209-217` (`saveAppearance`, setItem at line 216,
called by the effect at `src/studio/SourceBuildingViewer.tsx:1029`); the screens build the next list from state in `src/studio/ModelReviewControls.tsx` (`save`, line 104;
revision save, lines 140-147; `savePresentation`, line 159). `ModelReviewControls.tsx` has no `storage` listener, so with events delivered the screen does not learn either.

How far it reaches: the same limit applies as to the other stores. With the lease held a second window is read-only and cannot write, so the exposure is a writer
without the lease (an older build, or a window that lost the lease and kept running). Every store in the first table was tested against exactly that writer and the
four here lose. I did not run the lease variant for these four (the Visualise route needs the authored-design set-up, which the probe has), so I make no claim about
it. There is no guard to remove, so there is no expected-red for them; the probe's confirmation is the evidence.

## What I ran

Clone `C:/repos/xray-engine-w-lifecycle`, branch `feature/proof-b12-1104`. The first pass was cut from `0454f5cbb`; after the session was interrupted I fast-forwarded
to `52c69cbf4` and re-ran, and for the second pass merged `7e1d0872b` (it touched only `LiveAssistant.tsx` and its test), giving HEAD
`4e53382bd3c36b06054b7329244a041ed3f6ee95` for every run in this folder. Dev server `vite dev` on 127.0.0.1:8123 from this clone (log without "already in use", warmed
with one visit). Headless Chromium 151.0.7922.34 driven by Playwright, one browser context with two pages on the same profile (they share localStorage, IndexedDB and the
Web Lock), Playwright locator clicks, typing, native select choice and the file chooser (no tap).

1. **Baseline, unchanged.** `browser/b12-baseline.mjs` is the 2026-10-22 harness copied byte for byte (`cmp` identical, SHA-256 `fadf81c9...`). At HEAD: PASS at both
   sizes, 3 captures each, 0 browser errors, `source.changes` empty (`browser/baseline.json`, `runs-baseline/`).
2. **The two-window harness** `browser/b12-two-window-modules.mjs` (SHA-256 `f90aaa78...`, the same file for green and every red). Per store and size three variants,
   every check reading page text or stored bytes (localStorage, or IndexedDB for project materials): **lease** (9 checks, including that the second window creates no
   record in an empty store), **cas** (7 checks for the nine refusing stores: first edit stored, events muted, refusal text on screen, newer bytes byte-for-byte, refused
   edit not stored, repeat attempt, way forward adopts the newer record; 6 for the three merge stores: first edit stored, events muted, own edit stored, newer content
   kept, repeat edit keeps it, reload shows both), **live** (storage events delivered; project record 2, price books 3, design 2, workspace settings 2, framing defaults 2).
   Where the record carries a digest or is an append-only log (fencing recipes, export log) the newer record is written by the app's own writer run in the stand-in page,
   not by hand.
3. **Green, both sizes** (`browser/green-desktop.json`, `green-tablet.json`, logs beside them, captures in `runs-green-desktop/` and `runs-green-tablet/`): **PASS, 200
   of 200 checks at each size**, 0 retries, 0 browser errors, 65 captures per size; `source.commit` `4e53382bd3c36b06054b7329244a041ed3f6ee95`, `source.changes` `""`,
   `sourceAfter.changes` `""`, nothing changed outside this folder.

   | Store | lease | cas / merge | live |
   |---|---|---|---|
   | project record | 9/9 | 7/7 | 2/2 |
   | price books | 9/9 | 7/7 | 3/3 |
   | design | 9/9 | 7/7 | 2/2 |
   | industry drafts | 9/9 | 7/7 | - |
   | project materials | 9/9 | 7/7 | - |
   | reference price sheet | 9/9 | 7/7 | - |
   | fencing recipes | 9/9 | 7/7 | - |
   | export log | 9/9 | 6/6 | - |
   | workspace settings | 9/9 | 6/6 | 2/2 |
   | framing defaults | 9/9 | 6/6 | 2/2 |
   | component inventory (store action) | 9/9 | 7/7 | - |
   | connection trial | 9/9 | 7/7 | - |

4. **3D review probe** (`browser/probe-model-review.json`, log beside it, captures in `runs-probe-model-review/`): **DEFECT-CONFIRMED at both sizes** as described above.
   `source.changes` empty before and after, 0 browser errors.
5. **Expected red, twelve runs** (`--expect-red=<store>`, one per guard, `browser/red-<store>.json`, captures in `runs-red-<store>/`). The harness refuses to start if
   `git status` shows a change outside this folder, checks the dev server serves the guard, makes ONE single-line break, waits until the server serves the file without
   the guard, runs both sizes, restores the file from the bytes it read first, and requires that at each size exactly the guard checks fail and nothing else. All twelve are
   **EXPECTED-RED-CONFIRMED**, 0 retries, 0 browser errors: nine cas stores 2 of 7 checks pass and exactly `cas-refusal-shown`, `cas-newer-bytes-preserved`,
   `cas-refused-edit-not-stored`, `cas-repeat-attempt-preserved`, `cas-reload-adopts-newer` fail; three merge stores 3 of 6 pass and exactly `merge-newer-kept`,
   `merge-repeat-keeps-newer`, `merge-reload-shows-both` fail.

   | Store | The one break |
   |---|---|
   | project record | `src/studio/persistence.ts:125` the `expectedRaw` comparison removed |
   | price books | `src/studio/pricing/priceBooks.ts:284` the stored-bytes comparison removed |
   | design | `src/studio/architect/persistence.ts:56` `if (false && storage.getItem(key) !== session.raw)` |
   | industry drafts | `src/studio/industries/draftStorage.ts:46` `if (false && (current?.revision ?? 0) !== expectedRevision)` |
   | project materials | `src/studio/projectMaterialsPersistence.ts:81` `if (false && !sameStored(...))` |
   | reference price sheet | `src/studio/pricing/referencePriceSheet.ts:89` `if (false && storage.getItem(key) !== session.raw)` |
   | fencing recipes | `src/studio/fencingRecipePersistence.ts` the `baseRevision` comparison removed |
   | component inventory | `src/studio/construction/inventoryPersistence.ts` `if (false && stored.success && ... revision > inventory.revision)` |
   | connection trial | `src/studio/construction/connectionTrial.ts` the stored-bytes comparison removed |
   | export log | `src/studio/exportLog.ts` the stored entries are not carried into the write (the re-read of `saveSignOff`) |
   | workspace settings | `src/studio/projectWorkspaceSettings.ts` the stored choices are not re-read (defaults used instead) |
   | framing defaults | `src/studio/framingDefaultsStore.ts` this window's cached copy is used instead of the re-read |

6. **Restore, byte for byte.** After the last red run `git status` shows only this untracked folder, `git diff -- src` is empty, and for all twelve broken files
   `git hash-object <file>` equals `git rev-parse HEAD:<file>`. Each red JSON records `restore.sha256Equal: true` and `diffStatAfter: ""`.
7. **Harness correction (asked for): the served-restored flag.** In the first pass the flag `restore.servedRestored` read false in every red JSON. Cause: it compared the
   hash of the file the dev server served before the break with the hash after the restore, and Vite re-stamps the imports of a module it has seen change, so the two
   differ even for identical code. It was a defect in the harness, not in the app (I had checked by curl then). The flag now strips whitespace from the served text and asks
   whether a token that is only in the guarded code is present (`GUARD_TOKEN`, one per store, for example `current!==options.expectedRaw`); the same token is also used
   before the break (must be present) and while broken (must be absent), so the check proves both states. In this chain every red JSON reads `servedWithBreak: true` and
   `servedRestored: true`. The first-pass numbers are superseded by this chain (all re-run with the corrected harness).

## What I read myself

Every PNG in this folder was opened as an image, either one by one at full size (the first pass; the probe captures; the six baseline captures were read at full size at
`52c69cbf4` and again on a contact sheet at `4e53382bd`) or, for the final chain, on contact sheets I built in my scratchpad outside the repo (desktop 640 px per picture,
tablet 430 px, the read-only cards 300 to 420 px). The sheets are legible for headings, banners, notices, the values in the fields and the header chip, not for body text.
Desktop is 1280x800, tablet 834x1112.

- Baseline `01` and `02` (both sizes): the card "Project is currently open in another window (Read-Only Mode)", "Editing tools stay closed in this window", Take Over Session and Retry; `02` names the holder's id. `03`: header "Not saved: needs attention", "A newer revision of this project was saved by another window ...", Reload latest revision, Download unsaved revision from this window, Download saved project record (wrapping to a second row on tablet, no overflow).
- Green `01` and `02`, twelve stores, both sizes: the same read-only card; nothing of the store's screen is on it.
- Green `03-second-window-edited.png`: the window that took over after its own edit shows the second edit: project record two items; price books "Renamed in window B"; design "3 levels, revision 3"; drafts as-of 2026-10-22; project materials "Scope set in window B" ticked; reference sheet GBP; fencing recipes an assumption listed under "Accepted project assumptions"; export log the sign-off line "Checked by Checker two ... Synthetic limitation 2"; workspace settings the plan preview toolbar (the check reads Vectors and Manual off from the stored record); framing defaults stud size 70 x 35 selected; component inventory its screen with no components (the edit is a revision number, read from the bytes); connection trial "Synthetic review note 2" in the note box.
- Green `04` (refusal or merge): project record the full-width "NEWER REVISION EXISTS" card and header "Not saved: needs attention"; price books "Not confirmed saved. Price books changed in another window ..." with Retry save, the library still "Rates from window A"; design the red banner "Design changed in another window. Reload before editing." with Reload saved design and Download preserved original, header "Not saved: needs attention (the design)"; drafts "This draft changed in another window ..." with Download unsaved inputs; project materials the "material inventory changed in another window" notice with Retry restore; reference sheet "Project reference rates changed in another window ..." with EUR still in the box; fencing recipes "Recipe decisions need attention ... The recipe decision changed in another window ..." with Reload saved recipe decisions and header "Not saved: needs attention (the fencing recipes)"; component inventory the amber banner "The component inventory changed in another window ..." with Retry save and Replace with empty inventory; connection trial "Saved review changed in another session. Saving is blocked." with Retry restore and the unsaved text kept in view; export log the newer entry "newer-writer.json" listed with "Checked by Checker three" saved above it; workspace settings Manual off with the dark skin (the newer writer's field) still applied; framing defaults the Framing panel with stud size 70 x 35 and the newer values.
- Green `05` (after the way forward): the newer record on screen: project record titled "Newer revision from another writer"; price books "Newer rates from another writer"; design "Newer design from another window" with 2 levels; reference sheet NZD; connection trial the review note "Newer note from another writer"; export log the newer export entry and a sign-off form; workspace settings the dark skin; framing defaults the Framing panel; fencing recipes the Estimate screen (its header still says "Not saved: needs attention (the fencing recipes)", see observation 5; the check reads the reopened decision from the page); for drafts and project materials the picture is scrolled away from the changed field or scope list and the check's text and byte read carries the evidence.
- Green `06`: project record the "NEWER REVISION EXISTS" card with "Another window saved a newer revision of this project. Saving from this window is paused ..."; price books "Supplier library changed in another window. Saved rates were reloaded; review any pending import again."; design the red banner and greyed tools; workspace settings dark skin adopted with no click; framing defaults the Framing panel adopted.
- Red `04` and `05`, twelve stores, both sizes: the stale edit went through. 04 shows the project record listing "Item from window A" and "Item that must not overwrite", price books titled "Rename that must not overwrite", design with 3 levels, drafts 2026-10-23, project materials "Scope change that must not overwrite" ticked, reference sheet EUR, fencing recipes, component inventory and connection trial with no refusal text, export log with the sign-off but without the newer entry in the stored log, workspace settings and framing defaults without the newer field in the stored record (those two are read from the stored bytes, not from the picture); no refusal anywhere. 05 shows the newer record gone.
- Probe captures (both sizes, four files): window A after its stale clicks. The issue list shows "Issue from window A, first" (and, below the fold, the second) with no newer-writer issue; the presentation shows "Viewer comments - 2": "Comment from window A, first" and "Comment from window A, second" and not the newer writer's; the header reads "Saved on this device"; no warning anywhere.

## What I relied on

- The page text and stored bytes read by each check (`browser/*.json`), not the pictures alone; the pictures are for reading.
- `git hash-object` against `git rev-parse HEAD:<path>` for each restore, the served-guard token check, and `git status` / `git diff -- src` empty before and after.
- Source read to choose what to break and what text to wait for: `persistence.ts`, `priceBooks.ts`, `architect/persistence.ts`, `draftStorage.ts`, `projectMaterialsPersistence.ts`, `referencePriceSheet.ts`, `fencingRecipePersistence.ts`, `inventoryPersistence.ts`, `connectionTrial.ts`, `exportLog.ts`, `projectWorkspaceSettings.ts`, `framingDefaultsStore.ts`, `framingDefaults.ts`, `modelIssues.ts`, `modelComparison.ts`, `modelPresentation.ts`, `buildingAppearance.ts`, `ModelReviewControls.tsx`, `SourceBuildingViewer.tsx`, `BomPanel.tsx`, `Studio.tsx`, `store.ts`.
- The Q-12 unit suite (`src/studio/persistence/adversarialStores.test.ts`) for the stores not walked here.

## Limits

- The newer record is written into storage by the harness (by hand, or by the app's own writer run in a second page), standing in for another tab on an older build with no lease. A real second build was not run.
- Not walked in a browser: bill of materials state, source takeoff, sheet references, model federation alignment, recorded model view (reasons above). The four defective stores were probed with the stale journey only, not the lease journey.
- The component inventory journey edits through the store's own action, not a click, because no screen control saves it.
- In the cas variant the old window's `storage` events are swallowed so the save-path guard is what is tested. With events delivered, only the project record, price books and design show a notice, and workspace settings and framing defaults adopt the newer record at once; drafts, project materials, reference sheet, fencing recipes, component inventory and connection trial learn only when their next save is refused. The 3D review stores do not react at all.
- The merge stores (export log, workspace settings, framing defaults) lose nothing of the newer writer's content, but a field changed in both windows is last-writer-wins by design; I tested a field only one side changed.
- The drafts guard compares the per-worksheet revision and the library generation, not the whole library: a writer that changed a different worksheet is merged by design. My newer record bumps the same worksheet.
- The reference price sheet compares stored bytes and has no numeric revision; the others have one or compare bytes.
- Chromium only, the Web Locks path, the dev server; no BroadcastChannel fallback, no production build, no native app, no other browser. Desktop 1280x800 and tablet 834x1112 only.
- The "huge" self-walk (an 8 MB payload, a 2000 character field) was not repeated in the browser; Q-12 covers the 8 MB hostile payload at unit level.
- The final-chain captures were read on contact sheets, not one by one at full size (see above).
- The two harness files contain a few non-ASCII characters only inside the `clean()` regex literals (the baseline is an unchanged copy of the 2026-10-22 file; editing mine would change the harness hash the evidence records). All proof text, JSON and logs in this folder are ASCII; the probe writes its stored archives as `\u` escapes.

## Self-walk (empty, duplicate, huge, reload)

- **Empty:** `lease-empty-store-untouched-by-second-window`, twelve stores, both sizes: the second window opens with no saved record for nine of the stores and creates none; the project record, the fencing recipes and the component inventory already have a record at that point (the app writes one on open) and it is unchanged.
- **Duplicate:** `cas-repeat-attempt-preserved` and `merge-repeat-keeps-newer`: the refused (or merged) edit is made a second time. Clicked and refused again: price books, design, reference price sheet, fencing recipes (and, through the store action, component inventory); merge stores: the second edit is made and the newer content stays. Not clickable because the notice replaces or disables the control: project record, drafts, project materials and connection trial; the check records "could not be clicked" and the bytes stay the newer record.
- **Huge:** not walked here (see Limits).
- **Reload:** `cas-reload-adopts-newer` and `merge-reload-shows-both`: the way forward the app offers works (its own reload button where it has one, else a page reload) and the window then shows the newer record. A reload of the window that holds the lease releases it and the waiting read-only window takes it (by design), so the harness closes the stand-in window first.

## Observations (not fixed)

1. **The defect above.** No other store silently overwrote.
2. After a refused write only the project record ("Not saved: needs attention"), the design ("... (the design)") and the fencing recipes ("... (the fencing recipes)") move the project header; price books, drafts, project materials, reference price sheet, component inventory and connection trial refuse in their own panel and leave the header at "Saved on this device". A person looking only at the header would not see the refusal.
3. Closing or reloading the lease holder hands the project to a waiting read-only window without anyone clicking. That is the lease working as built.
4. In development runs a window had not become ready 90 s after a Take Over click twice (first pass) and once for the workspace settings at tablet width in an early chain (the preference buttons are not on the Estimate screen at 834 px; I moved that journey to the Takeoff plan preview, which has them at both sizes). Not recurring in the final chain (0 retries at both sizes).
5. After "Reload saved recipe decisions" the header still reads "Not saved: needs attention (the fencing recipes)" (visible in the green 05 captures of the fencing recipes at both sizes); loading the saved copy does not clear the module's failure mark, only the next successful save does. Cosmetic: the data is the newer record.
6. In the connection trial, after the window's own successful save the screen shows "The saved review changed while you were typing. Your unsaved text is kept here: ..." (green 03 and the red 04 captures). The text shown is the text that was just saved. Not a data problem; noted because it reads as a conflict that did not happen.

## Proposed register wording (for the chief)

The whole acceptance sentence is **not** demonstrated. Suggested B-12 update:

"Two windows, real clicks, desktop and tablet (proof/growth/2026-11-04-b12-two-window-modules, HEAD 4e53382bd): twelve saved stores (project record, price books, design, industry drafts, project materials, reference price sheet, fencing recipe decisions, connection trial, export log and sign-off, workspace settings, framing defaults, and the component inventory through its store action) keep a newer record safe from a stale window: nine refuse in their own words and keep the newer bytes byte for byte, three re-read and merge, and each goes red when its one guard is removed (12 of 12, both sizes). DEFECT: the 3D model issues, the model revision history, the 3D presentation record and the viewer appearance replace a newer record with the stale window's list, silently (modelIssues.ts:174, modelComparison.ts:173, modelPresentation.ts:127, buildingAppearance.ts:216; the screens do not listen for other windows); not fixed. Remaining: fix those four writers and re-run; the bill of materials state (no web control writes it), source takeoff (Altitude sample only), sheet references (no writer), model federation alignment and recorded model view were not walked; the newer record is written by the harness, not a second build; after a refused write six stores leave the project header at 'Saved on this device'. Chromium and the dev server only; no production, native or customer-data claim."

B-12 stays partial, and with a defect in a store that holds a person's review work I would not tick it.

## Files

`browser/b12-baseline.mjs` (unchanged copy), `browser/b12-two-window-modules.mjs`, `browser/b12-model-review-probe.mjs`, `browser/run-all.sh` (the chain I ran: baseline, green desktop and tablet in parallel, the probe, then the twelve reds in turn), `browser/baseline.json` and `.log`, `browser/green-desktop|tablet.json` and `.log`, `browser/probe-model-review.json` and `.log`, `browser/red-<store>.json` and `.log`; captures in `runs-baseline/`, `runs-green-desktop/`, `runs-green-tablet/`, `runs-probe-model-review/`, `runs-red-<store>/` (188 PNG in all). Captures were filed with `node C:/repos/xray-coordination/shot-filer.mjs ... --row B-12 --apply`.

Pin: Code commit `4e53382bd3c36b06054b7329244a041ed3f6ee95`. Code: `src/studio/persistence/workspaceSessionManager.ts`; `src/studio/persistence/workspaceLock.ts`; `src/studio/persistence.ts`; `src/studio/persistence/workspaceLock.test.ts`; `src/studio/persistence/workspaceSessionManager.scope.test.ts`; `src/studio/pricing/priceBooks.ts`; `src/studio/architect/persistence.ts`; `src/studio/industries/draftStorage.ts`; `src/studio/projectMaterialsPersistence.ts`; `src/studio/pricing/referencePriceSheet.ts`; `src/studio/fencingRecipePersistence.ts`; `src/studio/construction/inventoryPersistence.ts`; `src/studio/construction/connectionTrial.ts`; `src/studio/exportLog.ts`; `src/studio/projectWorkspaceSettings.ts`; `src/studio/framingDefaultsStore.ts`; `src/studio/modelIssues.ts`; `src/studio/modelComparison.ts`; `src/studio/modelPresentation.ts`; `src/studio/buildingAppearance.ts`; `src/studio/ModelReviewControls.tsx`. Re-proof: proof/growth/2026-11-04-b12-two-window-modules/README.md.
