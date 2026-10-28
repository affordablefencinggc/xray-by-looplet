# U-08 opening drawings: honest status and a stop (w-services, 2026-10-29)

Branch `feature/ux-import-progress`, on top of `feature/ux-high-dpi` (which sits on the U-13 branch).
Code commits: `8338856a4` (engine, status line, Studio wiring) and `662e0f626` (the cancel register).

## What was missing (measured)

U-08 named drawing import, price-sheet import and PDF/CSV export as having no progress text or
stop. Measured here: a 90 MB synthetic PDF takes about 1.8 s to open on this machine, with nothing
on screen but the spinning logo for the first 1.5 s, and no way to stop it.

## What changed

- `engine.ts`: `pickAndImportPlans` and `importPlanFiles` take an optional progress callback (file
  name, its place in the selection, size, step: reading or preparing) and an abort signal checked
  before each file, before each sheet preparation and before returning. A stop throws
  `PlanImportCancelledError`, so the store's import transaction is never called.
- `importProgress.ts` (new), `Studio.tsx`: one status line above the Drawings pane: "Opening
  synthetic-large-a.pdf (1 of 2, 45.0 MB): reading and checking the file. Nothing is saved until
  every file is checked." with Stop opening; then "Saving ... This cannot be stopped part way, so it
  finishes or nothing is saved." with no stop; after a stop, "Opening stopped. Nothing was added to
  this project." Only one import runs at a time.
- `adversarialCancelFiles.test.ts`: the new stop is entered in the cancel register (its census test
  failed until it was).
- Tests: 4 new in `engine.batch.test.ts` (registered).

## Evidence

- `tests/red-before-code.log`; `tests/red-fix-broken.log` (stop checks removed: the stop test red).
- `browser/import-progress.mjs`, `.json`, `runs/`, `tests/browser-green.log`: green at both sizes, 2
  checks and 3 captures each, 0 browser errors. Two 45 MB synthetic PDFs, generated at run time by
  `fixture/make-large-synthetic-pdf.mjs` (deterministic; sizes and SHA-256 in the JSON): the line
  names the file, "1 of 2" and 45.0 MB with Stop opening; after Stop it reads "Opening stopped.
  Nothing was added to this project." and the Open a drawing card is still there; chosen again and
  left alone, both drawings are in (Project lists "2 of 2 plans").
- `tests/browser-red.log`, `runs-red/`: with Stop opening wired to do nothing the journey goes red at
  both sizes; the capture shows the drawing added after Stop was pressed.
- All green captures and the decisive red capture were opened and read.
- Gates on 662e0f626: run-src-tests 4867 tests, 4866 pass, 0 fail, 1 skipped; tsc 0; build 0;
  planning 34/34.
- Expiry: Studio.tsx is listed by ticked rows T-01, T-09, D-02; each re-run on this tip and PASS:
  `proof/growth/2026-10-29-ux-reprove2-{T-01,T-09,D-02}/`.

## Limits (U-08 stays partial)

- Price-sheet import (which stores nothing until its explicit save) and PDF/CSV export still have
  no progress text or stop.
- The desktop (Tauri) picker reads files natively; there the stop takes effect only after the native
  read returns, before saving.
- The synthetic fixture's title text sits above the page edge, so its captures show only its line.
- Remaining boundary: price-sheet import and PDF/CSV export have no progress or stop.

## Proposed register wording (U-08, append)

"Drawing import 2026-10-29 (w-services): opening drawings now shows a status line naming the file,
its place in the selection, its size and the step, with Stop opening; a stop before saving adds
nothing, and the line says so; saving says it cannot be stopped part way. Green at both sizes with
two 45 MB synthetic PDFs, red at both sizes when Stop is disconnected; every capture inspected. Code
commits `8338856a4`, `662e0f626`. Proof: `proof/growth/2026-10-29-ux-import-progress/README.md`.
Remaining: price-sheet import and PDF/CSV export."
