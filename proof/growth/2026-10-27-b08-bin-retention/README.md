# B-08: a permanent delete removes everything for the project, with real IndexedDB rows, and a binned project has a retention period

No register row is ticked by this work. Synthetic fixtures only (a public synthetic PDF, an invented 1x1 image, invented records). Development browser only. Jev review is pending and no approval is claimed.

## What was wrong (measured)

B-08's named boundaries: projects only (no bin for lines, sheets or drawings); no retention period or purge; the browser run never exercised real IndexedDB drawings or photos; only keys of the form `xray:<module>:v<N>:<project id>` were removed.

Reading the delete showed the last boundary was worse than stated. The old `permanentlyDeleteProject` matched keys by one pattern (id from the fourth `:` segment on), so a permanent delete left behind, forever and unreachable from the screen: the connection review (`xray:connection-trial:<id>:<sha>`), industry drafts (`xray.industry-drafts.v1:<id>`), sheet organisation (`xray.sheet-lifecycle.v1:["<id>",...]`), and every record held in IndexedDB other than the drawings and photos: project materials, assistant conversations, assistant files, assistant task records and saved site models. In this run's browser journey a project with real work has 13 local keys and one row in each of those 7 IndexedDB families; the new delete removes all of them.

## What changed

- `src/studio/projectData.ts` (new): which keys belong to a project. A project owns a key when its id is a whole `:`-separated segment (never a prefix) or the first item of a sheet key, so `job-1` is never `job-10` or `job-1-copy`.
- `src/studio/projectDataBrowser.ts` (new): the IndexedDB record stores (count and remove by exact project id), opened only when the database already exists (the version-change request is aborted when it would be new, so a delete never creates an empty database that would break its owner). Saved backups are deliberately not in it.
- `src/studio/projectRecycleBin.ts`: the delete uses both; `describeProjectDeletion` counts before anything is touched; the built-in sample drawing is not counted as a stored original; a failing store leaves the project in the bin for a retry; a 30 day retention (`binRetention`, `expiredBinEntries`) and `purgeExpiredBin`, which needs the typed phrase `delete expired`, deletes only binned projects past their period, carries on past one that fails and names it. Nothing is ever deleted automatically.
- `src/studio/persistence/retention.ts` (new): the periods (shared with B-14).
- `src/studio/ProjectLibrary.tsx`: the bin rows show `Kept until <date>: N days left.`; the delete review says exactly what will go (`This will remove 13 saved records, 1 source drawing, 1 evidence photo, and held elsewhere: project materials (1), ...`) and that saved backups are kept; a `Delete expired projects` section appears only when something is past its period.
- Tests (inside existing `projectRecycleBin.test.ts`, no new test file): every key shape and a neighbour's, the record stores by exact id, a failing store, the review counts, the sample drawing, retention, the expired list, the typed phrase, a purge that carries on past a failure; the key-ownership tests (including near-ids and odd characters). Break-it runs: old key matching (4 failing), purge ignoring the phrase (1 failing), restored.

## Evidence

`browser/b08-bin-retention.mjs <url> [--expect-red] [--tag=name] [--viewport=desktop|tablet]`, headless Chromium, 1280x800 and 834x1112, real clicks and typing.

