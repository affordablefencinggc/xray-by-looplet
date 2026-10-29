# I-10 Referenced file management

Worker `w-exchange`, branch `feature/exchange-imports-exports`, own clone `C:\repos\xray-engine-w-assistant`. The register was not edited: the wording at the end is a proposal for the chief. Synthetic files only (three generated SVG drawings). Development browser only: no production, native or hardware claim. Jev review is pending; nothing here is an approval.

## The named boundary

"There is no general external-reference manager for linked drawings." The row's target is "missing external dependencies are reported before issue". In X-Ray a project's original drawings and photos are stored on this device outside the project record, which refers to them by id and SHA-256; measured runs, gates, annotations, the drawing register and supporting documents depend on them, and the handover package is the project backup. Before this change nothing listed them: a backup stopped at the first missing original ("Original plan ... is missing. No backup was saved."), so a project with several missing files had to be discovered one failure at a time, and nothing said what depended on each file.

## What changed

- `src/studio/referencedFiles.ts` (new, `eddda7b0`, `7d0499ba`): every original the project refers to (drawings except the built-in sample, and photos), with its status: stored and verified (the same identity checks a backup applies: project, document id, name, kind, SHA-256 and byte length), missing, not matching its recorded identity, or unreadable (the store refused); and what depends on it: the open drawing, its saved workspace, measured runs, gates, annotations, drawing-register entries (number, title, revision) and supporting documents by title. A summary sentence names every file that cannot be used.
- `src/studio/ReferencedFilesPanel.tsx`, `referencedFiles.css` (new): "Referenced files" at the top of Project > Backups, checked when the dialog opens, whenever the project record changes, and on "Check again".
- `src/studio/ProjectBackups.tsx`: Save project backup checks every referenced file first and, if any cannot be used, refuses with one sentence naming all of them ("2 referenced files cannot be used: A is missing; B is missing. Nothing was saved. Restore them from a backup that holds them, or remove what depends on them."). Nothing is captured.
- A wording fault found in the B-10 re-run capture ("All 1 referenced file is ... and match their") was fixed test-first in `7d0499ba`.
- Tests: `src/studio/referencedFiles.test.ts` (new, 7 tests; register it in `scripts/src-test-files.json`).

## Evidence

Headless Chromium, fresh context per viewport, real pointer events (Open drawing with the file chooser, the Project menu, Backups, Check again, Save project backup), at 1280x800 and 834x1112, on the app's own dev server (port 8133). Journey `browser/i10-referenced-files.mjs`, evidence `browser/i10-referenced-files.json`. Expected names come from the project record the app saved.

Green on code commit `7d0499ba` with no uncommitted change to the source paths it exercises: **14 checks, 6 captures, PASS at both viewports**, zero unexpected browser errors.

At each viewport: three synthetic SVG drawings are opened together with Open drawing; Project > Backups: "All 3 referenced files are stored on this device and match their recorded identity.", each "Stored and verified", the open one "Used by the open drawing.", the others "Used by its saved workspace (scale and view)."; the fixture step then removes two stored originals from the browser's plan store (standing for storage cleared or lost outside the app; the app itself offers no way to delete an original while it is referenced); Check again: "2 of 3 referenced files cannot be used: Synthetic-Ground-Plan.svg is missing; Synthetic-Site-Survey.svg is missing.", both marked Missing; Save project backup: refused with the sentence naming both, and the project's backup count stays 0; after a reload the same two are reported (read from storage, not remembered by the page).

Captures (`runs/<viewport>/`), each opened and read: `01` all three stored and verified; `02` two missing, by name, with what uses them; `03` the refusal naming both, under the list.

### Red runs (each fails at BOTH viewports)

Reproduce by applying the edit by hand, running the journey with `--expect-red --tag=<tag>`, then `git checkout` the file. `tests/breaks.mjs` applies each break, runs the guard and restores the file (`tests/breaks.json`).

