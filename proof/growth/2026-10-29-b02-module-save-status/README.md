# B-02: the header never says "Saved on this device" while a module record did not save, and it names the module

No register row is ticked by this work. Synthetic fixtures only (the app's own demonstration design, filler text). Development server and headless Chromium only; no production, native or customer-data claim. Jev review is pending and no approval is claimed.

## What was wrong (measured)

B-02's named boundary: "only the price-book library has this status. Other module records (BOM, recipes, industry drafts, architect) keep their existing feedback".

Measured in the browser (red run below): with the browser's storage full, loading a design fails. The design workspace says "Design was not saved: this browser's storage is full ...", but the header chip still says "Saved on this device". The chip read only the project record. A module keeps its own record, and that record can fail to save while the project record is fine.

## What changed

- `src/studio/persistence/moduleSaveStatus.ts` (new) records, per project and module, the last write that did not land. Each module writer reports after every write it attempts, and a failure stays until that module's next confirmed write. The record is in memory for this window only.
- The three writers report through it:
  - `src/studio/architect/persistence.ts` (`saveArchitect`): the design. A blocked session that was not attempted is not reported.
  - `src/studio/bomPersistence.ts` (`saveBomState`): the bill of materials state, in the shared plain words: "The bill of materials was not saved. This browser's storage is full, ...".
  - `src/studio/fencingRecipePersistence.ts` (`saveFencingRecipeSet`): the fencing recipes.
- `src/studio/projectIdentity.ts` (`saveStateOf`): while the open project has a module failure, the state is "error" and the label is "Not saved: needs attention (the design)". Several failures are listed together, for example "(the bill of materials, the design)". The hover text says "The project record is saved, but the design was not: <the module's own sentence>". A project-record failure is still said first.
- `src/studio/Studio.tsx`: the save chip reads the open project's module failures.
- Industry drafts already have their own honest line ("Saving draft inputs", "Draft inputs are not saved.", "Draft inputs saved on this device for this project.") and were not changed. Price books were done on 22 Oct.
- Tests, all in existing files (no new test file), each red before the code:
  - `ownerJourney.test.ts` (3): the per-project, per-module record; the header label and hover text; a failed design write reported, then cleared by the next one.
  - `bomPersistence.test.ts` (1) and `fencingRecipePersistence.test.ts` (1): a quota failure reported in plain words, then cleared.

## Evidence

`browser/b02-module-save-status.mjs <base url> [--expect-red] [--viewport=desktop|tablet]`, headless Chromium, fresh context, 1280x800 and 834x1112, real clicks.

- The header first says "Saved on this device".
- In Design > Architectural workspace, the browser's storage is filled for real: filler keys are written until the browser refuses, 15 keys and 5,239,488 bytes. Then Load demonstration is clicked. At both sizes:
  - The design says "Design was not saved: this browser's storage is full. Your stored design is unchanged. ...".
  - The stored design is as it was (none), and the project record is byte-identical.
  - The header chip is in the error state and says "Not saved: needs attention (the design)". Its hover text is "The project record is saved, but the design was not: Design was not saved: this browser's storage is full. ...".
- The filler is then removed and Load demonstration clicked again: the design is stored (5 walls) and the header says "Saved on this device".
- Green at `d03bef03`: `browser/b02-module-save-status.json` (PASS, 2 viewports, 4 captures, 0 browser errors).
- Red, with the chip made to ignore module failures in `src/studio/Studio.tsx` (the JSON's `source.changes` names it): `...-red-desktop.json` and `...-red-tablet.json`, each FAIL at "the header is not in the saved state (says: Saved on this device)". The red capture shows the design's "was not saved" box under a header that says "Saved on this device", which is exactly the defect.
- Captures read (4 green, 2 red), at both sizes:
  - 01: the design error with the header "Not saved: needs attention (the design)" in red; in the red run, the header says "Saved on this device".
  - 02: the demonstration design saved, with the header "Saved on this device".

## Ticked rows this branch expired, re-run here

`src/studio/Studio.tsx` is listed by T-01, T-09 and D-02, and `src/studio/architect/persistence.ts` by C-09. Each was re-run on this branch at `d03bef03` with a copy of its latest re-proof harness: `proof/growth/2026-10-29-b02-reprove-T-01`, `-T-09`, `-D-02` and `-C-09`. Their READMEs give the result and the pin text for the chief.

## Limits

- The browser run drives the design only. The bill of materials state and the fencing recipes are proved by unit tests: their writes happen inside larger flows (a material build, recipe edits).
- A module failure is kept in memory for this window. After a reload the header starts clean, and the module's own store reads back what was stored.
- Industry drafts and price books keep their own status lines and are not reported to the header.
- The storage was filled with localStorage filler; this is real browser refusal, not a disk-full.

## Proposed register wording

B-02: the boundary "only the price-book library has this status; other module records keep their existing feedback" is closed for the design, the bill of materials state and the fencing recipes:
- Each write is reported.
- While one did not land, the header never says "Saved on this device": it says "Not saved: needs attention (the design)" and gives the module's own sentence on hover.
- In a real browser at desktop and tablet, with storage filled for real, a design that could not be stored gave exactly that header. Once storage was free, the next design save stored it and the header said Saved again.
- With the header made to ignore module failures, the same run shows "Saved on this device" over the design's "was not saved" box.

Industry drafts and price books keep their own honest lines. Code commits `eb345d88`, `d03bef03`; proof `proof/growth/2026-10-29-b02-module-save-status/README.md`. Still open: the BOM state and recipes are proved by unit tests, not a browser run; the status is per window; no production or native build. Remains partial.

## Gates (branch `feature/lifecycle-save-status` at `d03bef03`, from integration `0c23bdb0`)

- `node scripts/run-src-tests.mjs`: 14 batches, 5276 tests, 0 failures, exit 0 (no new test file; the tests are in ownerJourney.test.ts, bomPersistence.test.ts and fencingRecipePersistence.test.ts).
- `npx tsc --noEmit`: exit 0. `npm run build`: exit 0 (the database migration step is skipped because `DATABASE_URL` is unset).
- Planning suites: 34 of 34 pass.
- `node scripts/proof-expiry.mjs`: 15 of 15 verified pricing rows current. `--register`: 41 of 45 other ticked rows current; T-01, T-09 and D-02 (Studio.tsx) and C-09 (architect/persistence.ts) are expired by this branch and re-run here (all PASS at both sizes): `proof/growth/2026-10-29-b02-reprove-T-01`, `-T-09`, `-D-02`, `-C-09`. The chief re-pins. The tests were first added to persistence.test.ts, which expired X-02; they were moved to ownerJourney.test.ts (`d03bef03`) so X-02 stays current.
- `@pdf-lib/fontkit@1.1.1` installed with `--no-save --ignore-scripts`, as the chief relayed for integration 0c23bdb0; nothing else installed.
- Commits: `eb345d88` (module save status, the three writers, the chip, tests), `d03bef03` (tests moved).
