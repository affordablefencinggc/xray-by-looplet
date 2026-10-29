# B-09 (also V-03 and Z-07): a complete project handed over as a downloaded backup and restored into a fresh browser profile

No register row is ticked by this work. Synthetic fixtures only (the public synthetic plan, an invented 1x1 PNG, the synthetic B-03 rates CSV, invented records). Development server and headless Chromium only; a fresh browser profile is not a clean machine, and no native, installed-app or production claim is made. Jev review is pending and no approval is claimed.

## What was wrong (measured)

- B-09's named boundary: "complete sources/models/rates/evidence fixture coverage, excluded assistant/runtime/model-preference context, installed/native and clean-machine acceptance". V-03 (staff handoff package): "full reviewed-context fixture coverage, explicitly excluded assistant/runtime context and actual named-recipient acceptance". Z-07 (disaster drill): "clean-machine and native disaster drills with complete project context; a fresh browser context is not a clean machine".
- Measured by this run (first version, before the fix): restoring a full project into a fresh profile left behind twelve record families. The Backups screen named only some of them. It did not mention:
  - assistant task records, attached files and context notes;
  - saved site models;
  - framing defaults;
  - the workspace colour, panel layout and last screen;
  - 3D view display settings (section cuts and hidden layers);
  - that project reference rates are restored only when the restore review's box is ticked.
- The contents list of an imported package showed an empty bullet: the industry drafts had no label.

## What changed

- `src/studio/projectBackup.ts`: `BACKUP_EXCLUSIONS` (shown under "Not included" in Backups and in the portable archive) now names every family this run measured a backup leaving behind:
  - assistant conversations, tool history, task records, attached files and context notes;
  - construction-runtime jobs;
  - saved site models;
  - framing defaults (set them again after restoring);
  - the workspace colour, panel layout and the last screen shown;
  - 3D view display settings (section cuts and hidden layers);
  - source-model location notes and appearance settings;
  - project reference rates, unless chosen in the restore review;
  - unsaved form edits, the design's undo history, accounts and credentials.
- `src/studio/ProjectBackups.tsx`: the contents list names "Industry drafts". The label map is now typed by backup record (`Record<keyof BackupRecords, string>`), so a new record kind cannot be added without a name; `tsc` failed (TS2741, `industryDrafts` missing) before the label was added.
- Tests (inside the existing `src/studio/projectBackup.test.ts`, no new test file): twelve tests, one per measured family, require the Not included list to name it; nine failed against the old list.

## Evidence

`browser/b09-complete-restore.mjs <base url> [--expect-red] [--viewport=desktop|tablet] [--discover]`, headless Chromium, 1280x800 and 834x1112, real clicks, typing, the real file chooser and the real download. Two browser profiles per size: A, the sender, and B, the recipient, a fresh profile with nothing in it.

- Sender, real work through the screen:
  - the synthetic plan opened through Open drawing;
  - sheet 1 renamed "Garden site plan";
  - a PNG added through Checks;
  - the demonstration design loaded (the model);
  - a supplier price book imported from the B-03 rates CSV, with one reviewed priced line of 2 ea (rates);
  - the Charcoal workspace colour.
- Seeded from the page, said exactly:
  - Through the owning module's function: framing defaults, recipes, project materials, an assistant conversation, an assistant file, a context-log turn, an assistant task record and a saved site model (a minimal GLB).
  - As raw localStorage writes: the component inventory, takeoff and connection review (built with each module's factory), and the industry drafts and reference rates (hand-written objects in the module's format).
- Then, in the sender profile, Backups > Save project backup ("Handoff package B-09") > Download. The downloaded file is 34262 bytes; its SHA-256 is recorded per size.
- Recipient: Backups > Import backup with that file. The person ticks "Restore this project's reference rates from this snapshot" (off by default), then Review restore impact > Restore this snapshot and reload. The start screen says "Restored project and original files verified. Open the workspace to continue."; Open workspace.
- Asserted at both sizes:
  - the recipient has the sender's project open (same id, name and revision 3);
  - the drawing's original bytes arrived (SHA-256 `c895f828...c5198`), shown with the sheet name "Garden site plan";
  - the photo's original bytes arrived (`49779094...e1581`);
  - these records are byte for byte the sender's: the design, supplier price books and priced worksheet, sheet organisation, BOM state, component inventory, recipes, source takeoff, connection review and project reference rates;
  - the industry drafts are equal apart from their generation tag, which a restore renews by design;
  - the project materials row arrived;
  - the contents list names every record, with no empty bullet;
  - the recipient's own first project is still in its library.
