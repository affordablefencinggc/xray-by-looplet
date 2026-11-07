# B-08 Recycle bin: analysis, the unchanged harness re-run on the wave tip, and a typed-content journey (wk-b12, 2026-11-07)

Worker `wk-b12`, own clone `C:\repos\xray-engine-w-reprove`, branch `feature/proof-b14-b08-1107` cut from the integration wave tip `b281600165736e2e8656dc4bad900f0afbc1391e` (`merge/wave-1107c`, wave 97). Own `vite dev` on 127.0.0.1:8128 and headless Chromium only (a fresh profile per size, desktop 1280x800 and tablet 834x1112, real pointer events, real typing and the real file chooser). Synthetic content only. No production, native or hardware claim. Jev review is pending; nothing here is an approval. Nothing was installed. No application source, register row, manifest or `package.json` was edited: `git diff b28160016 HEAD --stat -- src scripts package.json` prints nothing (the expected-red breaks are temporary and restored byte for byte, hashes in each red JSON). This package and `proof/growth/2026-11-07-b14-migration-retention/` share one branch.

Row: **B-08 Recycle bin** - "Accidental removal is recoverable with links and history intact." (`PROFESSIONAL-A-Z-CHECKLIST.md:114`). State today: partial, not ticked.

## In one paragraph: which words are demonstrated, which are not, why, and the decision

