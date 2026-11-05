# B-12 Concurrent edit protection: the four 3D review stores no longer lose a newer record to a stale window (build + proof, wk-b12fix, 2026-11-05)

Requirement: **B-12 Concurrent edit protection** - "Stale writer cannot silently overwrite a newer revision."

This closes the defect the previous worker found and proved (proof/growth/2026-11-04-b12-two-window-modules, section "The defect"): the 3D model issues, the model revision history, the 3D
presentation record and the viewer appearance replaced a newer record with the stale window's own copy, with no word to the person. This folder is the fix (source changed, test first), the
unit evidence, and the browser proof at desktop 1280x800 and tablet 834x1112 with real clicks. Jev review is pending; nothing here claims approval or a production, native or
customer-data result.

## Result in one paragraph

After the fix, with a writer that holds no lease storing a NEWER record and the old window then making one more real click of the same kind:
**model issues** and **model revision history** keep BOTH windows' work (the change is applied to the record as it is stored now), and the screen says so in one sentence;
the **3D presentation record** and the **viewer appearance** REFUSE the stale write, leave the newer bytes exactly as they were (byte for byte), and the person is told in a sentence;
the presentation window is handed the newer record and the next click builds on it, the appearance window reads the stored record again when the person leaves Visualise and comes back.
Green: 24 of 24 checks at each size. Expected red: removing each of the four new guards, one at a time, turns exactly that store's checks red at both sizes (4, 3, 6 and 4 checks;
everything else stays green) and the source is restored byte for byte. The 2026-10-22 baseline and the whole 2026-11-04 twelve-store harness (copied unchanged) still pass on this
branch: 200 of 200 checks at each size. The 2026-11-04 probe, with one line changed, now reports PROTECTED for all four stores at both sizes where it reported DEFECT.
That makes **16 stores walked and protected** (12 earlier plus these 4). B-12's whole sentence is still **not** demonstrated for the whole app (five stores not walked, below).

## What I changed

Branch `feature/lifecycle-b12-model-stores`, cut from `origin/codex/automatic-live-plan-trace-20261017` at `132fbacd4`. H0 commit `3460e1ac3d6a9fac8166762c1e441781837fb4fd` (code and test).

| File | Change |
|---|---|
| `src/studio/modelReviewConcurrency.ts` (NEW) | `applyModelIssueChange`, `addModelRevision`, `saveModelPresentationChecked` and the sentences |
| `src/studio/lastSeenStoredBytes.ts` (NEW) | a window's memory of the bytes it last read or wrote under one storage key; `throwIfChangedInAnotherWindow` |
| `src/studio/modelReviewConcurrency.test.ts` (NEW) | the suite, 19 tests (register it in `scripts/src-test-files.json`; the chief does that) |
| `src/studio/ModelReviewControls.tsx` | the screen saves through the new functions instead of the plain replace writers; two small `role="status"` paragraphs (`model-issue-kept-others`, `model-revision-kept-others`); no test id changed |
| `src/studio/buildingAppearance.ts` | a few hook-in lines in `loadAppearance` / `saveAppearance` (remember the bytes read, refuse a save over other bytes, remember the bytes written), the import and one exported sentence constant |

`modelIssues.ts`, `modelComparison.ts`, `modelPresentation.ts` and `SourceBuildingViewer.tsx` are NOT edited. The plain writers (`writeModelIssues`, `writeModelRevisions`,
`writeModelPresentation`) stay as they are for the tests and the backup code; a test fails if `ModelReviewControls.tsx` ever uses them again.

Which rule for which store, and why:

- **Issues and revision history (merge, by re-reading at write time).** They are append-style lists, and the other twelve stores that merge (export log, workspace settings, framing
  defaults) re-read the stored record when they write. The screen no longer builds the next list from its own state; it hands over the CHANGE (a new issue, a comment, a status or due
  date, a new revision). The function reads the stored record at that moment, applies the change to it with the app's own pure functions (`addModelIssueComment`,
  `updateModelIssue`, or put the new item first), writes, and gives the screen what is stored. I applied the change rather than merging two lists by id on purpose: a list merge would
  need to know which window changed which field of a shared issue, and picking by `updatedAt` would put a stale status back over another window's newer one. Applying the change to the
  fresh record cannot do that (unit tests 3 and 4 pin it: another window's status change and comment on the same issue survive this window's comment or status change). Unreadable
  stored bytes are still never replaced; a storage that refuses the write leaves the bytes as they were; an edit to an issue that is no longer stored says so. The revision history keeps
  its 20-record cap.
