# R-13 Client presentations and approval: re-proof after the B-12 review-store change (wk-repin-c, 2026-11-06)

Acceptance (register): "Viewer comments bind to the exact presented revision."

Why this run: the row was pinned at `1d8b7ab31` and `node scripts/proof-expiry.mjs` listed it EXPIRED at integration tip `c4e1208fc` with
"changed since 1d8b7ab3: src/studio/ModelReviewControls.tsx". The change is intended and merged: `3460e1ac3` (B-12, merged in `738b2d13b`) makes the 3D
issues, revision history, presentation record and viewer appearance keep a newer record written by another window. No application source is
changed by this package (`git status -- src` is empty before and after the run).

## What I ran

- Code: `c4e1208fc8ff3950f859fdafef98958d4e5fd400` (integration tip) on branch `feature/reprove-batch-c`, clone `C:/repos/xray-engine-w-services`,
  clean tracked tree. Evidence JSON records `source.commit` = that sha and an empty `source.changes`.
- Server: this clone's own vite dev server, `127.0.0.1:8121`, started after the branch switch (vite node pid 53456, cmd pid 75632, launcher pid 23292,
  all created 05:04:57 to 05:04:58 on 2026-11-06). Headless Playwright Chromium, real pointer events (walk-lib), desktop 1280x800 and tablet 834x1112.
- Harness: `browser/r11-r13-review-proof.mjs`, copied UNCHANGED from `proof/growth/2026-10-29-review3d-R-13/browser/r11-r13-review-proof.mjs`
  (`cmp` identical; SHA-256 `10ecb00b75f115957fe1f982806a6a5aeb81b94271c273b4395854ea530c75c7`). It is the newest R-13 harness.
- Command: `node proof/growth/2026-11-06-reprove-R-13/browser/r11-r13-review-proof.mjs http://127.0.0.1:8121/` (one run, 1 min 28 s, exit 0, PASS, no
  retry). Console output: `browser/r11-r13-review-proof.log`; evidence: `browser/r11-r13-review-proof.json`; 18 captures under `browser/r11-r13/`.
- Output location: the harness hard-codes its output folder (`proof/growth/2026-10-29-review3d-R-13/browser`), so the run wrote there. I moved the JSON and
  the `r11-r13/` captures into this folder and restored the old package with `git checkout` of those explicit paths; `git status` then showed only this
  new folder, and the old package is byte for byte as committed.
- Unit suites the row names, run directly: `node --experimental-strip-types --test src/studio/modelPresentation.test.ts src/studio/modelReviewConcurrency.test.ts`:
  23 tests, 23 pass, 0 fail (modelPresentation.test.ts 4 and the B-12 suite 19, which includes a test that the 3D review screen saves only through the guarded writers).
- Not run: the earlier manual expected-red for revision keying (`proof/growth/2026-10-29-review3d-R-13/red-break-revision-binding.diff`). It needs a source edit, which this
  task does not allow. `src/studio/modelPresentation.ts` and its test are byte-unchanged between `1d8b7ab31` and the tip (`git diff --stat` empty), so that red still
  applies to the same keying code. The harness's own control-presence expected-red did run (see below).

## Checks per size

Same list and same results at each size (checks recorded as `walks`; the run prints "runs: 2" as before):

| Check (id) | desktop 1280x800 | tablet 834x1112 |
|---|---|---|
| source-model-review-controls-mounted (R-11) | PASS | PASS |
| source-model-baseline-stores-source-object-signatures (R-11, 12 objects) | PASS | PASS |
| source-model-revision-control-presence-assertion | EXPECTED-FAIL (as designed) | EXPECTED-FAIL |
| presentation-revision-binding (R-13) | PASS | PASS |
| presentation-comment-and-typed-decision-survive-reload (R-13, 1 comment, 1 decision) | PASS | PASS |
| presentation-absent-on-changed-revision (R-13, summary "not started") | PASS | PASS |
| presentation-returns-on-presented-revision (R-13) | PASS | PASS |
| two-model-shared-coordinate-alignment (R-12, not claimed here) | PASS | PASS |
| identity-based-object-diff-and-highlight (R-11, not claimed here; 15 objects, 1 added, 1 removed, 1 changed) | PASS | PASS |
| presentation-control-presence-assertion | EXPECTED-FAIL (as designed) | EXPECTED-FAIL |

Per size: 8 PASS and 2 EXPECTED-FAIL (the two expected-red control-presence assertions that hide the controls and require the assertion to fail), 4 of the 8 PASS
are the R-13 checks. Overall check `desktop-and-tablet-green-plus-expected-red` PASS. Browser errors 0. Captures 18.

## What I read myself

Opened with the Read tool, at full size:

