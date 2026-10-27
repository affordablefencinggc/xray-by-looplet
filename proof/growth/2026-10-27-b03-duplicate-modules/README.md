# B-03: Save As and duplicate carries the module workspaces, and works for a project that has been edited

No register row is ticked by this work. Synthetic fixtures only (a public synthetic PDF, an invented 1x1 image, invented rates). Development browser only. Jev review is pending and no approval is claimed.

## What was wrong (measured)

B-03's named boundary: "other module workspaces (BOM state, recipes, project materials, industry drafts, architect) and assistant conversations are still not copied", and the step record adds "no Save As naming dialog".

Two more defects showed up as soon as the browser journey used a project with real work:

1. Duplicate failed outright for any project that had been edited. The copy restarts at revision 1 but kept the source's revision events (numbered up to the source's revision), so the project record schema refused it: `Revision events require unique IDs and sequences no newer than the job revision`. The earlier B-03 proof duplicated a project that had never been edited. (Found by the first browser run of this work; a failing unit test was written before the fix.)
2. The sentence saying what the copy carried lived inside the Project library, which closes the moment the copy opens, so nobody could read it. (Found when the browser journey went to read it.)

## What changed

- `src/studio/projectDuplicateModules.ts` (new): copies the design, component inventory, recipes, source takeoff, connection review, reference rates, industry drafts, framing defaults, workspace settings, sheet organisation and (through a port) project materials as NEW stored records under the new project identity. Each source record is read, its identity rewritten, validated by its own module's parser, written and read back. An existing target record stops the copy; a failed step undoes everything already written; an unreadable record or one claiming another project is reported and left with the original. Not carried, and named on screen before the copy is made (the list was completed after the 2026-10-28 review, which found four record families the copy dropped without saying so): the BOM state (rebuilt in the copy); issued quotes and the last-apply undo record; assistant conversations, tasks, files and context notes; sheet references, recorded 3D views with their notes, and component location notes (not copied yet); building appearance, the capabilities checklist and screen positions (not copied yet); the upgrade history, export log, scale recovery notes and the design's undo history; saved site models, saved backups and recovery copies.
- `src/studio/projectDataBrowser.ts`: the materials database port.
- `src/studio/projectRegistry.ts`: the copy starts its own history (one create event saying `Duplicated from "<name>" at revision <n>`), which fixes defect 1.
- `src/studio/ProjectLibrary.tsx`: Duplicate now opens a Save a copy review with a name field (starting as `<name> copy`) and the carried and not-carried lists; `Create copy` makes it.
- `src/studio/persistence/projectNote.ts`, `ProjectNoteCard.tsx`, `WorkspaceStartup.tsx`: the summary is a dismissible note over the page (stacked with the Z-10 note), fixing defect 2.
- Tests (inside existing files, no new test file): `pricing/projectDuplicatePriceBooks.test.ts` (10 module-copy tests plus the sentence), `projectRegistry.test.ts` (2: edited project, project with no history), `persistence/recoveryJournal.test.ts` (the note event). Break-it runs: identity not rewritten (5 failing), no undo (2 failing), restored; the edited-project test was red before its fix.

## Evidence

`browser/b03-duplicate-modules.mjs <url> [--expect-red] [--tag=name] [--viewport=desktop|tablet]`, headless Chromium, 1280x800 and 834x1112, fresh profile, real clicks and typing.

- The source gets real work through the screen: a drawing opened through the file chooser, a sheet renamed through Sheets & files, an evidence photo added through Checks, the demonstration design loaded, a supplier price book with a priced line, the Charcoal colour chosen in Settings. Other records are seeded from the page. Framing defaults, recipes and project materials go through the module's own save function. Component inventory, takeoff, connection review, industry drafts, reference rates and a BOM state with `stateRevision 7` are raw localStorage writes of records built with the module's own factory or schema. Industry drafts and reference rates do have screens; they were not used here.
- Then Project > Project library > Duplicate > `Name for the copy` typed > `Create copy`. Checks: the copy has a new project identity and the typed name; the project dialog closed and the note says what was carried; every module family has a record for the copy carrying the copy's identity, none mentions the source id, the sheet name, the Charcoal setting and the framing default travelled, one photo original and one materials row exist for each project, the copy's drawing and photo originals are `ready`; the source's 13 stored records are byte-identical afterwards (screen-position preferences are excluded and said); the copy has no BOM state from the source: if the app has opened one for the copy it is its own empty one (revision 0), and the JSON records which (`found.bomInCopy`); the copy's sheet is renamed and the source reopened still has its own name and byte-identical records; after a reload the copy opens with its own sheet name.
- Green on the branch tip `2c44207a`: `browser/b03-duplicate-modules.json` (PASS, 2 viewports, 8 captures in `runs/`, 0 browser errors).
- Red (the module copy switched off in `ProjectLibrary.tsx`): `browser/b03-duplicate-modules-red-no-modules-desktop.json` and `...-tablet.json`, each FAIL at the note check (the note no longer lists the design and other workspaces); the red captures (the Save a copy review) are in `runs-red/`.
- Captures read (all 8 green, 2 red): 01 the Save a copy review with the name typed; 02 the note over the page with the copy open; 03 the copy's renamed sheet; 04 the source reopened with its own sheet name, at both sizes.

## Limits