- **Presentation record (refuse).** As the chief suggested, and for a reason of its own: it holds typed review decisions, which should be made on the newest record, and "Start
  presentation" from a window that saw none must not replace a record another window started (different id). The write goes through only when the stored record is the one the change was
  built on (compared as the parsed record, not raw bytes). Otherwise the stored bytes are untouched, the window shows the newer record, the typed text stays in its box, and one
  sentence appears: "The presentation changed in another window, so this change was not saved and the newer copy was kept. The newer copy is shown now; add your comment or decision again if
  it is still needed." Clicking Add again then builds on the newer record and goes through.
- **Viewer appearance (refuse).** The viewer calls `saveAppearance(window.localStorage, projectId, value)` from an effect on every change. The guard is inside `saveAppearance`: the window
  remembers the bytes it last read (`loadAppearance`) or wrote, and a save that finds other bytes throws instead of writing. The viewer's own catch already turns a failed save into its
  existing sentence, "Appearance works here, but these settings could not be saved.", so `SourceBuildingViewer.tsx` is untouched (it is listed by R-01, R-02, R-03, R-05, R-07 and R-08;
  editing it would have expired five more ticked rows for a nicer sentence). The window keeps showing the person's choice; the newer record stays in storage.
- **The one sentence for merges.** When the stored list was not what the window was showing, the issues panel says "Another window saved changes to the issues while this one was open.
  They were kept and are shown with your change." and the revision panel "Another window saved revisions while this one was open. They were kept and are listed with yours."

How the test was red, then green (`unit/`):

1. I wrote `src/studio/modelReviewConcurrency.test.ts` first, with a stub of the new module that reproduced the tip's behaviour behind the new function names (it calls the plain writers with
   this window's own copy). The appearance tests ran against the unmodified `buildingAppearance.ts`, and the source test against the unmodified screen. **13 of 19 tests red** (the stale
   issue, comment, status change, unreadable-bytes and vanished-issue cases, the stale revision, the stale presentation comment, decision, start and write-after-adopt cases, the three
   stale appearance cases and the screen test); the 6 that stay green are the invariants that hold before and after (`unit/unit-red-on-tip.txt`).
2. I wrote the real module and the hook-ins: **19 of 19 green** (`unit/unit-green-new-suite.txt`). Related suites (appearance, appearance scope, presentation, comparison, the Q-12
   adversarial stores, project backup, this suite): 170 of 170 (`unit/unit-green-related-suites.txt`). The whole registered suite at the H0 commit, run batch by batch: 15 batches,
   5972 tests, 0 failures (5971 passing, one test not counted as a pass and not a failure) (`unit/unit-whole-registered-suite.txt`; this suite is not in it yet, the chief registers it). `npx tsc --noEmit` exit 0 (`unit/tsc-noemit.txt`); a production
   `vite build` exit 0 (`unit/vite-build-tail.txt`; it regenerated the git-ignored `.vercel/output`).
3. Break the fix on purpose (`unit/unit-expect-red.mjs`, result `unit/unit-expect-red.json`): each of the four guards removed by one single-line edit, one at a time. Exactly the guard's
   tests go red (issues 4, revisions 2, presentation 4, appearance 3), nothing else, and each file is restored byte for byte (`git hash-object` equals the HEAD blob; `git diff -- src` empty).

## What I ran

Clone `C:/repos/xray-engine-w-lifecycle`. Dev server `vite dev` on 127.0.0.1:8123 from this clone (log without "already in use", warmed with a visit, stopped at the end by process identity:
command line and creation time re-checked before each stop; it was started twice, once for the first chain and once more after I made the harness ASCII-only, and the six evidence
files of the new journey are all from the second server and the final harness). Headless Chromium 151.0.7922.34 driven by Playwright, one browser context with two pages on the same
profile (they share localStorage and the Web Lock), Playwright locator clicks, typing and native select choice (no tap). `source.commit` in every evidence file is
`3460e1ac3d6a9fac8166762c1e441781837fb4fd` with `source.changes` and `sourceAfter.changes` empty.