- What the backup left behind, measured by comparing every project key and IndexedDB row in A with B: 3D view display settings (section, visibility), the design's undo history, the design-mode and last-pane screen keys, framing defaults, workspace settings, and the assistant conversation, context note, file, task record and saved site model rows. Each one is matched to a line of the Not included list on the sender's screen, and the run fails if one is not.
- Green at `2cd5f5a2` (the tip, which also holds the Q-12 import wording; the run imports a valid package, so that path is not on it): `browser/b09-complete-restore.json` (PASS, 2 viewports, 6 captures in `runs/`, 0 browser errors). The dev server was started directly with Vite, so sign-in was on and its session call answered 404; that line is filtered as "Failed to load resource", as in every lifecycle harness.
- Red at `496dd3f4`, with the Not included list put back to its old four lines in `src/studio/projectBackup.ts` (the JSON's `source.changes` names it): `browser/b09-complete-restore-red-desktop.json` and `...-red-tablet.json`, each FAIL at "what the backup left behind is named on the Backups screen: xray.model-section/v1...". Captures in `runs-red/`.
- Captures read (6 green, 4 red):
  - 01, the sender's Backups dialog (Charcoal) with the backup saved and "What this package includes" open: green shows the nine-line Not included list, red the old four lines.
  - 02, the recipient's review of the imported package: the twelve-line contents list ending "Industry drafts", the reference rates box ticked, current revision 1 against snapshot revision 3.
  - 03 (green only), the recipient with the restored project open: the sheet "Garden site plan" and the drawing with its SHA-256, in the default light colours, since the workspace colour is not carried, as the list says.
  - All at both sizes.

## Limits

- A fresh browser profile on the same machine and the same development server, not a clean machine, an installed app or a native build (B-09, Z-07).
- Framing defaults are not carried (named on screen as "set them again after restoring"). Carrying them, or the workspace colour, means a new backup format (v5): the v4 record schema is strict, so an older app would refuse a v4 package with an extra record. Not built; OWNER-QUESTION below.
- The restore review's per-record labels for a project that does not exist in the recipient yet say "preserve: Existing value remains untouched" for records the restore then writes (the design and others arrived byte for byte). The wording is misleading in that case; not changed here (`BackupRestoreReview.tsx`, `workspaceRestorePlan.ts`). Reported as a finding.
- No named recipient or delivery receipt (V-03): the package was moved between profiles by the run, not sent to a person.
- The downloaded package files were deleted after each run; their size and SHA-256 are in the JSON.

## Proposed register wording

B-09: the boundaries "complete sources/models/rates/evidence fixture coverage" and "excluded assistant/runtime/model-preference context" are closed in a browser:
- A full project was backed up as a downloaded package and restored into a fresh browser profile at desktop and tablet. The project had a drawing, an evidence photo, a design, a supplier price book with a priced line and reference rates, plus sheet organisation, BOM, inventory, recipes, takeoff, connection review, industry drafts and materials.
- The drawing and photo originals arrived with their SHA-256, and every included record arrived byte for byte (industry drafts apart from their renewed generation tag).
- Every record family the backup leaves behind was measured, and each is now named on the Backups screen. Before, six were not: task records, files and context notes, saved site models, framing defaults, workspace colour and layout, 3D view display settings, and reference rates unless ticked.
- The contents list names every record (industry drafts were an empty bullet).

Code commits `2e3f968b`, `496dd3f4`; proof `proof/growth/2026-10-29-b09-complete-restore/README.md`. Still open: clean-machine and installed or native acceptance; framing defaults and the workspace colour are not carried (named). Remains partial.

V-03: the same run is the "full reviewed-context fixture coverage" and "explicitly excluded assistant/runtime context" boundary: the recipient reviewed the imported package (contents and per-record impact) before restoring, and what is excluded is named and measured. Still open: an actual named recipient and delivery. Remains partial.

Z-07: the same run restores complete project context into fresh storage; still open: clean-machine and native disaster drills. Remains partial.

## OWNER-QUESTION

Should a backup carry framing defaults (and the workspace colour) so a handoff keeps the project's framing choices? That needs a v5 backup format. Safe default applied: not carried; the screen says to set them again after restoring.

## Gates (branch `feature/lifecycle-release` at `2cd5f5a2`, from integration `9c388764`)

- `node scripts/run-src-tests.mjs`: 13 batches, 5084 tests, 0 failures, exit 0 (no new test file).
- `npx tsc --noEmit`: exit 0.
- `npm run build`: exit 0 (the database migration step is skipped because `DATABASE_URL` is unset).
- Planning suites (assessment, audit-crosswalk, audit-reference-lock, evidence-paths, coordination): 34 of 34 pass.
- `node scripts/proof-expiry.mjs`: 15 of 15 verified pricing rows current. `--register`: 43 of 44 other ticked rows current, and B-10 expired, because it lists `src/studio/ProjectBackups.tsx`, which this branch changed. Its re-run is `proof/growth/2026-10-29-reprove-B-10-lifecycle/README.md` (PASS at both sizes at `2cd5f5a2`); the chief re-pins.
- Commits: `2e3f968b` (the complete Not included list and its tests), `496dd3f4` (the contents list label, typed by record), and `2cd5f5a2` (Q-12, the import refusal wording, same files). No new test file; nothing installed.