- Not copied yet (named on screen under "Not carried over"): sheet references, recorded 3D views with their notes, component location notes, building appearance, the capabilities checklist and screen positions.
- Not carried (also named on screen): issued quotes and the last-apply undo record; assistant conversations, tasks, files and context notes; the upgrade history, export log, scale recovery notes and the design's undo history; saved site models, saved backups and recovery copies. The BOM state is rebuilt in the copy, and priced lines that cite a BOM commit show as needing review until it is. Whether conversations should be copied is OWNER-QUESTION; default applied: not copied.
- The takeoff, connection review and inventory records have no public screen, so those copies are checked by identity, validation and bytes, not by looking at a screen that edits them.
- The copied industry drafts drop their `generation` tag (it names the source's open windows).

## Proposed register wording

B-03: the boundary "other module workspaces ... are still not copied" is closed for the design, component inventory, recipes, source takeoff, connection review, reference rates, industry drafts, framing defaults, workspace settings, sheet organisation and project materials: in a real browser the copy holds its own record of each with the copy's identity, the source's stored records are byte-identical afterwards, and editing one never reaches the other; there is now a Save a copy name step; and Duplicate works for a project that has been edited (it failed before). Code commits `c5cbf789` (module copy), `3eefb4e2` (edited project), `883352f5` (library UI), `a409eccd` (the note), `aed4459a`, `ba0f8d65` (wording), `8358ab77` (the full not-carried list), `2c44207a` (its wording); proof `proof/growth/2026-10-27-b03-duplicate-modules/README.md`. Still open: the copy does not carry sheet references, recorded 3D views and their notes, component location notes, building appearance, the capabilities checklist or screen positions (not copied yet); it also leaves with the source issued quotes and the last-apply undo record, assistant conversations, tasks, files and context notes, the upgrade history, export log, scale recovery notes and the design's undo history, saved site models, saved backups and recovery copies; the BOM state is rebuilt, not copied. Every item is named on screen before the copy is made. Remains partial.

## OWNER-QUESTION

Should the assistant conversations of a project be copied into its duplicate? Safe default applied: no (they record actions taken in the source project).

## Gates (branch tip `2c44207a`; `071764a5` merges integration `3fc9d691`)

- `node scripts/run-src-tests.mjs`: 13 batches, 4718 tests, 0 failures, exit 0 (the manifest accepted it, so no new test file is unregistered).
- `npx tsc --noEmit`: exit 0, no output.
- `npm run build`: exit 0 (the database migration step is skipped because `DATABASE_URL` is unset).
- Planning suites (assessment, audit-crosswalk, audit-reference-lock, evidence-paths, coordination): 34 tests, 34 pass.
- `node scripts/proof-expiry.mjs`: 15 verified rows, 15 current, 0 expired, 0 unpinned. Partial rows made stale by this branch: B-03, B-08, B-14, Z-10 (their own code moved) and Q-12 (`projectRegistry.ts` changed); they still say partial. Python engine suite: not run (nothing under `engine/python` changed).
- The code each evidence run used: B-03 green and red and B-08 green at `2c44207a`; B-14 and Z-10 green and red, and B-08 red, at `8358ab77`. `2c44207a` changes only the wording of the Duplicate note (`projectDuplicateModules.ts`) and its test, which the B-08, B-14 and Z-10 journeys do not show. Each JSON's `source.commit` names its commit.
- Commits, by row. First round: Z-10 `0d776a38`, `33602a3d`; B-14 `b820e8d6`; B-03 `c5cbf789`, `3eefb4e2`, `aed4459a`; B-08 `a0138a23`, `ce8fe69e`; shared library and page host `883352f5` (B-03 and B-08), `a409eccd` (B-03 note, Z-10 stack), `ba0f8d65` (B-03 and B-08 wording); first evidence `9be8e89e`. After the 2026-10-28 review: `8358ab77` (B-08: the context log, the kept original in the legacy slot, materials recovery rows, one place per key shape, review counts tied to their project and photos counted without reading their bytes; B-14: an archive per entry; B-03: the full not-carried list), `2c44207a` (B-03: the note says "Not carried over"; this commit also took the first-round evidence files out of the index, and the evidence commit that follows adds the new runs back). Merges `e33f91c5` (integration `e6fe47a5`) and `071764a5` (integration `3fc9d691`).

## How the red runs were made

Each break was applied to the working tree, that row's two red runs (desktop and tablet) were made against it, and the break was then restored with `git checkout --`. The `source.changes` field of each red JSON names exactly the files that were broken while it ran.

- Z-10, at `8358ab77`: the startup journal playback switched off in `WorkspaceStartup.tsx`. Fails at the first check after the relaunch (the unconfirmed name is still shown).
- B-14, at `8358ab77`: the audit in `persistTakeoff` switched off in `altitudeTakeoff.ts`. Fails at the first check that the takeoff entry is listed (`0 !== 1`).
- B-08, at `8358ab77`: the context log's remove stubbed to remove nothing in `projectDataBrowser.ts` (the B-03 break in `ProjectLibrary.tsx` was in the same tree; the B-08 journey does not use Duplicate). Fails at `no IndexedDB row of the deleted project remains` with `context-log: 2`.
- B-03, at `2c44207a`, alone: the module copy stubbed in `ProjectLibrary.tsx`. Fails at the note check (the note no longer lists the design and other workspaces).

The unit tests added after the review (the context log in the browser store list, the new key shapes, ids equal to key tokens owning nothing, this project's original in the legacy slot, the review's photo count, separate archives for two upgrades) were each red against the code before `8358ab77`. The green runs were made on clean committed trees.