- desktop `r13-revision-bound-presentation.png`: Typed review decisions 1, "Approved for this review - Review Example - 2026-10-28", the comment text box empty after save (the name box keeps its text).
  (The comment itself sits above the fold in this capture; the harness asserts it by page text, and the reload capture below shows it.)
- desktop `r13-changed-revision-not-presented.png`: the panel reads "Client presentation - not started", "Presented revision:" followed by the 64-character `ccc...c`
  revision, a "Start presentation from this view" button and no record, with a revised Wall 4 in the diff above.
- desktop `r13-presented-revision-back.png`: "Presentation created ... Comments and decisions bind to revision e592dca95ae12b6c", Viewer comments 1
  ("Review Example ... Check the entry opening against the current layout."), Typed review decisions 1 ("Approved for this review - Review Example - 2026-10-28").
- tablet `r13-revision-bound-presentation.png`: record bound to revision 6528ba3107ef2cee, Viewer comments 1 with the comment text, Typed review decisions 1 with the
  approval, name and date fields still filled.
- tablet `r13-changed-revision-not-presented.png`: "Client presentation - not started" and "Start presentation from this view", no record, the diff
  (1 added, 1 removed, 1 changed, 13 unchanged) above it.
- tablet `r13-presented-revision-back.png`: the same record bound to revision 6528ba3107ef2cee as in the first tablet capture, comment and approval present, form fields empty after the
  remount (the record returned, the drafts did not).
- desktop and tablet `r13-presentation-hidden-expected-red.png`: the Authored design panel with the presentation controls hidden (display none), as the expected-red step requires.

None of the captures shows either new B-12 sentence. That is expected: the harness uses one window, and the sentences appear only when another window wrote in between.
I did not open the R-11 and R-12 captures (not claimed here); they were produced by the same passing run.

## What I relied on

- The harness's own assertions on page text and `data-revision` attributes (the record's `data-revision` equals the canvas `data-scene-sha256`, the persisted record survives a
  reload, the record count is 0 on a changed revision and the summary matches "not started", the record returns on the presented revision with its comment and typed
  decision). The captures corroborate them, they are not the proof.
- The store action `setDesignedBuilding` to change the revision and put it back (a script step, as in the original package), not a Design-workspace edit.
- The 2026-10-29 package for the original red (revision-keying) run, as above.

## Differences from the last pinned run (`1d8b7ab31`, same harness)

Compared the new JSON with the previous run's with volatile keys dropped (times, host, node, base URL, commit, subject, bytes, hashes, scene SHA-256):

- Same schema, result PASS, 0 browser errors, 18 captures with the same file names, 4 walk entries with the same check names, results, counts (12 source objects, 15 model objects,
  1 added / 1 removed / 1 changed, 1 comment, 1 decision) and the same changed-revision summary ("Client presentation - not started").
- The only value differences are random: the authored demonstration design generates fresh wall ids and so a fresh scene SHA-256 every run (the previous run's desktop and
  tablet scene SHA-256 already differed from each other), so `changedId`, `removedId` and the presented-revision SHA-256 differ. No check name, result or count differs.
- Source commit `1d8b7ab31` -> `c4e1208fc`.
- B-12 change in `src/studio/ModelReviewControls.tsx` (49 lines, `git diff 1d8b7ab31 HEAD`): issue and revision writes go through `applyModelIssueChange` and `addModelRevision`; the
  presentation save goes through `saveModelPresentationChecked`, which refuses a write built on an older copy and shows `PRESENTATION_NEWER_COPY` ("The presentation changed
  in another window, so this change was not saved and the newer copy was kept ..."); two status lines (`model-issue-kept-others`, `model-revision-kept-others`) appear only
  when another window saved in between. In this single-window run every presentation save succeeded, so no check about comments, issues or presentation differed. The new code path
  is exercised by the B-12 package and its 19-test suite, not by this harness. The new module `src/studio/modelReviewConcurrency.ts` is imported by `ModelReviewControls.tsx`
  but is not in the row's Code list (the chief decides whether to add it).

## Limits

- Records are local to the device; there are no accounts. A typed decision is a recorded review decision, not a signature or legal acceptance (the panel says so).
- The revision is changed by a script step, not by a Design edit. The demonstration model is synthetic.
- This run does not exercise the stale-window case (two windows); B-12's own package does. The revision-keying expected-red is not re-run here (above).
- Headless development-browser proof only: no production, native or hardware claim. Jev review is pending and nothing here claims approval.

Pin: Code commit `c4e1208fc8ff3950f859fdafef98958d4e5fd400`. Code: `src/studio/modelPresentation.ts`; `src/studio/ModelReviewControls.tsx`; `src/studio/modelPresentation.test.ts`. Re-proof: proof/growth/2026-11-06-reprove-R-13/README.md.