"Accidental removal is recoverable" is DEMONSTRATED for whole projects: Move to bin changes only the registry (and the assistant's project-tab list); every stored record of two projects (design, design history, backups, IndexedDB drawing rows) is byte for byte unchanged while the project is binned; Restore returns the registry to its exact bytes and every project record identical; a permanent delete needs the project to be in the bin and its exact name typed (unchanged 2026-10-27 harness, passes at the tip: 17 saved records, a real drawing and photo and the other IndexedDB families removed, other projects untouched, a 30 day period shown, an expired project deleted only on a typed phrase). It is also DEMONSTRATED, with typed content, below the project for ONE kind of object: a wall removed by accident comes back with Undo with its typed 4200 mm length. "With links and history intact" is DEMONSTRATED for history and for the project's own links: after Move to bin, Restore and reopening, the design's undo history works (three Undo steps give the values computed from what was typed, three Redo steps give them back), the saved backup K1 is listed throughout, and the opened project carries the typed design and the drawing with the same SHA-256. NOT demonstrated, and why: (1) the LINK to the assistant: the assistant's project-tab list does NOT come back after Restore (recorded as gap g1 at both sizes) although the bin screen says the project is "hidden from the assistant" and "Restore brings it back exactly as it was"; (2) "accidental removal" below the project: there is no bin for priced lines (`removePricedLine` removes at once; the 2026-10-27 package's limits say so and I did not re-run it), sheets and drawings have archive and recover (D-04, D-05) which is not a bin, a backup can only be archived; a grep census finds 32 source files that render a Remove or Delete button and I walked one (the wall); (3) the changed failure wording of bin and delete refusals (`dc9b014c4`, `projectFailureText.ts`) was not exercised: it needs a stored record that fails its checks. DECISION: proof only for the project-level parts (done, with the unchanged harness and the journey); BUILD for per-item bins, which belongs to files that twelve and more ticked rows depend on (below), so it is an owner decision, not a small fix. No ticked row expires from anything I did; the rows each candidate change would expire are listed near the end, and `node scripts/proof-expiry.mjs --register` on my committed tip says 0 expired (output pasted below).

## Why this row was stale

The row's pin (`49170190`, with later updates up to `8358ab77`/`2c44207a` in the 2026-10-27 package) sits before `dc9b014c4` (ProjectLibrary.tsx: the bin, delete and open refusals now go through `projectFailureText`) and `256dcb98c` (projectRegistry.ts: Duplicate restarts every kept workspace's history). `proof-expiry` names those two commits for B-08 (and `ba0f8d654`, `a409eccdb`, `ce8fe69ee` from the first round).

## Step 1: the unchanged harness, re-run on the wave tip (b28160016)

| Harness (copied from) | SHA-256 | Result | Compared with the last recorded run | Captures |
|---|---|---|---|---|
| `browser/b08-bin-retention.mjs` (`2026-10-27-b08-bin-retention`), `cmp` identical | `343f4684...df82a` | PASS at both sizes, 0 browser errors, `source.changes` empty | 0 differences after normalising ids, times, host, port, paths, commits and capture hashes (82 fields) | 10 |

It reads its synthetic PDF in place from `proof/growth/2026-10-25-plan-trace-always-ask/fixture/`. Captures opened: `runs/desktop-1280x800/02-delete-review-counts.png` (the delete review: "This will remove 17 saved records, 1 source drawing, 1 evidence photo, and held elsewhere: project materials (2), assistant conversations (1), assistant context notes (2), assistant files (1), assistant task records (1), saved site models (1).", Project ID, the typed name "New project", Young and Aged and New project in the bin each "Kept until 7 Dec 2026: 30 days left.") and `03-deleted-records-gone.png` ("New project was deleted permanently: 17 saved records, 1 source drawing and 1 evidence photo removed ... Saved backups of the project were kept."). The other eight captures were not opened; their checks read page text and the stored rows, which the JSON records.

## Step 2: the typed-content journey (what the older packages did not measure)

`browser/b08-typed-bin.mjs`, green `browser/b08-typed-bin.json` (PASS, 2 sizes, 22 checks, 10 captures, 0 browser errors). Storage is measured with the Z-09 / I-13 technique (`browser/storage-lib.mjs`, a verbatim copy of `proof/growth/2026-11-06-i13-i14/browser/lib.mjs`, `cmp` identical): SHA-256 of every IndexedDB record and every localStorage record, before and after; navigation memory the app writes when a person changes tab is excluded. Typed: project 1 "Kept project" holds a synthetic SVG drawing opened through the file chooser, a wall drawn with the pointer, and a design typed in this order: wall length 4200 mm, design name "Plan K", address "7 Sample Lane", revision "C"; a saved backup "K1". Project 2 "Other project" is created beside it with its own typed design; the person then switches to project 1 and back (so project 1 is one of the assistant's project tabs).

| Check | What it establishes (both sizes) |
|---|---|
| typedProject | project 1 holds what was typed (two wall end points 4200 mm apart), the drawing is in the project with its SHA-256 equal to the SHA-256 of the file chosen |
| backupSaved | the backup K1 is in the backup library with the project's name |
| binnedGoneFromActive | after Move to bin the project is not listed under Active or Archived and is in the Recycle bin with "Kept until ...: 30 days left." |
| binLeavesEveryRecord | binning changes only `xray:projects:v1` (the registry) and the assistant's tab list: every record of project 1 and of project 2, IndexedDB included, is unchanged |
| backupsKeptWhileBinned | K1 is still in the backup library while the project is in the bin |
| restoredToActive | Restore puts the project back under Active (and not under Archived) |
| registryBytesBack | the registry is back to its exact bytes from before the bin |
| everyRecordBack | after the restore every stored record equals what it was before the bin, apart from the assistant's tab list |
| openedAfterRestore | opened from the library: name, typed design, typed wall length, the drawing's SHA-256, and the design record byte for byte equal to what was typed |
| undoHistoryIntact | three Undo steps give revision A, then no address, then the default design name (computed from the typed order); three Redo steps give back C, 7 Sample Lane, Plan K |
| wallRemovalUndoable | a wall removed with the Inspector button comes back with Undo, 4200 mm |

Gap g1 (recorded as a gap, never a pass, both sizes): the assistant's project tabs were [project 2, project 1] before the bin, [project 2] while binned, and still [project 2] after Restore: the restored project is not back among the assistant's tabs (the person opens it from the library to get a tab again), while the screen says "A project in the bin is hidden from Active and Archived and from the assistant ... Restore brings it back exactly as it was." (the tablet capture `02-in-the-recycle-bin.png` shows that text). The registry itself IS back byte for byte (registryBytesBack).

Captures per size (all ten opened and read): `01-project-1-typed.png` (Kept project, Design: Plan K, 1 walls, Inspector Plan K, 7 Sample Lane, revision C), `02-in-the-recycle-bin.png` (the Recycle bin: Kept project, "In bin since 07/11/2026", "Kept until 7 Dec 2026: 30 days left.", Restore and Delete permanently; at tablet width the footer text quoted above), `03-restored-to-active.png` (the notice "Kept project restored to Active projects." with "No archived projects." on the Archived tab; the Active listing itself is read from the page text by restoredToActive), `04-reopened-design.png` (Kept project reopened: Design: Plan K and the Undo button enabled), `05-after-undo-and-redo.png` ("Redid: change design settings", Plan K, 7 Sample Lane, revision C).

@@RED@@

## Source edits and expiry (NOTHING edited)

`node scripts/proof-expiry.mjs --register` on my committed tip (the tip's source equals the wave tip's): @@EXPIRY@@

Rows each candidate change would expire (register method: ticked rows whose last `Code:` list names the file; none of the candidates is edited):

| Candidate change | Files | Ticked rows that would expire | Not ticked (go stale) |
|---|---|---|---|
| Put the project back among the assistant's tabs on Restore | `src/studio/ProjectLibrary.tsx` (the Restore handler) and/or `src/studio/projectRecycleBin.ts` | B-01, B-03, B-04, B-07 for ProjectLibrary.tsx; none for projectRecycleBin.ts (B-08 lists it, not ticked) | B-08, B-14 |
| A bin for priced lines | `src/studio/pricing/priceBooks.ts`, `src/studio/pricing/PriceBookPanel.tsx` | E-01, E-02, E-03, E-04, E-07, E-10, E-11, E-12, E-14, E-15, J-09, P-11 (priceBooks.ts); E-01, E-02, E-03, E-04, E-05, E-07, E-10, E-11, E-12, E-13, E-14, E-15 (PriceBookPanel.tsx) | B-02, E-06, Q-07 |
| A phone layout fix in the Project library (look-only finding below) | `src/studio/projectLibrary.css` | none (no row lists it) | none |
| Anything in `projectFailureText.ts` or `projectData.ts` | those two files | none (no row lists either) | none |

## Look-only phone and small-tablet pass (not evidence)

The multi-view device frame cannot host this app headless (a blank framed page and a bootstrap error; see the Z-01 package), so these are plain headless viewports at 390x844 and 820x1180 (`browser/phone-look.mjs`, `browser/phone-look.json`, 0 browser errors, no horizontal overflow; a second project is created and the first moved to the bin). Opened: `runs-look/phone-390x844/01-library-two-projects.png` and `02-recycle-bin.png`, `runs-look/small-tablet-820x1180/01-library-two-projects.png` and `02-recycle-bin.png`. DEFECT seen at 390 (not fixed, CSS only, no ticked row lists `projectLibrary.css`): in the Active view the open project's row is squeezed beside its four buttons, so its text and id are set one character per line down a tall column; the binned row at 390 and both rows at 820 are fine. Also at 390 the "Find a project" box is cut to "Name or pro".

## What I opened, what I relied on, what I could not verify

- Opened and read: all ten captures of the typed journey (both sizes), two captures of the unchanged re-run (named above), the four look-only captures.
- Relied on without opening: the other captures of the unchanged re-run (their JSON records the checks); the 2026-10-27 package for the priced-line limit (not re-run); `projectRecycleBin.test.ts`.
- Could not verify: the failure wording (`dc9b014c4`) of a refused bin or delete (needs a stored record that fails its checks); a bin for any object other than a project (none exists except the wall's Undo, which is recoverability by undo, not a bin); photo originals in the older pre-project photo database (the 2026-10-27 limit); a permanent delete reading photo bytes; automatic purge (none exists by design); production, native or installed-app behaviour.

## Owner questions (they go to the ROAD file; none is decided here)

1. Does "accidental removal" mean projects only, or every Remove and Delete in the app (priced lines, price books, sheets, drawings, photos, backups; a grep finds 32 source files with such a button)? A bin for priced lines expires twelve or more ticked E-rows.
2. After Restore from the bin, should the project come back among the assistant's project tabs (g1), or is "restored to Active projects" the whole promise? The bin screen currently says "Restore brings it back exactly as it was".
3. Should a binned project be purged automatically after 30 days? (existing question; safe default applied: no)
4. Does a phone layout fix in the Project library matter (390x844 is look-only)?

Pin: Code commit `b281600165736e2e8656dc4bad900f0afbc1391e`. Code: `src/studio/projectRecycleBin.ts`; `src/studio/projectRecycleBin.test.ts`; `src/studio/projectRegistry.ts`; `src/studio/assistant/projectSwitch.ts`; `src/studio/ProjectLibrary.tsx`. Re-proof: proof/growth/2026-11-07-b08-recycle-bin/README.md.
