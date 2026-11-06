# B-13 Storage failure recovery: the per-module walk with the browser's storage really full, and the nearly-full gap (wk-b12, 2026-11-06)

Requirement: **B-13 Storage failure recovery** - "Full disk/quota error preserves previous data and supports retry."

Earlier proof this builds on: `proof/growth/2026-10-22-b13-storage-failure-recovery/` (price book and project record), `proof/growth/2026-10-27-storage-proof/` and `proof/growth/2026-11-05-b13-indexeddb-full/` (a real IndexedDB quota through the DevTools protocol: the plan original, the site photo, the project material register; localStorage: the source takeoff, three saves), and Z-09 (the architectural design). This package walks the other modules that keep a person's work in localStorage, one throwaway browser profile per module and size, and adds the case the earlier runs could not see: a browser that is nearly full, not completely full. Branch `feature/proof-b13-1106`, cut from the delivered B-12 tip `c4bd89fba`. Jev review is pending; nothing here claims approval or a production, native or customer-data result.

## Analysis first: is the sentence already met, and how I treat the nearly-full case

I read the acceptance sentence as three things for each module a person can save into: (1) when the browser has no room, the person is told in plain words (never the raw exception, which names the API and the storage key); (2) everything stored before is byte for byte as it was, nothing half written; (3) after space is freed the same action stores the work (retry), and a reload keeps it.

**Decision: not met as one sentence for the whole app, and I do not claim "supports retry" from the full-storage runs.** The full-storage runs below pass for most modules, but:

- **The nearly-full case fails on the tip** (found by wk-b02 on the project record's recovery journal, reproduced here at both sizes, below). With the storage completely full the first journal write fails and nothing is left behind, which is why every full-storage harness passes; with 600 to 3000 characters free the journal entry fits but the before-image does not, the save is refused, and from then on Retry answers "A journalled save is already in flight. The new target was not written." and a reload opens "Editing paused". wk-b02 owns the fix (`recoveryJournal.ts`); I did not touch `persistence.ts` or `recoveryJournal.ts`. The nearly-full rows are **KNOWN-GAP rows in the harness: recorded, never counted as a pass or a failure**, so a green summary cannot hide them. When the fix is merged they can be re-run unchanged.
- Four modules lose the "plain words" or the "retry" half in files that ticked rows list (below, not fixed here). Two more modules printed the raw exception in files nothing lists; those two are fixed (below).
- A browser with no room left still accepts a rewrite of a record that does not grow, so for three modules there is no click that makes the browser refuse (below): not walkable by quota.
- "Full disk" here is browser quota exhaustion (owner question, still open since the B-13 and Z-09 packages); a real full disk and the native build were not run.

## What I changed

One commit, test first (`74297fffa`): `src/studio/architect/BcfIssuesPanel.tsx` (`safeMessage` goes through `plainStorageMessage`, and the panel's own "Existing saved issues were left unchanged." tail is not added when the sentence already says the previous copy is unchanged), `src/studio/ComponentLocationMaps.tsx` (the save's catch goes through `plainStorageMessage`), and a new suite `src/studio/staleRecordGuardsStorageFull.test.ts` (3 tests; 1 red on the tip, 3 of 3 green: `unit-red-on-tip.txt`). Before the fix, with the storage full, the BCF panel printed `Failed to execute 'setItem' on 'Storage': Setting the value of 'xray:architect:bcf:v1:job-...' exceeded the quota. Existing saved issues were left unchanged.` and the location dialog printed the same with its own key (`observe1/` and `observe2/`). Now both say "This browser's storage is full, so nothing was saved. Free some space (for example delete old projects or backups) and try again. Your previous saved copy is unchanged." Neither file is listed by a ticked row: `node scripts/proof-expiry.mjs --register` and `node scripts/proof-expiry.mjs` after the commit report only the rows the B-12 branch already expires (R-12; R-08 and R-07). `src/lib/storageFailure.ts` is reused, not edited.

## What I ran

Clone `C:/repos/xray-engine-w-reprove`, dev server `vite dev` on 127.0.0.1:8128 started by me (node PID 50812, created 06/11/2026 18:33:07, `--host 127.0.0.1 --port 8128`, handle `by8shf34k`). Headless Chromium driven by Playwright, one fresh context (a throwaway profile) per module and size, real pointer and keyboard events, desktop 1280x800 and tablet 834x1112. `source.commit` in every result is `74297fffa` with `source.changes` empty before and after.

`browser/b13-modules.mjs` (harness SHA-256 `01ffb241...` for the final greens). For each module: prelude and open, edit 1 with room (stored), localStorage filled to its real 5 MB quota (a probe write must throw `QuotaExceededError` and no slack may be left), the same real click again as edit 2, then: the page text added by the click is read (it must say the change was not saved, and carry no raw exception text), every localStorage record's SHA-256 must equal the one before, typed work must still be in its box where there is a form, the space is freed and the person's retry is made (the same click, or the button the screen offers), and the page is reloaded and the stored bytes read again. The click specs are copied from the twelve-store two-window harness of the B-12 package (the same real clicks), with edit 2 made longer where it types text (a full browser accepts a rewrite of the same size, so edit 2 must make the record grow) and with the retry the screen offers where the same click is not it (the project record's "Retry saving project"). Modules: the 10 of the earlier twelve with a click (project record, price books, design, industry drafts, reference price sheet, recipes, export log sign-off, workspace settings, framing defaults, connection trial), the five stores of the B-12 package that a screen writes (federation, recorded view, BCF, capabilities, location), sheet organisation, and the four 3D review stores (issues, revisions, presentation, appearance).

The nearly-full rows run on the project record: after edit 1 the storage is filled and then trimmed to exactly N free characters (measured by probe writes), for N = 300, 600, 1500, 3000 and 6000; edit 2 is Takeoff, Add item.

## Results

**Green: PASS 119 of 119 checks at 1280x800 and 119 of 119 at 834x1112, 0 browser errors, 0 retries** (`browser/green-desktop.json`, `green-tablet.json`; logs beside them; 32 captures per size in `runs-green-*/<module>/`). Plus 37 known-gap rows per size (below), recorded and not counted. The first green pass (`green-first-pass/`) failed three checks at each size for two harness reasons, both corrected before the final pass and kept: `says-it-was-not-saved` also demanded no raw text, which double counted the project record's known raw tail; and the issues retry (see below) needed to be recorded as a known gap, not failed.

Module by module (the same at both sizes; "plain" = the page says in words the change was not saved; "unchanged" = every localStorage record SHA-256 equal; "retry" = the person's retry stored it with space free; "reload" = still there):

| Module | What the page said | plain | unchanged | retry | reload |
|---|---|---|---|---|---|
| Project record (Takeoff, Add item) | "Not saved: needs attention ... Could not save the project: This browser's storage is full, so nothing was saved. Free some space ... and try again. (Failed to execute 'setItem' on 'Storage': Setting the value of 'xray.recovery-journal-before/v1' exceeded the quota.)" | yes, then a raw tail (known gap D2, below) | yes | yes ("Retry saving project") | yes |
| Price books | "Not confirmed saved. This browser's storage is full, so nothing was saved. ... Your previous saved copy is unchanged. Retry, or keep this window open." | yes | yes | yes | yes |
| Design | "Design was not saved: this browser's storage is full. Your stored design is unchanged. ..." | yes | yes | yes | yes |
| Recipe decisions | "The recipe decision was not saved. This browser's storage is full, so nothing was saved. ..." | yes | yes | yes | yes |
| Export log, sign-off | "The sign-off was not saved: this browser's storage is full or unavailable. The earlier sign-off is unchanged." | yes | yes | yes | yes |
| Framing defaults | "Your last change was not made: the setting is as it was. This setting was not saved. This browser's storage is full ..." | yes | yes | yes | yes |
| Connection trial | "The review was not saved. This browser's storage is full, so nothing was saved. ..." | yes | yes | yes | yes |
| Saved alignment (federation) | "The alignment could not be saved on this device. A saved alignment that cannot be read is kept as it is and not overwritten." | yes (cause not named; the second sentence is about unreadable alignments, which is not the case) | yes | yes | yes |
| Recorded view | the Render page's card line "session snapshot, not saved" | yes (cause not named) | yes | yes | yes |
| BCF issues | before the fix: the raw exception; now "This browser's storage is full, so nothing was saved. ... Your previous saved copy is unchanged." | yes (fixed) | yes | yes | yes |
| Capabilities checklist | "Checklist could not be saved. The previous saved checks are preserved." | yes (cause not named) | yes | yes | yes |
| Location details | before the fix: the raw exception with the key; now the same plain sentence as BCF, the typed note kept | yes (fixed) | yes | yes | yes |
| 3D revisions | "This browser could not save the model revision." | yes (cause not named) | yes | yes | yes |
| 3D presentation | "This browser could not save the presentation record." | yes (cause not named) | yes | yes | yes |
| 3D issues | "This browser could not save the issue. Existing issue data is unchanged." | yes | yes | **no: Save issue stays disabled** (known gap, below) | n/a |
| Industry drafts | the raw exception, then "Download unsaved inputs | Draft inputs are not saved." | **no: raw** (known gap, below) | partly: the typed date was stored before the refusal, the refused field was not | recorded (known gap 1; the host stays locked by its code) | recorded |
| Sheet organisation | the raw exception with the key | **no: raw** (known gap, below) | yes | yes | yes |
| Reference price sheet, workspace settings, viewer appearance | nothing to refuse: the click does not grow the stored record, and a browser with no room left accepts a rewrite of the same size (recorded as `noGrow` in the JSON; the stored record did change while the browser was full) | n/a | n/a | n/a | n/a |

**Fixed here (test first, `74297fffa`):** BCF panel, location dialog (red on the tip: `observe2/`, then green). Expected red, both sizes, source restored byte for byte (`red-bcf-plain-words.json`, `red-location-plain-words.json`: `restore.sha256Equal`, `restore.blobEqual`, `diffStatAfter ""`, `servedRestored`): removing the plain-words line of the BCF panel turns exactly `bcf-says-it-was-not-saved` and `bcf-no-raw-exception-text` red (6 of 8 pass); removing it from the location dialog turns exactly `location-says-it-was-not-saved` and `location-no-raw-exception-text` red (6 of 8 pass). Look-only at 390x844 and 820x1180 for those two modules (`look-phone.json`, `look-tablet2.json`): 16 of 16 checks each; I opened `runs-look-phone/phone-390x844/bcf/01-refused.png` and `runs-look-tablet2/tablet-820x1180/location/01-refused.png`: the sentence wraps inside the window and the typed note and topic title are still in their boxes.

**Known gaps, NOT fixed (each recorded in the JSON as a known-gap check with its reason; the file is listed by ticked rows or the decision is the owner's):**

1. **Industry drafts** (`IndustryDraftHost.tsx` listed by F-09, H-09, T-15): a refused save prints the raw exception ("Failed to execute 'setItem' on 'Storage': Setting the value of 'xray.industry-drafts.v1:...' exceeded the quota.") and the host sets `session.failed`, which locks the draft for the rest of the session ("Download unsaved inputs" is the offer). By reading `IndustryDraftHost.tsx` lines 74 to 89.
2. **Sheet organisation** (`SheetManager.tsx` listed by D-02, D-04, D-05, D-06): `errorText` shows `error.message` as it is, so a full browser prints the raw exception with the whole storage key.
3. **3D issues** (`ModelReviewControls.tsx`, listed by R-10 and R-13): after a refused save the component keeps `storageProblem` set (it is cleared only by a re-read of the list), `canCreate` includes `!storageProblem`, so Save issue and current view stays disabled and the panel says "Waiting for the current model view to publish its camera and revision." (not true) until the panel is opened again: no retry by click.
4. **Project record raw tail** (D2 of the 2026-11-05 package, deliberate and pinned by `src/lib/storageErrors.test.ts`): the plain sentence is followed by the raw exception in brackets. Owner decision, unchanged.
5. **Federation's message** says the alignment "cannot be read" when the cause is a full browser (`ModelFederationControls.tsx`, already expired by the B-12 branch, so an edit there would not add a row; not made because B-12 and B-13 are merged separately and R-12 is being re-proved).

**Nearly full: the KNOWN-GAP rows** (`browser/green-desktop.json` and `green-tablet.json`, `knownGaps` and the `nearly-full-*` checks; captures `runs-green-*/nearly-full-<N>/01-nearly-full-refused.png`, `02-after-space-freed-retry.png`, `03-after-reload.png`; the same at both sizes; the first sighting is in `observe2/`):

| Free characters | Refused in words | Previous record unchanged | After space is freed: Retry saving project | After a reload |
|---|---|---|---|---|
| 300 | yes | yes | stores it | opens, the edit is there |
| **600, 1500, 3000** | yes, but the banner also prints the raw tail naming `xray.recovery-journal-before/v1` | yes | **"A journalled save is already in flight. The new target was not written." Nothing stored.** | **"Editing paused. Recovery journal is missing the before-image for its in-flight save. Editing is paused and stored data was not changed." with a Retry button (hydration never reaches ready; I did not press that Retry)** |
| 6000 | none: the edit is stored | n/a | n/a | opens, the edit is there |

So the gap is in a window of free space (about 500 to a few thousand characters on this project): enough for the journal entry, not for the before-image. The journal key `xray.recovery-journal/v1` is present in every row, so its presence is not the signal; the signal is the in-flight answer and the paused app. I opened the three desktop captures for 600 free characters: the refusal with the raw tail, the in-flight answer, and the "Editing paused" page.

## What I read myself

At full size, from the final run: desktop `nearly-full-600` captures `01`, `02`, `03`; desktop `bcf/01-refused.png`; tablet `location/01-refused.png` and `issues/01-refused.png`; the two look-only captures named above. Not opened, so relied on the checks that read page text and stored bytes: the other module captures, the tablet nearly-full captures, and every red capture. The harness's readings are the page text added by the click, the SHA-256 of every localStorage record before and after, the stored bytes of the module's own key, and the page text after a reload.

## Limits

- Headless Chromium and the development server only; no production build, no native app, no other browser. "Full" is the browser's own localStorage quota filled by the harness (the filler keys are `xray-proof-filler-*`, excluded from the byte comparisons); IndexedDB was not re-run here (the plan, photo and material register were walked in `proof/growth/2026-11-05-b13-indexeddb-full/`).
- Not in this walk: the Project backups dialog (silent when IndexedDB is full; owner question 17, not mine), site imagery, the assistant work journal, the source takeoff (Altitude sample only; walked in the 2026-10-27 and 2026-11-05 packages), the component inventory (no click writes it) and the bill of materials state (no web control writes it), the project library operations, and the single-key preference records (layout, units), which cost a panel position, not work.
- Edit 2 of three modules cannot make the browser refuse (reference price sheet, workspace settings, viewer appearance): there is nothing to walk by quota for them.
- A real full disk, an OS-level write failure and a nearly full disk on another machine were not produced; the nearly-full window was produced by trimming the quota filler to exact sizes.
- Non-ASCII text: `browser/b13-modules.mjs` has a few non-ASCII characters inside the regex literals of its `clean()`, copied with the specs it descends from (editing it would change the harness hash every result records). The README and the evidence JSON written by the harness are ASCII.

## Self-walk (empty, duplicate, huge, reload)

- **Empty:** each module starts from the state its prelude makes (a project with one edit stored); the refused edit is the second, so "nothing stored yet" is covered by the earlier packages (first saves refused) and not repeated here.
- **Duplicate:** retry repeats the same action; the harness checks the stored record holds edit 2 once (the checks read the stored bytes of the key).
- **Huge:** the typed growth is a 45 character sentence appended to a field; the storage itself is the huge input (5 MB).
- **Reload:** every module is reloaded after the retry and the stored bytes are read again; the nearly-full rows also reload after the refusal (and show the paused app).

## Rows that expire

Both methods after commit `74297fffa`: `node scripts/proof-expiry.mjs --register` reports R-12 only and `node scripts/proof-expiry.mjs` reports R-08 and R-07 only, all three inherited from the B-12 branch this branch was cut from. This commit expires nothing.

## Suites to register in `scripts/src-test-files.json`

`src/studio/staleRecordGuardsStorageFull.test.ts` (3 tests; run directly: `node --experimental-strip-types --test src/studio/staleRecordGuardsStorageFull.test.ts`).

## Owner questions (for the chief; none decided here)

1. Is browser quota exhaustion accepted as "full disk" for the web build? (open since B-13 and Z-09; the answer decides whether B-13's sentence can be ticked at all)
2. wk-b02's journal fix is a precondition: after it lands, re-run the nearly-full rows; B-13 should not be ticked on the full-storage runs alone.
3. Fix now or bundle: `IndustryDraftHost.tsx` (raw text and a locked draft; F-09, H-09, T-15), `SheetManager.tsx` (raw text; D-02, D-04, D-05, D-06 and the sheet manager's Reload list question from B-12), `ModelReviewControls.tsx` (Save issue stays disabled after a refusal; R-10, R-13). Each is a small change that expires the rows named.
4. The Project backups dialog is silent when IndexedDB is full (question 17).
5. The project record banner prints a raw tail after the plain sentence (D2, deliberate): keep or remove?

## Proposed register wording (the chief decides; nothing is edited here)

B-13 update: "2026-11-06 (wk-b12), code `74297fffa`, desktop 1280x800 and tablet 834x1112, the browser's localStorage filled to its real quota, real clicks, one throwaway profile per module: the project record, price books, design, recipe decisions, export-log sign-off, framing defaults, connection trial, saved alignment, recorded view, BCF issues, capabilities checklist, location details, 3D revisions and 3D presentation each refuse in words, leave every stored record byte for byte as it was, keep typed work and store the same edit once space is freed and after a reload (119 of 119 checks per size; the BCF panel and the location dialog printed the raw exception and now say it in plain words, test first, expected red 6 of 8 each). Not met: with 600 to 3000 characters free the project record's refused save leaves its journal entry in flight, Retry answers 'A journalled save is already in flight' and a reload opens 'Editing paused' (reproduced at both sizes, KNOWN-GAP rows; wk-b02 owns the fix); industry drafts and sheet organisation print the raw exception, and a refused 3D issue save leaves Save issue disabled (files listed by ticked rows, not changed); three modules have no click that grows the record, so there is no refusal to walk. Remaining: IndexedDB re-run, the backups dialog (silent), a real full disk, native; Chromium and the development server only; no production, native or customer-data claim." B-13 stays partial.

## Files

`browser/b13-modules.mjs` (the walk; `--observe`, `--expect-red=<layer>`, `--look`), `browser/run-red-and-look.sh`, evidence `green-desktop`, `green-tablet`, `red-bcf-plain-words`, `red-location-plain-words`, `look-phone`, `look-tablet2` (`.json` and `.log`); `observe1/` and `observe2/` the two observe passes on the tip (the first with same-size edits that the browser accepted; kept because it shows BCF and location printing the raw exception before the fix); `green-first-pass/` the first green pass with the two harness corrections; `unit-red-on-tip.txt`; captures in `runs-*` (filed with `node C:/repos/xray-coordination/shot-filer.mjs ... --row B-13 --apply`).

Pin: Code commit `74297fffaff81867df1f391c2f477f9bb395432c`. Code: `src/studio/architect/BcfIssuesPanel.tsx`; `src/studio/ComponentLocationMaps.tsx`; `src/studio/staleRecordGuardsStorageFull.test.ts`; `src/lib/storageFailure.ts`. Re-proof: proof/growth/2026-11-06-b13-modules/README.md.