| Tag | Break | What failed |
|---|---|---|
| `not-mounted` | `ProjectBackups.tsx` does not show the referenced files | the section never appears (20 s wait) |
| `no-precheck` | Save project backup does not check first (the code before this row) | the refusal names only the first file: "Original plan "Synthetic-Ground-Plan.svg" is missing. No backup was saved." |
| `missing-as-present` | a missing original reported as stored | after Check again the list still reads "All 3 referenced files are stored" |

Each keeps `runs-red-<tag>/<viewport>/red-at-the-failed-check.png` (all six opened) and `browser/i10-referenced-files-red-<tag>.json`.

Unit breaks against `referencedFiles.test.ts`: missing reported as stored, sample drawings counted, mismatched bytes accepted, photos not checked, runs not named, the drawing register not named, an unreadable store counted as present, the refusal naming only the first file, and the backup not checking first: 9 of 9 red (re-run after `7d0499ba`). With the three browser reds, 12 of 12.

## Ticked row this change expired, re-run here

B-10 (Backup integrity preview) lists `ProjectBackups.tsx`. Its own harness, copied unchanged from its 2026-10-29 re-proof into `proof/growth/2026-10-29-exchange-reprove-B-10/browser/`, run on `7d0499ba` (`tests/reprove.mjs`, `tests/reprove.json`): **PASS at both viewports**; the four captures were read (the clean integrity review, and the restore refused for the corrupt original; the new Referenced files section sits above them, here "The 1 referenced file is stored on this device and matches its recorded identity."). `verify.mjs` and the steps file of B-10 were not touched: re-pinning is the chief's.

## Gates

Logs in `tests/`, each headed with the tip it ran on (`7d0499ba`).

| Gate | Result |
|---|---|
| Source tests | the repo runner logic with the manifest plus this branch's four unregistered files (three are registered on integration since wave 5; `referencedFiles.test.ts` is new): 516 files, 5,083 tests, 5,082 pass, 0 fail, 1 skipped as before (`src-tests.log`) |
| `npx tsc --noEmit` | exit 0 (`tsc.log`) |
| `npm run build` | exit 0; 3,037 client modules transformed (`build.log`) |
| Planning suites (five files) | 34 of 34 (`planning.log`) |
| `node scripts/proof-expiry.mjs` and `--register` | B-10 expired by this row and re-run above; D-03, D-07, D-08, D-13 and D-15 also show expired on this branch only because it does not yet hold wave 5's re-pins of them (`proof-expiry.log`) |

## Proposed register wording (I-10 stays partial)

Remaining: Partial. Project > Backups now lists every original drawing and photo the project refers to, with its status (stored and verified against its recorded identity, missing, not matching, or unreadable) and what depends on it (the open drawing, its workspace, measured runs, gates, annotations, drawing-register entries and supporting documents); Save project backup checks them first and refuses with one sentence naming every file that cannot be used, so missing dependencies are reported before a handover package is made. Browser run at 1280x800 and 834x1112 with real input: three drawings listed as stored, two removed from storage reported missing by name, the backup refused naming both, the same after a reload; red when the list, the check before saving or the missing status is removed (`eddda7b0`, `7d0499ba`, `proof/growth/2026-10-29-exchange-i10/README.md`). Still open: there is no external reference in the CAD sense (a design does not link other drawing files; DXF imports become the design's own geometry), so there is no re-path or reload of a moved linked file; the check runs in the Backups dialog and before a backup, not before a drawing-set issue (D-13's issue export uses only the design) or a PDF export; the native CAD bridge's own report of an absent engine is unchanged and not re-proved here.

## Limits

- Removing the originals is a fixture step (the browser's plan store is changed by the harness); the app has no delete for a referenced original, which is the case this check exists for.
- Photos are checked by project, id and SHA-256 only (their store has no name or kind in the record).
- The report is of this device's storage; a project opened on another device would show its own state.

## Commits

- `eddda7b0` code and tests; `7d0499ba` one-file wording.
- The proof commit that adds this package and `proof/growth/2026-10-29-exchange-reprove-B-10`.
