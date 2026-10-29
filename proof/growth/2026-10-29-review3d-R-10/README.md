# R-10 Markups and threaded issues: re-proof on current integration (w-services, 2026-10-29)

Acceptance: "Issue preserves author, status, due date and model references."

Base: integration e36bd114, branch `feature/review3d-rows`. The feature is codex-b's Topic 3 work (`src/studio/modelIssues.ts`,
`src/studio/ModelReviewControls.tsx`, `src/studio/projectBackup.ts`, `src/studio/workspaceRestorePlan.ts`), merged in b38cd18c. No product
code is changed by this package.

## What this run adds to codex-b's proof (proof/growth/2026-10-28-r10-issues)

The earlier harness checked status, due date, the comment and the saved camera after a backup restore. It did not re-check the author, the
object references or the model revision, and the due date was only ever the one set at creation. `browser/r10-issues.mjs` is a copy with:

- the North issue's due date changed after creation (2026-11-04 to 2026-11-06), and the changed date must be what comes back;
- after clearing the issue store, reloading and restoring the v4 project backup, the restored issue must show its author (Alex Builder), its
  object reference (the ID picked from the model's object search), the model revision it was saved against (the exact scene SHA-256 stored with
  it), the threaded comment's author (Sam Reviewer), the status "in progress" and the changed due date;
- a capture of the restored issue taken before those checks, and an evidence file with the commit and source tree state.

Everything else is unchanged: two issues are created through the form, a threaded comment is added, status is changed, the list is filtered
and sorted, JSON and CSV are exported, the backup is saved, downloaded, the store cleared, the backup imported and restored, and "Open saved
issue view" puts the issue's camera back.

## Runs

Headless Playwright Chromium (walk-lib), desktop 1280x800 and tablet 834x1112, against the dev server at 127.0.0.1:8131, clean source tree.

- Green: `r10-green.json` and `r10-green.log`, PASS at both sizes, no browser errors. `restoredChecks` records, per size: author Alex Builder,
  references [opening-1], model revision 687e7f12...c10519, due date 2026-11-06, status in-progress, comment author Sam Reviewer.
- Expected red: `red-break-references.diff` makes `parseModelIssueArchive` drop every issue's object references on read (it is restored
  afterwards). `red-break-references.log` shows the desktop run failing at "object reference after restore ... Objects: none", and
  `runs-red-references/desktop-1280x800-restored-issue.png` shows the restored issue with "Objects: none". Desktop only.
- Captures read: `runs/desktop-1280x800.png`, `runs/tablet-834x1112.png`, `runs/*-restored-issue.png` (author, due date 06/11/2026 in the
  date field's dd/mm/yyyy display, "Objects: opening-1", "Model revision: 687e7f12...", the comment by Sam Reviewer) and the red capture.

The harness's middle-dot literal was replaced by its JavaScript unicode escape (backslash u00b7) after the green run (to keep the new proof text ASCII); the string is
the same. The package is re-run on the final branch code with the other R rows (see the lane README).

## Limits (unchanged by this package)

- Authors are typed names, not verified accounts (there are no accounts).
- Exports are X-Ray JSON and CSV, not BCF.
- Objects are chosen through the object search box and the selection, not by a click on the 3D model in this run.
- Issues live on this device and in its project backups; they are not shared between people.

## Final re-run on the branch code

Re-run at aecf38d9b (branch tip with the R-06, R-07 and R-11 code; clean source tree), dev server 127.0.0.1:8131. The first two attempts (`r10-final-rerun-attempt-1.log`, `-2.log`), on a dev server that had been running
through branch switches for hours, stopped at the harness's own precondition "reload starts at a camera different from the saved issue view"
with `latestModelView()` returning null; the issue checks before it had passed. After a dev server restart the run PASSED at both sizes
(`r10-green.json`, `r10-green.log`: author, object reference, model revision, changed due date, status and comment author restored; saved
camera reopened). The cause of the two stops was not established; a module loaded twice by the long-running dev server is suspected, not
shown. All four captures read again.

## Re-run at the wave 12 merge (1d8b7ab31)

Run at code commit `1d8b7ab31`: wave 12 (`05937e5d9`) merged into `feature/review3d-rows` (`ac9ad8855`) plus the designed-model PNG footer fix; clean source tree, fresh dev
server 127.0.0.1:8131 started after the last branch change and warmed with two page loads. PASS at both sizes on the first attempt (`r10-green.json`, `r10-green.log`): author, status, changed due date, object
reference, model revision and comment author restored from the v4 backup; saved camera reopened. Captures read again.

## Citation for a tick

Code commit `1d8b7ab31`. Code: `src/studio/modelIssues.ts`; `src/studio/ModelReviewControls.tsx`; `src/studio/projectBackup.ts`; `src/studio/workspaceRestorePlan.ts`;
`src/studio/projectBackup.test.ts`. Proof: `proof/growth/2026-10-29-review3d-R-10/README.md`.

## Proposed register wording (R-10)

partial, proposed for the chief's decision on verified. "On the automatic plan trace of a synthetic plan, at desktop 1280x800 and tablet
834x1112: two issues are created with a title, a typed author, a due date and model object references, each saving the camera and the exact
model revision; a threaded comment is added, the status changed and the due date changed after creation; after the issue store is cleared and
a v4 project backup restored, each issue comes back with its author, status, changed due date, object references, model revision and comment
author, and its saved camera opens. Red when object references are lost on read. Code: src/studio/modelIssues.ts,
src/studio/ModelReviewControls.tsx, src/studio/projectBackup.ts. Proof: proof/growth/2026-10-29-review3d-R-10/README.md. Limits: typed
names, not accounts; JSON/CSV, not BCF; local to the device and its backups."