1. **Baseline, unchanged.** `browser/b12-baseline.mjs` (SHA-256 `fadf81c9...`) and `browser/b12-two-window-modules.mjs` (SHA-256 `f90aaa78...`), both copied byte for byte from the
   2026-11-04 folder (`cmp` identical): baseline PASS at both sizes (`browser/baseline.json`); the twelve-store harness **200 of 200 at desktop and 200 of 200 at tablet**
   (`browser/prev-modules-desktop.json`, `prev-modules-tablet.json`, 0 browser errors; the tablet run recorded one retry, the app not ready in a fresh context at "design / lease", no
   check discarded).
2. **The new journey** `browser/b12-model-stores-fix.mjs` (SHA-256 `381d16f3...`, the same file for green and every red). Window A (holds the lease; its `storage` events are muted so the
   save path's own guard is all that is tested) opens the authored design in Visualise and, by real clicks, saves a revision, an issue, a presentation with a comment and picks the
   Blueprint preset. A second page B (no lease) writes NEWER records with the app's plain writers: a new issue AND a status change plus comment on A's issue, a new revision, a new
   presentation comment, the "sunset" environment. A then makes one more real click of each kind (Save issue, Save current revision, Add viewer comment, pick Carbon). 24 checks per size,
   each reading page text or stored bytes:
   - setup (3): A saved all four by clicks; B's newer records are stored; A has not learned of them (issue count 1, "1 saved", 1 comment, environment not sunset).
   - issues (6): the newer issue is kept byte for byte; the newer writer's status change and comment on the shared issue are kept (record equal to what B stored); A's issue is stored;
     the screen shows all three; the note is on screen; no error.
   - revisions (5): the newer revision is kept byte for byte; A's two are stored; the screen shows "3 saved" and the newer one in the baseline list; the note is on screen; no error.
   - presentation (6): the sentence is on screen; the stored record equals B's byte for byte; the refused comment is not stored; the screen shows B's comment and "Viewer comments 2";
     the typed text is still in the box; clicking Add again stores the comment after B's (three comments, A first, B, A second) and the sentence goes.
   - appearance (4): the sentence is on screen; the stored record equals B's byte for byte; the stored preset is still Blueprint and the environment sunset; after leaving Visualise and
     coming back the viewer shows sunset and choosing Carbon again is saved with no sentence.
3. **Green, both sizes** (`browser/green-desktop.json`, `green-tablet.json`, logs beside them, captures in `runs-green-desktop/` and `runs-green-tablet/`): **PASS 24 of 24 at each size**,
   0 retries, 0 browser errors, 7 captures per size.
4. **Expected red, four runs** (`--expect-red=<store>`, `browser/red-<store>.json`, captures in `runs-red-<store>/`). The harness refuses to start if `git status` shows a change outside
   this folder or in `src`, checks that the dev server serves the guard, makes ONE single-line break, waits until the server serves the file without the guard, runs both sizes, restores the
   file from the bytes it read first, and requires that at each size exactly the store's checks fail. All four **EXPECTED-RED-CONFIRMED**, 0 retries, 0 browser errors:

   | Break (one line) | Checks that go red at both sizes | Passing of 24 |
   |---|---|---|
   | `modelReviewConcurrency.ts`: the stored issue list is not re-read (`stored = [...shown]`) | `issues-newer-issue-kept`, `issues-newer-changes-to-shared-issue-kept`, `issues-screen-shows-all`, `issues-kept-note-shown` | 20 |
   | `modelReviewConcurrency.ts`: the stored revision history is not re-read | `revisions-newer-revision-kept`, `revisions-screen-shows-all`, `revisions-kept-note-shown` | 21 |
   | `modelReviewConcurrency.ts`: the stored presentation is not compared with the one the change was built on | `presentation-refusal-shown`, `presentation-newer-bytes-preserved`, `presentation-refused-comment-not-stored`, `presentation-screen-shows-newer`, `presentation-typed-text-kept`, `presentation-way-forward-builds-on-newer` | 18 |
   | `buildingAppearance.ts`: the `throwIfChangedInAnotherWindow` call removed | `appearance-refusal-shown`, `appearance-newer-bytes-preserved`, `appearance-newer-settings-kept`, `appearance-way-forward-reads-newer` | 20 |

   Each JSON records `restore.sha256Equal: true`, `restore.blobEqual: true` (hash-object equals the HEAD blob), `diffStatAfter: ""`, `servedWithBreak: true`, `servedRestored: true`. After the
   last run `git status` shows only this untracked folder and `git diff -- src` is empty.
5. **The 2026-11-04 probe.** Unchanged (`browser/b12-model-review-probe.mjs`, SHA-256 `3b9dea8e...`): PROBE-INCOMPLETE at both sizes, by design of the fix: it waits for the stale
   presentation comment to appear as text on screen (60 s time-out), and the fixed screen refuses that comment (the text stays in the box). The issues, revisions and appearance steps before it
   ran. With ONE line changed (`browser/b12-model-review-probe-after-fix.mjs`, SHA-256 `b6874d8f...`, the diff against the original is that line and a header comment): **PROTECTED for
   issues, revisions, presentation and appearance at both sizes** (`browser/probe-after-fix.json`, 4 captures in `runs-probe-after-fix/`); the same probe reported DEFECT x4 at `4e53382bd`.
6. `browser/run-all.sh` is the chain as run.

## What I read myself

The 14 green captures were opened one by one at full size in an earlier pass of the same journey (same assertions; the only change since is that the harness text was made ASCII-only) and again, as the final files, on contact sheets I built in my scratchpad outside the repo (desktop 640 px per picture, tablet 420 px). For the four red runs I opened, at both sizes, the one capture that shows each store's loss (issues `01`, revisions `02`, presentation `03a`, appearance `04`: 8 of the 56 files in each pass, on contact sheets, in the first pass and again in the final one); the other red captures were not opened, and every red claim rests on the checks that read page text and stored bytes. The sheets are legible for headings, counts, notes and sentences, not for fine body text. The 136 baseline and twelve-store captures are the unchanged harnesses'; I did not re-read them (the previous worker did).

- Green `01` desktop and tablet: the Visualise review column after the stale Save issue click: the line "Another window saved changes to the issues while this one was open. They were kept and are shown with your change." above the list that starts with "Issue from window A, second". (At 1280 the review column runs past the right edge of the window, so "Sort" and the sentence's end are cut off by the window, as in the 2026-11-04 captures; at 834 it fits.)
- Green `02`: "Model revision comparison 3 saved", the baseline select and "Another window saved revisions while this one was open. They were kept and are listed with yours."; the label box now suggests "Revision 4".
- Green `03a`: "Viewer comments 2": Review Example "Comment from window A, first" and Other Writer "Comment from the newer writer", with the refused text "Comment from window A, second" still in the Comment box. `03b`: the presentation sentence in full under the decisions block. `03c`: three comments in the order A first, newer writer, A second, the Comment box empty, no sentence.
- Green `04`: the Visual settings panel with "Appearance works here, but these settings could not be saved." (small, plain text near the bottom of the panel, above Reset appearance) and the presentation comments behind. `05`: after leaving Visualise and coming back, the panel with Preset "Carbon".
- Red captures (both sizes, four stores): issues: only "Issue from window A, first" (desktop) or A's two issues (tablet) and no note; revisions: "2 saved", label suggestion "Revision 3", no note; presentation: "Viewer comments 2" with A's two comments and no Other Writer, no sentence, the Comment box empty; appearance: the panel with Carbon and no sentence (tablet panel not scrolled to the bottom of the panel, the check reads the text).

## What I relied on

- The page text and stored bytes read by each check (`browser/*.json`), not the pictures alone.
- `git hash-object` against the HEAD blob for each restore, the served-guard token check, and `git status` / `git diff -- src` empty before and after.
- Source read to choose the fix: `modelIssues.ts`, `modelComparison.ts`, `modelPresentation.ts`, `buildingAppearance.ts`, `ModelReviewControls.tsx`, `SourceBuildingViewer.tsx` (the save effect, lines 1011-1036), `BuildingVisualSettings.tsx` (where the sentence is shown), `exportLog.ts` and `projectWorkspaceSettings.ts` (the re-read pattern), the Q-12 suite `persistence/adversarialStores.test.ts`.
- `node scripts/proof-expiry.mjs --register` for the rows that expire.

## Limits

- The newer record is written into storage by the harness with the app's plain writers, standing in for another tab on an older build with no lease. A real second build was not run. Window A's `storage` events are muted; with events delivered the 3D review screens have no listener either, so nothing changes, but I did not run that variant. The lease journey (second window read-only, Take Over) was not repeated for these four stores; it is unchanged code and the twelve-store lease journeys still pass.
- Same-field edits in both windows are last-writer-wins by design (two windows setting different statuses on one issue): the change applied last is the one stored.
- The revision history keeps the 20 newest in the order they are stored; a merged history can push the oldest record out, as the cap always did.
- The appearance guard compares bytes: any change by another writer, even to the same values, refuses this window's next save until the window reads the record again (leave Visualise and come back, or reload). The window keeps showing the person's choice meanwhile and every further choice in it is refused with the same sentence. A save from a window that never read the key (only the viewer saves it, and it always reads first) is let through as before.
- The appearance sentence is the viewer's existing one and does not name the other window; it is small, plain text at the bottom of the Visual settings panel. Naming the cause would be a one-line change in the catch at `SourceBuildingViewer.tsx` line 1033 (the guard already throws `APPEARANCE_CHANGED_ELSEWHERE`), at the price of expiring R-01, R-02, R-03, R-05 and R-08 as well. I did not make it.
- The presentation comparison is on the parsed record, not raw bytes, so a writer that stored the same record with another key order is not treated as newer.
- Not walked in a browser, as before: bill of materials state (no web control writes it), source takeoff (Altitude sample only), sheet references (no writer on any screen), model federation alignment and recorded model view. By reading the code, the last two have the same shape as the defect just fixed: `writeFederationRecord` (`src/studio/modelFederation.ts` 153-164) checks only that the stored record is this project's and then replaces it, and `writeStoredModelView` (`src/studio/modelViewSnapshot.ts` 184-194) reads nothing before `setItem`. I expect both to lose a newer record to a stale window; that is a reading, not a run, and I did not fix them (scope).
- Chromium only, the dev server, no production build served, no native app, no other browser. Desktop 1280x800 and tablet 834x1112 only.
- The green captures were read at full size in an earlier pass and on contact sheets for the final chain; of the red captures only the eight named under "What I read myself" were opened.
- `browser/b12-baseline.mjs` and `browser/b12-two-window-modules.mjs` are unchanged copies and contain a few non-ASCII characters inside their `clean()` regex literals (editing them would change the hash the evidence records); `browser/b12-model-stores-fix.mjs`, all JSON, logs and this README are ASCII.

## Self-walk (empty, duplicate, huge, reload)

- **Empty:** the browser journey builds every record from an empty store by real clicks (first revision, issue, presentation, preset); unit tests cover a first save into an empty store for issues and revisions (bytes identical to the old save), a first presentation start, and the first appearance save after a read of an empty store. A window that read an empty appearance store is refused when another window then saves one (unit).
- **Duplicate:** an issue or revision saved twice is two records by design (new id each time); a re-sent change with the same id replaces rather than repeats (unit, `revision.id` and `issue.id` filtered). The refused presentation comment can be sent again and then goes through (browser, `presentation-way-forward-builds-on-newer`).
- **Huge:** the 20-record revision cap is exercised with 22 saves (unit); the 500-issue and 4 MB archive limits are enforced by the archive functions as before and were not run in a browser; the Q-12 suite covers 8 MB hostile bytes for these stores at unit level and still passes.
- **Reload:** the appearance way forward re-mounts the viewer (leave Visualise, come back) and reads the stored record again; a full page reload was not run for the new stores. The issue, revision and presentation lists are read from storage by the screen's unchanged mount effects.

## Rows that expire

A ticked register row whose listed file changed expires. `node scripts/proof-expiry.mjs --register` and `node scripts/proof-expiry.mjs` after the H0 commit report exactly three:

- **R-07** (pricing-rows package): `src/studio/buildingAppearance.ts` changed since `2090f489`.
- **R-10**: `src/studio/ModelReviewControls.tsx` changed since `ee10d10b`.
- **R-13**: `src/studio/ModelReviewControls.tsx` changed since `1d8b7ab3`.

R-01, R-02, R-03, R-05 and R-08 stay current because `SourceBuildingViewer.tsx` is untouched. The unticked B-12 and R-11 list changed files too, but nothing can expire there. I did not re-pin or edit the register. For the re-proofs: no test id changed in `ModelReviewControls.tsx`, the saved record formats are unchanged, and the only visible additions are the two status sentences, which appear only when another window wrote in between.

## Observations (not fixed)

1. `writeFederationRecord` and `writeStoredModelView` very likely have the defect just fixed (reading only, see Limits).
2. After every refusal and merge in this journey the project header still reads "Saved on this device" (recorded as `observations` in the green and red JSON at both sizes). The refusal is in the panel, not the header (the same as the price books, drafts and others in the 2026-11-04 observation 2).
3. After an appearance refusal the window stays refused until the viewer reads the stored record again; each further change says the same sentence and the person is not told that leaving Visualise and coming back fixes it.
4. The label suggested for a new revision counts this window's own list ("Revision 2" can exist twice across two windows). Cosmetic.
5. The 2026-11-04 probe cannot pass unchanged with the presentation refusal (it waits for the refused comment as text); the one-line variant is the evidence.
6. The review column at 1280x800 runs past the window's right edge (the "Sort" select and long lines are cut off); it did so before this change too.

## Proposed register wording (for the chief)

B-12's whole acceptance sentence, "Stale writer cannot silently overwrite a newer revision", is now **demonstrated for 16 stores walked** with two windows, real clicks, at desktop and tablet, each going red when its one guard is removed (the 12 of the 2026-11-04 proof, 12 of 12 at both sizes, re-run unchanged on this branch at 200 of 200 per size, plus these four: 4 of 4 at both sizes). It is **not** demonstrated for the whole app: five stores were not walked (bill of materials state: no web control writes it; source takeoff: Altitude sample only; sheet references: no writer on any screen; model federation alignment and recorded model view, which by reading have the same defect and are not fixed), the newer record is written by the harness rather than a second build, and after a refused write the header still says "Saved on this device".

Suggested B-12 update: "Two windows, real clicks, desktop and tablet (proof/growth/2026-11-05-b12-model-stores-fix, code 3460e1ac3): the 3D issues and the model revision history now apply each change to the record as stored (nothing of either window lost, one sentence says another window's work was kept), the 3D presentation record and the viewer appearance refuse a write built on an older copy and keep the newer bytes byte for byte (the person is told; the presentation shows the newer record and the next click builds on it); 4 of 4 guards go red when removed, both sizes; the twelve earlier stores re-run unchanged, 200 of 200 per size. Remaining: bill of materials state (no web control), source takeoff (Altitude sample only), sheet references (no writer), model federation alignment and recorded model view (same shape as the fixed defect by reading: fix and walk), a second real build as the other writer, the header after a refusal. Chromium and the dev server only; no production, native or customer-data claim." B-12 stays partial. R-07, R-10 and R-13 need re-pinning (the three rows above).

## Files

`browser/b12-model-stores-fix.mjs` (new journey and expected-red modes), `browser/b12-model-review-probe-after-fix.mjs`, `browser/run-all.sh`, the unchanged copies `browser/b12-baseline.mjs`, `browser/b12-two-window-modules.mjs`, `browser/b12-model-review-probe.mjs`; evidence `browser/baseline|prev-modules-desktop|prev-modules-tablet|green-desktop|green-tablet|red-issues|red-revisions|red-presentation|red-appearance|probe-model-review|probe-after-fix` `.json` and `.log`; `unit/unit-expect-red.mjs` and `.json`, `unit/unit-red-on-tip.txt`, `unit/unit-green-new-suite.txt`, `unit/unit-green-related-suites.txt`, `unit/unit-whole-registered-suite.txt`, `unit/tsc-noemit.txt`, `unit/vite-build-tail.txt`; captures in `runs-baseline/`, `runs-prev-modules-desktop/`, `runs-prev-modules-tablet/`, `runs-green-desktop/`, `runs-green-tablet/`, `runs-red-<store>/`, `runs-probe-after-fix/`. Captures were filed with `node C:/repos/xray-coordination/shot-filer.mjs ... --row B-12 --apply`.

Pin: Code commit `3460e1ac3d6a9fac8166762c1e441781837fb4fd`. Code: `src/studio/ModelReviewControls.tsx`; `src/studio/buildingAppearance.ts`; `src/studio/modelReviewConcurrency.ts`; `src/studio/lastSeenStoredBytes.ts`; `src/studio/modelReviewConcurrency.test.ts`; `src/studio/modelIssues.ts`; `src/studio/modelComparison.ts`; `src/studio/modelPresentation.ts`; `src/studio/SourceBuildingViewer.tsx`. Re-proof: proof/growth/2026-11-05-b12-model-stores-fix/README.md.
