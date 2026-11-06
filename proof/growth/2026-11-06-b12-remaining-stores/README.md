# B-12 Concurrent edit protection: the stores the earlier walks did not reach (federation, recorded view, BCF issues, capabilities checklist, part location details), found losing a newer record silently, fixed, walked with two windows (wk-b12, 2026-11-06)

Requirement: **B-12 Concurrent edit protection** - "Stale writer cannot silently overwrite a newer revision."

Earlier proof this builds on: `proof/growth/2026-10-22-b12-concurrent-edit-protection/` (project record), `proof/growth/2026-11-04-b12-two-window-modules/` (twelve stores walked; four defective 3D review stores found) and `proof/growth/2026-11-05-b12-model-stores-fix/` (those four fixed; 16 stores protected). Their Remaining lines named five stores not walked (bill of materials state, source takeoff, sheet references, model federation alignment, recorded model view) and said the last two "probably" lose a newer record "by reading". This package runs them, finds that they do, finds three more stores of the same shape that no list named, fixes all five, and walks the whole module table. Jev review is pending; nothing here claims approval or a production, native or customer-data result.

## Result in one paragraph

Before the fix, a stale window's next real click replaced a newer record with no word in the saved model alignment, the recorded model view, the BCF issue store and the capabilities checklist (and, by the same writer shape, the part location details), at desktop 1280x800 and tablet 834x1112. After the fix, with a writer that holds no lease storing a NEWER record and the old window then making one more real click of the same kind: the BCF store and the checklist keep BOTH windows' work and say so in one sentence; the alignment, the recorded view and the location details REFUSE the stale write, leave the newer bytes exactly as they were (read back by the harness's own reader), show the newer record, keep what the person typed and say what happened and what to do; the same click then goes through. **Green: 51 of 51 checks at each size, 0 browser errors.** Expected red: removing each of the ten guards one at a time turns exactly the declared checks red at both sizes and the source is restored byte for byte (two declared sets were one check short and were corrected after the first run, both runs kept). The earlier 16 stores re-run unchanged: baseline PASS, the twelve-store harness 200 of 200 per size, the four-store model review harness 24 of 24 per size. R-12's harnesses re-run on this tree: explicit alignment 22 of 22 per size, alignment backup 7 of 7 per size; the federation views harness (10 checks) fails at a race of its own in 14 of 14 unchanged runs (it also fails on the integration tip's panel) and passes 10 of 10 per size in a derived copy that changes one wait line (see `proof/growth/2026-11-06-b12-reprove-R-12/README.md`). B-12's whole sentence is now demonstrated for 21 stores walked with two windows and a real click (the 16 earlier, the five here) plus the sheet organisation walk; it is **not** demonstrated for the whole app (listed in the module table and under Limits and Owner questions).

## Analysis first: is the sentence already met, store by store?

I read the acceptance sentence on its own ("a stale writer cannot SILENTLY overwrite a newer revision": a refusal, or a merge that keeps both, passes; a quiet replacement fails) and listed every place the app keeps a person's work: the register of storage keys in `src/` (every `setItem`), the Q-12 list of data stores (`src/studio/persistence/adversarialStores.test.ts`, which says which key families are data and which are preferences), and the project backup's module list. For each store: its writer, whether a screen can write it, what a stale window's next write does, and whether a browser run has shown it.

Decision, before building anything: **not already met.** A first probe (`browser/b12-remaining-probe.mjs`, results `browser/probe-desktop.json`, `probe-tablet.json`, both sizes, real clicks, the same scenario as the earlier walks) showed that a stale window's next click replaced a newer record with no word in **four** stores no earlier walk had reached: the saved model alignment (Save alignment), the recorded model view (Record camera), the BCF issue store (Create issue; the newer topic was gone) and the capabilities checklist (a tick; the newer tick was gone). A fifth, the part location details (Save location details), has the same writer shape (a whole-record replace from the dialog's own copy); I did NOT probe it in the browser on the tip. The evidence that it loses a newer record without a guard is the unit stub (red) and the `location-guard` expected-red run below (the guard removed: the newer details are replaced, six checks red at both sizes).

Module table. "Refuses" = the stale write is not made, the newer bytes stay, the person is told. "Merges" = the change is applied to the record as stored now, both windows' work is kept, the person is told. Walked = a browser run with two windows and a real click, both sizes.

| Store | Where a person writes it | Protection | Walked |
|---|---|---|---|
| project record | Takeoff, Add item | refuses (compare-and-swap) | 2026-10-22, 2026-11-04, re-run here unchanged |
| price books | Estimate, import, rename | refuses | 2026-11-04, re-run here |
| design | Design | refuses | 2026-11-04, re-run here |
| industry drafts | Estimate, worksheet | refuses | 2026-11-04, re-run here |
| project materials (IndexedDB) | Takeoff, Source documents | refuses | 2026-11-04, re-run here |
| reference price sheet | Settings, Price sheets | refuses | 2026-11-04, re-run here |
| fencing recipe decisions | Estimate, Accept assumption | refuses | 2026-11-04, re-run here |
| connection trial | Takeoff, Save connection review | refuses | 2026-11-04, re-run here |
| export log and sign-off | Checks, Evidence & exports | merges (re-reads at write) | 2026-11-04, re-run here |
| workspace settings | plan preview buttons | merges | 2026-11-04, re-run here |
| framing defaults | Settings, Framing | merges | 2026-11-04, re-run here |
| 3D model issues | Visualise, 3D issues | merges | 2026-11-05, re-run here |
| 3D model revision history | Visualise, Save current revision | merges | 2026-11-05, re-run here |
| 3D presentation record | Visualise, Start presentation | refuses | 2026-11-05, re-run here |
| viewer appearance | Visualise, Visual settings | refuses | 2026-11-05, re-run here |
| **saved model alignment (federation)** | Visualise, Federate model extents, Save alignment | **refuses (new)** | **this package** |
| **recorded model view** | Renders, Record camera | **refuses (new)** | **this package** |
| **BCF issue store** | Design, BCF issues, Create issue / Add comment / Import | **merges (new)** | **this package** (create and comment; import by unit test) |
| **capabilities checklist** | Settings, Administration, Capabilities & live checklist | **merges (new)** | **this package** |
| **part location details** | Takeoff, Quantities & components, Locate this part, Save location details | **refuses (new)** | **this package** |
| sheet organisation (rename, move, archive) | Drawings, Manage sheets | refuses (already: `saveSheetLifecycle` compares the stored record with the window's, inside the key's Web Lock) | **this package** (walked, not changed; no earlier two-window run) |
| component inventory | no screen control writes it | refuses (store action only) | 2026-11-04 via the store's own action (not a click) |
| bill of materials state | no web control writes it ("Generate BOM" is desktop only) | refuses (`bomPersistence.ts` stale revision compare) | not walked: no web click; unit level (Q-12) |
| source takeoff | screen only for the Altitude sample drawing (not a public fixture) | refuses (compare in `altitudeTakeoff.ts`) | not walked: the standing rule is synthetic fixtures only |
| sheet references | no writer on any screen | n/a | no write to walk |
| support tickets | Settings, Report a problem | merges (re-reads at every write) | by reading; not walked |
| project library (create, rename, delete, recycle) | Project menu | refuses (`expectedRaw` in the recycle bin writers; project switch under a Web Lock) | not walked here; B-01 to B-04 own it |
| architect undo history | Design (autosave of the window's own undo and redo stacks) | not a record another window's work depends on: it carries `baseRevision` and is only that window's own undo list | not walked |
| rule-set selection (information requirements), 3D section box and part visibility | Checks, Visualise | **not protected: last writer wins.** Q-12 lists the rule-set selection as "not a data store" (losing it costs choosing again); the section and visibility record is viewer state per design revision | not walked; see Owner questions |
| layout and preference keys (rail widths, panel positions, units, last pane, ...) | various | last writer wins by design | not walked |

## What I changed (six commits on `feature/proof-b12-b13-1106`, in the order the chief set; f is a test-only fix found by the unit expected-red run)

Cut from the integration tip `b16dee271`. Each commit's expiry was checked with BOTH `node scripts/proof-expiry.mjs --register` and `node scripts/proof-expiry.mjs` (package method) after it was committed; before each hook-in I also judged it against the working tree with a helper that applies the same rules (`wholists`/worktree expiry script in my scratchpad, not part of the repo).

| Commit | What | Files | Rows it expires |
|---|---|---|---|
| a `6472cf0fd` | NEW `staleRecordGuards.ts` (BCF merge, capabilities merge, the single-record rule) and its 14 tests (7 red against a stub of the tip's behaviour, `unit/stub-of-tip-behaviour.ts`, `unit/unit-red-on-tip.txt`; 14 of 14 green) | `src/studio/staleRecordGuards.ts`, `src/studio/staleRecordGuards.test.ts` | none (no ticked row lists them; `lastSeenStoredBytes.ts` is reused, not edited) |
| b `77da1dcef` | BCF panel applies each change to the stored store; capabilities checklist sets each tick on the stored ticks; the location dialog refuses a save over details it did not read; 3 screen tests (red on the tip, green) | `src/studio/architect/BcfIssuesPanel.tsx`, `src/studio/CapabilitiesChecklist.tsx`, `src/studio/ComponentLocationMaps.tsx`, `src/studio/staleRecordGuardsScreens.test.ts` | none (`--register` 0 expired, package 0 expired) |
| c `c831a749e` | the saved model alignment refuses a save over an alignment another window saved | `src/studio/ModelFederationControls.tsx` | **R-12** (register method only; package method 0) |
| d `15a729c44` | the recorded model view refuses a recording over a record another window stored; light `singleRecordGuard.ts` so this core module does not import the BCF exchange | `src/studio/modelViewSnapshot.ts`, `src/studio/singleRecordGuard.ts`, `src/studio/staleRecordGuards.ts` (re-export only) | **R-08 and R-07** (package method; `--register` still R-12 only) |
| e `6e3f40bcd` | the kept-ticks sentence padded like the error line beside it (found by reading the first green capture) | `src/studio/CapabilitiesChecklist.tsx` | none |
| f `3bd486f59` | the camera test for a window that only READ the stored record no longer lets the window's own earlier write stand in for the read (found by the unit expected-red run); test only | `src/studio/staleRecordGuardsCamera.test.ts` | none |

Not touched: `modelReviewConcurrency.ts` (R-10 and R-13 list it), `SourceBuildingViewer.tsx`, `editingFeedback.ts`, `persistence.ts`, `recoveryJournal.ts`, `workspacePanels.css` (Z-13 lists it; the one new sentence uses inline padding instead).

Final official expiry output on the tip (`6e3f40bcd`): `node scripts/proof-expiry.mjs --register`: 74 ticked rows outside the pricing-rows package, 73 current, 1 expired: **R-12** (`src/studio/ModelFederationControls.tsx` changed since `77b3fc60`). `node scripts/proof-expiry.mjs`: 24 verified rows, 22 current, 2 expired: **R-08** and **R-07** (`src/studio/modelViewSnapshot.ts` changed since `c4e1208f`). No other row.

Which rule for which store, and why (the same rules as the 2026-11-05 fix, so the app behaves one way):

- **BCF issues (merge).** A list of topics with comments: the screen no longer builds the next store from its own copy; it hands over the CHANGE (a new topic, a comment on a topic, an imported package). `applyBcfChange` reads the stored store at that moment, applies the change to it with the app's own functions (`addBcfComment`, `mergeBcfIssues`), saves, and hands the screen what is stored; `keptOthers` says the stored store was not the one the screen showed, and the panel then says "Another window saved changes to the BCF topics while this one was open. They were kept and are shown with your change." A comment on a topic that is no longer stored says so and writes nothing. Unreadable stored bytes are never replaced and a refused write leaves the bytes as they were (both unit-tested). The create form now keeps its typed title when a save fails (it used to clear it).
- **Capabilities checklist (merge).** `applyCapabilityTick` sets one tick on the ticks as stored now; the sentence is "Another window ticked other items while this one was open. Those ticks were kept and are shown with yours."
- **Saved alignment, recorded view, location details (refuse).** Each is ONE record, so a stale write is refused: the window remembers the bytes it last read or wrote under the key (`lastSeenStoredBytes.ts`, the same memory the viewer appearance uses), a save over other bytes is not made, the screen reads the newer record again, and the person is told in a sentence that says what happened and what to do. The typed work stays in its box; the next click builds on the newer record. The alignment panel shows the newer saved alignment in its Saved alignment card; the Render page shows the newer record; the location dialog prints the newer details under the box ("Saved in the other window: ...").

## What I ran

Clone `C:/repos/xray-engine-w-reprove`, branch `feature/proof-b12-b13-1106` cut from `b16dee271`. Dev server `vite dev` on 127.0.0.1:8128 started by me from this clone (node PID 50812 `...\node_modules\vite\bin\vite.js dev --host 127.0.0.1 --port 8128`, created 06/11/2026 18:33:07, background task handle `by8shf34k`; kept running afterwards because the B-13 work continues in the same clone on the same port; it is stopped at the end of that work after the identity of the process (PID, creation time, command line) is checked again). Headless Chromium driven by Playwright (installed, nothing installed or upgraded), one browser context per run with two pages on one profile (they share localStorage and the Web Lock), Playwright locator clicks and typing, native select choice (no tap). `source.commit` in every browser evidence file is `6e3f40bcd` with `source.changes` empty before and after (`git status -- src`); the later commit `3bd486f59` changes one unit test file only.

1. **Probe on the tip** (`browser/b12-remaining-probe.mjs`, `probe-desktop.json`, `probe-tablet.json`, run at `b16dee271` plus nothing): the four stores lose a newer record at both sizes (`bytesKeptExactly: false`, `newerIssueStillStored: false`, `textMentionsOtherWindow: false`).
2. **Unit, test first** (`unit/`): `staleRecordGuards.test.ts` against a stub that reproduces the tip's behaviour behind the new function names: 7 of 14 red (`unit/unit-red-on-tip.txt`); the real module 14 of 14 green (`unit/unit-green-new-suite.txt`). The screen tests: 3 of 3 red on the tip's three screens (`unit/unit-screens-red-on-tip.txt`), the federation screen test red on the tip's panel (`unit/unit-federation-screen-red-on-tip.txt`), the camera suite 2 of 5 red on the tip's `modelViewSnapshot.ts` (`unit/unit-camera-red-on-tip.txt`); all green after the hook-ins. Final: **24 of 24** in the three suites at commit f (`unit/unit-green-final.txt`; `unit/unit-green-d.txt` was the run at commit d). `npx tsc --noEmit` exit 0 after every commit. Related existing suites (capabilities storage, Q-12 adversarial stores, BCF exchange, federation, model view snapshot, recorded view PNG, adversarial cancel files): all green.
3. **New journeys** `browser/b12-remaining-stores.mjs` (harness SHA-256 `b663341b...` for the final greens): window A (holds the lease; its `storage` events muted so the save path's own guard is all that is tested) saves by real clicks; a second page B (no lease, read-only) stores a NEWER record with the app's plain writer; A makes one more real click. Single records in two phases: PHASE 1 A had only READ (the panel mounted with nothing saved) and B stores the first record; PHASE 2 A had WRITTEN and B stores a record over A's. Checks read page text and the stored bytes (`localStorage.getItem` in the page, compared as strings with what B stored). Per size: federation 11, camera 11, BCF 9, capabilities 6, location 11 (own context, the bundled Ruffles sample), sheet organisation 3 (own context; already refuses) = **51**.
4. **Expected red**, ten layers, `--expect-red=<layer>` (`run-red.sh`, `run-red-rerun.sh`): the harness refuses to start when `git status` shows a change outside this folder or in `src`, makes ONE single-line break, waits until the dev server serves the module without the guard, runs both sizes, restores the file from the bytes it read first, and requires at each size exactly the declared checks to fail.
5. **The earlier B-12 harnesses, copied unchanged** (`cmp` identical): `b12-baseline.mjs`, `b12-two-window-modules.mjs`, `b12-model-stores-fix.mjs`.
6. **R-12's three harnesses, copied unchanged**: in `proof/growth/2026-11-06-b12-reprove-R-12/`.
7. **Look-only at 390x844 and 820x1180** (`--look`): the same journeys, checks recorded and never failing the run; the multi-view-audit frame cannot host the app headless (`$_TSR`, see memory), so these are plain viewports.
8. **Unit expected red** (`unit/unit-expect-red.mjs`, `unit/unit-expect-red.json`): eleven one-line breaks.

## Results

Green (`browser/green-desktop.json`, `green-tablet.json`; logs beside them; captures `runs-green-desktop/`, `runs-green-tablet/`, 11 per size): **PASS 51 of 51 at desktop 1280x800 and 51 of 51 at tablet 834x1112**, 0 retries, 0 browser errors.

What each store showed (the same at both sizes). "Newer" is the record B stored.

| Store | A's stale click | Stored bytes | Screen | Next click |
|---|---|---|---|---|
| Saved alignment, phase 1 (A had only read) and phase 2 (A had saved) | Save alignment | the newer record, byte for byte | the sentence "The saved alignment changed in another window, so this alignment was not saved and the newer one was kept. The newer saved alignment is shown now; calculate and save again if yours is still needed." and the Saved alignment card now showing the newer record; A's typed versions kept | Save alignment again stores A's alignment |
| Recorded view (both phases) | Record camera | the newer record, byte for byte | "The recorded camera for this drawing changed in another window, so this recording was not saved and the newer one was kept. The newer record is shown now; record again if you still want this view." and the Render page showing the newer record's note; the typed note kept | Record camera again stores A's view |
| BCF issues | Create issue; then Add comment | both windows' topics (three), the newer topic equal to what B stored, B's comment on the shared topic kept; then A's comment AND B's second comment on the next topic | "Another window saved changes to the BCF topics while this one was open. They were kept and are shown with your change." above a list of all three topics | n/a (merged) |
| Capabilities checklist | a tick | both windows' ticks (three) | "Another window ticked other items while this one was open. Those ticks were kept and are shown with yours." with all three boxes ticked | n/a (merged) |
| Location details (both phases) | Save location details | the newer details, byte for byte | "This part's location details changed in another window, so yours were not saved and the newer ones were kept. The newer details are shown below. Save again to replace them with what is in the box." and "Saved in the other window: notes: ..." under the box; the typed note kept | Save location details again stores A's note |
| Sheet organisation (already guarded) | Move sheet | the newer record, byte for byte | "Sheet organisation changed in another window. Reload the list before trying again." in the sheet register (which has a Reload list button; I did not press it) | not walked |

Earlier harnesses, unchanged, on this tree (`browser/baseline.json`, `prev-modules-desktop.json`, `prev-modules-tablet.json`, `prev-model-desktop.json`, `prev-model-tablet.json`): baseline PASS; twelve-store harness **200 of 200 at each size** (each size recorded one retry of the run's start, not a check: the first attempt at desktop "the app did not become ready" and at tablet `net::ERR_NO_BUFFER_SPACE` from the browser's connection to the dev server; no check discarded by me); four-store harness **24 of 24 at each size**. So the 16 earlier stores still protect a newer record after these five commits.

Expected red, ten layers (`browser/red-<layer>.json` and `.log`, captures `runs-red-<layer>/`). The "red" column is the checks that failed; "pass/total" is the passing checks of the checks run (the same at both sizes). Each JSON records `restore.sha256Equal: true`, `restore.blobEqual: true` (`git hash-object` equals the HEAD blob), `restore.diffStatAfter: ""`, `servedWithBreak: true`, `servedRestored: true`.

| Layer (one-line break) | File | Checks that went red at both sizes | pass/total |
|---|---|---|---|
| `federation-guard`: the save does not go through `writeUnlessChangedElsewhere` | `ModelFederationControls.tsx` | `fed1-refusal-shown`, `fed1-newer-bytes-preserved`, `fed1-screen-shows-newer`, `fed2-refusal-shown`, `fed2-newer-bytes-preserved`, `fed2-screen-shows-newer` | 5/11 |
| `federation-read`: the bytes read are not remembered | `ModelFederationControls.tsx` | the three phase 1 checks and `fed2-way-forward-saves` (a refused window that never remembers the newer bytes is refused for ever) | 7/11 |
| `camera-guard`: the recording does not go through the check | `modelViewSnapshot.ts` | `cam1-` and `cam2-` refusal, bytes, screen (six) | 5/11 |
| `camera-read`: the bytes read are not remembered | `modelViewSnapshot.ts` | the three phase 1 checks and `cam2-way-forward-saves` | 7/11 |
| `bcf-merge`: the stored store is not re-read | `staleRecordGuards.ts` | `bcf-newer-topic-kept`, `bcf-newer-comment-on-shared-topic-kept`, `bcf-screen-shows-all`, `bcf-kept-note-shown`, `bcf-comment-keeps-both`, `bcf-comment-kept-note-shown` | 3/9 |
| `capabilities-merge`: the stored ticks are not re-read | `staleRecordGuards.ts` | `caps-newer-tick-kept`, `caps-screen-shows-all`, `caps-kept-note-shown` | 3/6 |
| `location-guard`: the save does not go through the check | `ComponentLocationMaps.tsx` | `loc1-` and `loc2-` refusal, bytes, screen (six) | 5/11 |
| `location-read`: the bytes read are not remembered at mount | `ComponentLocationMaps.tsx` | the three phase 1 checks | 8/11 |
| `sheets-guard`: the stored sheet organisation is not compared | `sheetLifecycle.ts` | `sheets-refusal-shown`, `sheets-newer-bytes-preserved` | 1/3 |
| `shared-compare`: the stored bytes are not compared with what the window read | `lastSeenStoredBytes.ts` | all eighteen refusal checks of federation, camera and location (run with BCF and capabilities too: their checks stay green) | 30/48 |

**Two declared sets were one check short.** The sets were written from reading the code before the runs. For `federation-read` and `camera-read` the run showed one more red check each (`fed2-way-forward-saves`, `cam2-way-forward-saves`): the same line also remembers the newer bytes after a refusal (a refusal reads the newer record again), so without it a window that was refused once is refused for ever. I kept both first runs (`browser/red-federation-read-attempt1-PREDICTION-INCOMPLETE.json` and `.log`, `red-camera-read-attempt1-...`, captures `runs-red-*-attempt1-PREDICTION-INCOMPLETE/`), corrected the two lists with the reason in the harness (`browser/harness-change-two-declared-red-sets.diff` is the whole change), re-ran those two layers and then both green runs so that the final greens carry the final harness. The other eight red runs were made with the previous harness file (SHA-256 `df783f4f...`); the file differs only in those two declared lists. The unit-level run had the same two corrections (below).

Unit expected red (`unit/unit-expect-red.json`, **ALL-RED-AS-PREDICTED**, eleven breaks over the three suites, 24 tests): BCF store not re-read (4 red), checklist not re-read (1), the single-record compare removed in `singleRecordGuard.ts` (5) and in `lastSeenStoredBytes.ts` (5), the camera guard bypassed (2), the camera read not remembered (2), the camera prune not forgotten (1), and the four screens (BCF panel, checklist, location dialog, federation panel: 1 each). The first attempt (`unit/unit-expect-red-attempt1-PREDICTIONS-INCOMPLETE.json`) had two mismatches: the BCF break also turned the "unreadable stored bytes are never replaced" test red (the re-read is also what keeps unreadable bytes from being replaced), and the camera read-remember break turned the way-forward test red but not the "only read" test, because that test let the window's own earlier write stand in for the read. I fixed the test (commit `3bd486f59`, the camera "only READ" test now makes the record through another storage object) and corrected the declared sets; every break was restored byte for byte (`restored.blobEqual`, `srcClean`).

Look-only (`browser/look-phone.json`, `look-tablet2.json`, captures `runs-look-phone/phone-390x844/`, `runs-look-tablet2/tablet-820x1180/`): all 51 checks satisfied at both viewports and the sentences wrap inside the window.

## What I read myself

I opened the following captures one by one at full size, from the final runs: desktop 1280x800: federation `01a`, `01b`, `02a`, `02b`; camera `04`; BCF `05`; capabilities `06`; location `07`, `08`; sheets `09`. Tablet 834x1112: federation `01a`, `02b`; camera `03`, `04`; BCF `05`; capabilities `06`; location `08`; sheets `09`. Look-only: phone 390x844 federation `01b`, camera `03`, location `07`, capabilities `06`, BCF `05`; tablet 820x1180 federation `02b`. R-12 re-proof: see its README. What I read in them: the sentences are legible and complete at every size; the kept-ticks sentence first sat outside the dialog's content margin, which I fixed (commit e) after reading the first capture; at 834 px the BCF capture shows the notes but the topic list is below the visible area (the count three is read from the page text); at 390 px the camera sentence's first line sits just under the sticky header.

Not opened, so relied on the checks that read page text and stored bytes: desktop `03` of the final run and tablet `01b`, `02a`, `07` (their twins from the first green run were opened with the same assertions), look-only phone `02a`, `02b`, `04`, `08`, `09` and tablet2 `01a`, `01b`, `02a`, `03` to `09`, and all red captures (every red claim rests on the checks, not the pictures). The 200-per-size twelve-store and 24-per-size model review captures are the unchanged harnesses' own; I did not re-read them.

## What I relied on

The page text and stored bytes read by each check (`browser/*.json`), not the pictures alone; `git hash-object` against the HEAD blob for each restore; the served-guard token check; `git status -- src` clean before and after; `node scripts/proof-expiry.mjs --register` and `node scripts/proof-expiry.mjs` after every commit; source read to choose the rules (`bcfExchange.ts`, `capabilitiesChecklistStorage.ts`, `modelFederation.ts`, `modelViewSnapshot.ts`, `componentLocation.ts`, `sheetLifecycle.ts`, `SheetManager.tsx`, `lastSeenStoredBytes.ts`, `modelReviewConcurrency.ts`, `adversarialStores.test.ts`).

## Limits

- The newer record is stored by the harness with the app's own plain writers (or, for the capabilities checklist, the app's plain `saveCapabilitiesChecklist`), standing in for another tab on an older build with no lease. A real second build was not run (a second build cannot share this origin's storage while the dev server serves one tree). Window A's `storage` events are muted, so the save path's own guard is all that is tested; with events delivered none of the five screens listens for them, so nothing changes on screen until the next click (the same as the four 3D review stores). I did not run that variant.
- The lease journey (second window read-only, Take Over) was not repeated for the five new stores; it is unchanged code and the earlier twelve-store lease journeys still pass here.
- Same-field edits in two windows are last-writer-wins by design where the store merges (two ticks of the same box, two comments typed at once are both kept; the same topic's status is not editable in the BCF panel).
- A window that wrote or read a key remembers those bytes. Anything else in the SAME window that changes the key (a backup restore, a project delete that removes it) makes the window's next save of that single record look like another window's: it is refused once, the newer (restored) record is shown, and the next click goes through. For the recorded view the prune of records of drawings no longer in the project forgets the bytes, so a re-recorded view after a prune is not mistaken for another window's (unit-tested).
- BCF import was proved at unit level (merge into the stored store, both windows' root files kept), not in the browser: the browser journey creates topics and comments by real clicks.
- Non-ASCII text: `browser/b12-remaining-stores.mjs` has a few non-ASCII characters inside the regex literals of its `clean()` (like its unchanged ancestors `b12-baseline.mjs` and `b12-two-window-modules.mjs`); editing it would change the harness hash every result records, so I left it. The raw test-reporter outputs in `unit/*.txt` and the R-12 harness JSON were ASCII-escaped (backslash-u escapes) after their runs; nothing else about them changed. The README, the evidence JSON written by the new harness and the unit script are ASCII.
- Chromium only, the dev server (vite dev), no production build served, no native app, no other browser. Desktop 1280x800 and tablet 834x1112; the 390x844 and 820x1180 look-only runs are separate (below).
- The Ruffles sample (a bundled model with its source PDF) is the source for the location and sheet organisation journeys, as in the earlier component and recorded-view proofs; no customer plan is used.

## Self-walk (empty, duplicate, huge, reload)

- **Empty:** every single-record journey starts from an empty store (phase 1 is a window that read nothing and another window then saved the first record: it is refused); unit tests cover a first BCF topic, a first tick, a first alignment and a first recording into an empty store and that bytes are the same as before.
- **Duplicate:** a BCF topic with the same GUID replaces rather than repeats (unit); a tick set twice is stored once as `true`, unticked as `false` (unit); saving the same alignment twice stores it twice with no refusal (unit: a window that wrote the record may write it again).
- **Huge:** the BCF store's size cap and the 2000-character location note are enforced by the existing validators and were not changed or run in a browser here.
- **Reload:** the way-forward click was read back from storage in the same page; a full page reload after a refusal was not run in this package for these five stores. The remembered bytes are held in memory only (never stored), so a reload starts a window with nothing remembered, as before.

## Observations (not fixed)

1. After every refusal and merge in these journeys the project header still reads "Saved on this device" (recorded as `observations` in the green JSON). The refusal is in the panel, not the header, as for every store before.
2. The sheet organisation refusal says "Reload the list before trying again." and the sheet register has a Reload list button; I did not press it, so whether it adopts the newer organisation was not run.
3. After a refused alignment, camera or location save the window is "current" again (it read the newer record) and its next click overwrites the newer record on purpose: that is the stated way forward, not a second refusal. A person who wants to keep the newer record must not click again.
4. The Render page's refusal sentence is the existing small blue monospace status text beside the buttons (`RenderStudio.tsx`), not a banner; at 1280 px it sits under the Record camera row.
5. The BCF create form used to clear the typed title and description even when the save failed; it now keeps them (stated above, a side effect of the merge change).
6. Rule-set selection (`xray:information-requirements`) and the 3D section/visibility record are last-writer-wins (Q-12 lists the first as "not a data store").

## Owner questions (for the chief; none decided here)

1. Are the saved model section box and part visibility, and the information-requirements rule-set selection, "revisions" for the sentence "Stale writer cannot silently overwrite a newer revision"? If yes, the same refuse rule applies (two small hook-ins; `modelSection.ts` is listed by R-03 and would expire it).
2. Is "the harness stores the newer record with the app's plain writer" accepted as "a writer without the lease (another tab on an older build)"? A real second build needs its own origin and so cannot share the storage.
3. Should the project header stop saying "Saved on this device" after a refusal? (Observation 1; every earlier B-12 package asked the same.)
4. Does "Reload list" in the sheet register adopt another window's organisation? (Observation 2: I did not press it; walking it is a small addition.)

## Rows that expire

Both methods, run after the commit that makes the change (`node scripts/proof-expiry.mjs --register` and `node scripts/proof-expiry.mjs`):

- commit c `c831a749e` (`ModelFederationControls.tsx`): **R-12** by the register method; none by the package method.
- commit d `15a729c44` (`modelViewSnapshot.ts`): **R-08** and **R-07** by the package method (both pinned at `c4e1208f`); the register method adds nothing.
- commits a, b, e, f: none by either method.

On the tip (`3bd486f59`): `--register`: 74 ticked rows outside the package, 73 current, 1 expired (R-12); package: 24 verified, 22 current, 2 expired (R-08, R-07). The chief re-proves R-12 (the re-proof folder in this delivery is ready), R-08 and R-07 at merge together with the archive-reader fix.

## Suites to register in `scripts/src-test-files.json`

`src/studio/staleRecordGuards.test.ts` (15 tests), `src/studio/staleRecordGuardsScreens.test.ts` (4 tests), `src/studio/staleRecordGuardsCamera.test.ts` (5 tests). Run directly: `node --experimental-strip-types --test <file>`; `node scripts/run-src-tests.mjs` will refuse until they are listed.

## Proposed register wording (the chief decides; nothing is edited here)

B-12 update: "2026-11-06 (wk-b12), code `3bd486f59`, desktop 1280x800 and tablet 834x1112, two windows, real clicks: five more stores that silently lost a newer record are fixed and walked: the saved model alignment, the recorded model view and the part location details refuse a write over a record another window saved (the newer bytes stay byte for byte, the screen shows the newer record and says what happened and what to do, the typed work stays, the next click goes through); the BCF issue store and the capabilities checklist apply each change to the record as stored, so both windows' work is kept, and one sentence says so; sheet organisation already refused and is now walked. 51 of 51 checks per size; ten guards removed one at a time turn exactly the declared checks red at both sizes (two declared sets corrected after the first run, both runs kept); eleven unit breaks the same; the earlier 16 stores re-run unchanged (baseline, 200 of 200 per size, 24 of 24 per size). Remaining: bill of materials state (no web control), source takeoff (Altitude sample only), sheet references (no writer), the rule-set selection and the 3D section/visibility record (last writer wins; owner question), a second real build as the other writer, the header after a refusal; Chromium and the development server only; no production, native or customer-data claim." R-12 re-proof: see `proof/growth/2026-11-06-b12-reprove-R-12/README.md`. R-12, R-08 and R-07 need re-pinning.

## Files

`browser/` the new harness (`b12-remaining-stores.mjs`, the probe `b12-remaining-probe.mjs`), the unchanged copies (`b12-baseline.mjs`, `b12-two-window-modules.mjs`, `b12-model-stores-fix.mjs`, `button-lib.mjs`), `run-all.sh`, `run-red.sh`, `run-red-rerun.sh`, `harness-change-two-declared-red-sets.diff`, evidence `probe-*`, `green-*`, `look-*`, `red-*` (and the two `-attempt1-PREDICTION-INCOMPLETE` pairs), `baseline`, `prev-modules-*`, `prev-model-*` `.json` and `.log`; `unit/` the stub, the red and green outputs, `unit-expect-red.mjs` and its two JSON files; captures in `runs-*` (filed with `node C:/repos/xray-coordination/shot-filer.mjs ... --row B-12 --apply`).


Pin: Code commit `3bd486f594fec39f45f010b55e516b93e6f9df87`. Code: `src/studio/staleRecordGuards.ts`; `src/studio/singleRecordGuard.ts`; `src/studio/lastSeenStoredBytes.ts`; `src/studio/modelViewSnapshot.ts`; `src/studio/ModelFederationControls.tsx`; `src/studio/architect/BcfIssuesPanel.tsx`; `src/studio/CapabilitiesChecklist.tsx`; `src/studio/ComponentLocationMaps.tsx`; `src/studio/sheetLifecycle.ts`; `src/studio/SheetManager.tsx`; `src/studio/staleRecordGuards.test.ts`; `src/studio/staleRecordGuardsScreens.test.ts`; `src/studio/staleRecordGuardsCamera.test.ts`. Re-proof: proof/growth/2026-11-06-b12-remaining-stores/README.md.