- "Doomed" gets real work: a drawing opened through the file chooser, a sheet renamed, an evidence photo added through Checks, so the drawing and photo are real IndexedDB rows. The other families are written through each owning module's own save function (the app has no screen for them in this build): connection review, industry drafts, takeoff, reference rates, framing defaults, project materials, a conversation, an assistant file, an assistant task record (with its event) and a saved site model (a minimal valid GLB). Neighbour keys that only start with the id (`<id>-copy`, `<id>0`) are planted.
- Checks: before, 13 local keys and one row in each of 7 IndexedDB families (counted through the stores); three projects binned, each showing `Kept until ...: 30 days left`; restore and bin again adds or removes no key; the review counts match; a wrong-case name does not unlock the button; after the typed-name delete no local key and no IndexedDB row of the project remains, the neighbour keys and the open project's rows are untouched, and a project still in the bin keeps its rows; "Aged" is moved 31 days back (the clock cannot be waited out; Refresh is pressed), its row says its retention period has passed and nothing is deleted until you choose, the expired section lists only it, a wrong-case phrase does not unlock it, the typed phrase deletes it and every one of its rows while "Young" and the open project keep theirs.
- Green on the branch tip: `browser/b08-bin-retention.json` (PASS, 2 viewports, 10 captures in `runs/`, 0 browser errors).
- Red (the delete's record stores switched off in `ProjectLibrary.tsx`, the old behaviour): `browser/b08-bin-retention-red-no-records-desktop.json` and `...-tablet.json`, each FAIL at the check that no IndexedDB row remains (materials, conversation, files, task records and the saved site model still hold their row, while the drawing, photo and local keys are gone); the red captures (01 bin, 02 delete review) are in `runs-red/`.
- Captures read (all 10 green, 4 red): 01 the bin with retention lines; 02 the delete review with the counts and the typed name; 03 the notice naming what was removed; 04 the expired section with the typed phrase; 05 after the purge, at both sizes.

## Limits

- Individual priced lines have no bin and no undo (`removePricedLine` deletes). A bin for them lives in `priceBooks.ts` and `PriceBookPanel.tsx`, which 14 verified rows depend on; changing them would expire those rows, so it was not started. Sheets and drawings already have archive and recover under D-04 and D-05; this is a bin for whole projects.
- The retention period is informational and the purge is always explicit: no automatic purge exists (OWNER-QUESTION).
- Saved backups of a deleted project are kept (they are the recovery copies); the library says so. There is no backup delete in the app yet.
- The drawing, photo, site-model, task-record and other IndexedDB stores were counted and removed by exact project id in a real browser; the 30 days is simulated by moving the bin date.
- The delete review's counts come from the library's own stores, not from a scan of every IndexedDB database in the browser.

## Proposed register wording

B-08: the boundaries "the browser run did not exercise real IndexedDB drawings or photos", "only keys of the form xray:<module>:v<N>:<id> are removed" and "no retention period" are closed: a permanent delete in a real browser removed a drawing, an evidence photo, 13 local keys of every shape and the project's materials, conversations, files, task records and saved site models, leaving neighbours and other projects untouched; a binned project shows a 30 day retention and projects past it are deleted only on a typed phrase, never automatically. Code commits `a0138a23` (the delete, retention), `883352f5` (library UI), `ce8fe69e` (sample drawing not counted), `ba0f8d65` (wording); proof `proof/growth/2026-10-27-b08-bin-retention/README.md`. Still open: no bin for individual priced lines, no automatic purge, no backup delete. Remains partial.

## OWNER-QUESTION

Should a project in the bin be purged automatically after 30 days? Safe default applied: no. Saved backups of a deleted project are kept.

## Gates (branch tip `e33f91c5`, which merges integration `e6fe47a5`; evidence runs were made on that same code)

- `node scripts/run-src-tests.mjs`: 13 batches, 4506 tests, 0 failures, exit 0 (the manifest accepted it, so no new test file is unregistered).
- `npx tsc --noEmit`: exit 0, no output.
- `npm run build`: exit 0 (the database migration step is skipped because `DATABASE_URL` is unset).
- Planning suites (assessment, audit-crosswalk, audit-reference-lock, evidence-paths, coordination): 34 tests, 34 pass.
- `node scripts/proof-expiry.mjs`: 15 verified rows, 15 current, 0 expired, 0 unpinned. Partial rows made stale by this branch: B-03, B-08, B-14, Z-10 (their own code moved) and Q-12 (`projectRegistry.ts` changed); they still say partial. Python engine suite: not run (nothing under `engine/python` changed).
- Commits, by row: Z-10 `0d776a38`, `33602a3d`; B-14 `b820e8d6`; B-03 `c5cbf789`, `3eefb4e2`, `aed4459a`; B-08 `a0138a23`, `ce8fe69e`; shared library and page host `883352f5` (B-03 and B-08), `a409eccd` (B-03 note, Z-10 stack), `ba0f8d65` (B-03 and B-08 wording); merge `e33f91c5`.

## How the red runs were made

Four deliberate breaks were applied to the working tree at the same time (the Z-10 startup journal playback switched off in `WorkspaceStartup.tsx`; the B-03 module copy and the B-08 record-store delete both stubbed in `ProjectLibrary.tsx`; the B-14 takeoff audit switched off in `altitudeTakeoff.ts`), the eight red runs (four rows, two viewports each) were run against that tree, and every break was then restored with `git checkout --`. Each row's harness failed at that row's own check, as its JSON records; the `source.changes` field of a red JSON names the broken file. The green runs above were made on the clean committed tip.
