# Chrome browser checklist for everything marked verified or partial

Generated from `PROFESSIONAL-A-Z-CHECKLIST.md` on 2026-10-24: **161 rows** (55 verified, 106 partial) in 20 categories. Each row is a short test for a person or a chat to walk in a real browser.

## How to run this (read first)

You are checking what is already built. You are not building, fixing or ticking anything.

1. Start the app: `npm run dev` serves it at http://127.0.0.1:8080/ (check first: it may already be running). Use installed Chrome.
2. Test at two sizes only: **desktop 1280x800** and **tablet 834x1112**. Use real mouse clicks and keyboard, not scripted shortcuts.
3. Use synthetic data only (a made-up project and fake files). No customer plans, addresses or images.
4. For every row, do the steps, then look at the screen and decide: **PASS**, **FAIL** or **BLOCKED**. A row that cannot be reached is BLOCKED with the reason; do not guess.
5. Take a screenshot at each size for every row and save it as `proof/growth/2026-10-24-chrome-checklist/screens/<row-id>-desktop.png` and `<row-id>-tablet.png`. Look at each screenshot before you mark the row.
6. Record the result in `proof/growth/2026-10-24-chrome-checklist/RESULTS.md` using the table at the bottom of this file: row id, desktop result, tablet result, one line of what you saw, and the two screenshot paths. A FAIL needs one sentence saying what was wrong and what you expected.
7. Do not edit the register, do not edit code, do not commit anything except your own results folder, and never use `git add -A`. Never write that something is approved: a qualified review and Jev's review are still pending on all of this.
8. If the app is slow or a screen is blank, wait and retry once, then mark it BLOCKED with the note.

"Known limits" under each row is what is deliberately NOT done yet. Do not mark a row FAIL for a limit that is listed there; do mark it FAIL if the thing it says it does is not there.

Where a click path is not given, open the row's proof file (listed as Proof) and use the steps and captures in it to find the screen. The shared guide with click paths is `planning/WHERE-TO-SEE-IT.md`.

## Common first steps

- The first screen is the Drawings tab, Sheets and files. The main tabs are Drawings, Takeoff, Design, Visualise and Estimate, plus Checks at the right.
- Industry worksheets (electrical, structural, construction, fire, plumbing and more): Estimate > Costs and pricing > "Industry worksheets" (collapsed near the top) > the Worksheet list.
- Commands: Ctrl+K opens a command list that reaches most screens.


## Category A: Administration, accounts and access (2 rows)

### A-10 Audit trail (partial)
- Requirement: Actor, time, action and affected revision are recorded.
- What it should do: Assistant actions are journalled with work packets and raw task events, and takeoff evidence approval records a named reviewer with a timestamp (`src/studio/assistant/workPacketStore.ts`; SC-12 journey approved evidence for a named person). Remaining: there is no application-wide audit trail of actor, time, action and affected revision, and with no accounts the actor is not an authenticated identity. [section 06]
- Reach it: NO click path and NO proof file are recorded for this older row. Look for the feature by its name (Ctrl+K searches screens and actions, or browse the tab that matches the category). Give it about five minutes; if you cannot find it, mark BLOCKED with "not found by name" and say where you looked.
- Expect to see: the behaviour described under "What it should do".
- Known limits (not a failure): there is no application-wide audit trail of actor, time, action and affected revision, and with no accounts the actor is not an authenticated identity. [section 06]
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/A-10-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/A-10-tablet.png`

### A-12 Regional settings (partial)
- Requirement: Units, currency, date and timezone are explicit per project.
- What it should do: Units are fixed to millimetres by schema and currency is ISO-4217 validated per price book with an effective date and tax basis (`src/studio/architect/model.ts`, `priceBooks.ts`). Remaining: regional settings are not explicit or editable per project, and date and timezone handling is not declared. [section 06]
- Reach it: NO click path and NO proof file are recorded for this older row. Look for the feature by its name (Ctrl+K searches screens and actions, or browse the tab that matches the category). Give it about five minutes; if you cannot find it, mark BLOCKED with "not found by name" and say where you looked.
- Expect to see: the behaviour described under "What it should do".
- Known limits (not a failure): regional settings are not explicit or editable per project, and date and timezone handling is not declared. [section 06]
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/A-12-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/A-12-tablet.png`

## Category B: Backups, saving and project lifecycle (13 rows)

### B-01 Create and name projects (verified)
- Requirement: Unique IDs survive duplicate display names.
- What it should do: The Project library creates and reopens two identically named projects with distinct IDs. Code: src/studio/ProjectLibrary.tsx, src/studio/projectRegistry.ts.
- Reach it: NO click path and NO proof file are recorded for this older row. Look for the feature by its name (Ctrl+K searches screens and actions, or browse the tab that matches the category). Give it about five minutes; if you cannot find it, mark BLOCKED with "not found by name" and say where you looked.
- Expect to see: the behaviour described under "What it should do".
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/B-01-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/B-01-tablet.png`

### B-02 Automatic save feedback (partial)
- Requirement: Saved appears only after durable storage succeeds.
- What it should do: The register's remaining boundary was per-module records. The price-book library now reads its write back and restores the previous copy if the stored bytes differ, and the panel shows one visible state: Saving, 'Saved to this device | library revision N | time UTC' only after a confirmed write, or 'Not confirmed saved ... your previous saved copy is unchanged' with a Retry save that re-attempts the same change.
- Reach it: Same import, then Save reviewed price book
- Expect to see: Under the Price books heading: "Saved to this device, library revision N, time". If the browser refuses the write it says "Not confirmed saved" with a Retry button
- Known limits (not a failure): Partial: only the price-book library has this status. Other module records (BOM, recipes, industry drafts, architect) keep their existing feedback; no production or native build was exercised. The saved time is UTC from the page clock. Earlier assessment (partial, 2026-09-10): The register's remaining boundary was per-module records. The price-book library now reads its write b
- Proof file: `proof/growth/2026-10-22-b02-price-book-save-feedback/steps/B-02.md`
- What the finished screen looks like (existing captures to compare with): `proof/growth/2026-10-22-b02-price-book-save-feedback/runs/desktop-1280x800/01-not-confirmed-quota.png`, `proof/growth/2026-10-22-b02-price-book-save-feedback/runs/desktop-1280x800/02-saved-after-retry.png`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/B-02-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/B-02-tablet.png`

### B-03 Save As and duplicate (partial)
- Requirement: Copy gets new identity without sharing mutable records.
- What it should do: Duplicate project already created a new project identity with independent copies of the saved record, exact source drawings and evidence photos (checkpoint project-duplicate-isolation, 541e0ef4). It now also copies the project's price library (books, revisions, priced lines, material mappings, stock rules and reviewed conversions, adjustments, escalations and comparisons) under the new project identity; issued quotes
- Reach it: Project > Project library > Duplicate (3 clicks)
- Expect to see: A second project "New project copy" with the same price books, and the original unchanged
- Known limits (not a failure): Partial: other module workspaces (BOM state, recipes, project materials, industry drafts, architect) and assistant conversations are still not copied, as the project library states. Issued quotes and the undo record are deliberately not copied. Earlier assessment (partial, 2026-09-10): Duplicate project already created a new project identity with independent copies of the saved
- Proof file: `proof/growth/2026-10-22-b03-duplicate-price-books/steps/B-03.md`
- What the finished screen looks like (existing captures to compare with): `proof/growth/2026-10-22-b03-duplicate-price-books/runs/desktop-1280x800/01-duplicate-created.png`, `proof/growth/2026-10-22-b03-duplicate-price-books/runs/desktop-1280x800/02-copy-edited-independently.png`, `proof/growth/2026-10-22-b03-duplicate-price-books/runs/desktop-1280x800/03-source-still-one-line.png`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/B-03-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/B-03-tablet.png`

### B-04 Reopen recent projects (verified)
- Requirement: Latest saved revision and source sheets return after restart.
- What it should do: Project library lists saved projects and reopens the exact project ID, revision 2 and original drawing after page reload, archive and restore (2026-09-11 project-library proof); SC-03b additionally proves project switching and reload restore the correct source when two projects deliberately reuse one document ID. New: a full browser-process restart with a persistent Chrome profile and the same synthetic source fixtur
- Reach it: NO click path and NO proof file are recorded for this older row. Look for the feature by its name (Ctrl+K searches screens and actions, or browse the tab that matches the category). Give it about five minutes; if you cannot find it, mark BLOCKED with "not found by name" and say where you looked.
- Expect to see: the behaviour described under "What it should do".
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/B-04-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/B-04-tablet.png`

### B-05 Offline local storage (partial)
- Requirement: Airplane-mode restart restores drawings and attached originals.
- What it should do: Storage is local first: drawings, price books and attached originals persist in browser storage and IndexedDB with no network dependency, and a 9.3 MB backup was captured and read back in a live journey (SC-10). Remaining: an airplane-mode restart has not been executed as a declared scenario. [section 04]
- Reach it: NO click path and NO proof file are recorded for this older row. Look for the feature by its name (Ctrl+K searches screens and actions, or browse the tab that matches the category). Give it about five minutes; if you cannot find it, mark BLOCKED with "not found by name" and say where you looked.
- Expect to see: the behaviour described under "What it should do".
- Known limits (not a failure): an airplane-mode restart has not been executed as a declared scenario. [section 04]
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/B-05-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/B-05-tablet.png`

### B-07 Archive and restore projects (verified)
- Requirement: Archived jobs leave the active list and restore intact.
- What it should do: Archive hides inactive projects and assistant tabs; restore retains the original project ID, revision, source records and SHA-256-verified drawing bytes. Only the registry marker changes; stored project data is preserved.
- Reach it: NO click path and NO proof file are recorded for this older row. Look for the feature by its name (Ctrl+K searches screens and actions, or browse the tab that matches the category). Give it about five minutes; if you cannot find it, mark BLOCKED with "not found by name" and say where you looked.
- Expect to see: the behaviour described under "What it should do".
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/B-07-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/B-07-tablet.png`

### B-08 Recycle bin (partial)
- Requirement: Accidental removal is recoverable with links and history intact.
- What it should do: Whole projects can be moved to a recycle bin from the project library. Binning only flags the registry entry: the saved record, price books, other module records and source files are untouched, and the project disappears from Active, Archived and the assistant's project list.
- Reach it: Project > Project library, create or open a second project (the open project cannot be binned), then "Move to bin" on the other one, then the "Recycle bin" tab (about 5 clicks)
- Expect to see: The project in the bin with Restore, and permanent delete only after you type its name
- Known limits (not a failure): Partial: projects only. There is no bin for individual priced lines, sheets or drawings. No automatic retention period or purge. Earlier assessment (gap, 2026-09-10): There is no recycle bin. Source-page archive and recover is the nearest behaviour and is assessed under D-04 and D-05. No production, native or customer-data claim. [section 03]
- Proof file: `proof/growth/2026-10-22-b08-recycle-bin/steps/B-08.md`
- What the finished screen looks like (existing captures to compare with): `proof/growth/2026-10-22-b08-recycle-bin/runs/desktop-1280x800/01-in-recycle-bin.png`, `proof/growth/2026-10-22-b08-recycle-bin/runs/desktop-1280x800/02-restored-work-intact.png`, `proof/growth/2026-10-22-b08-recycle-bin/runs/desktop-1280x800/03-delete-needs-typed-name.png`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/B-08-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/B-08-tablet.png`

### B-09 Portable complete backup (partial)
- Requirement: Restore on a clean profile includes sources, models, rates and evidence.
- What it should do: V2 restoration now runs before editor hydration under an exclusive workspace lease, with an immutable incoming package, recovery copy, validated before/after journal, non-overwriting originals and active job switched last. A transferred package restores an exact project revision and original SVG SHA-256 in a fresh browser context.
- Reach it: NO click path and NO proof file are recorded for this older row. Look for the feature by its name (Ctrl+K searches screens and actions, or browse the tab that matches the category). Give it about five minutes; if you cannot find it, mark BLOCKED with "not found by name" and say where you looked.
- Expect to see: the behaviour described under "What it should do".
- Known limits (not a failure): complete sources/models/rates/evidence fixture coverage, excluded assistant/runtime/model-preference context, installed/native and clean-machine acceptance. [section 04]
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/B-09-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/B-09-tablet.png`

### B-10 Backup integrity preview (verified)
- Requirement: Corrupt or missing assets block replacement before any write.
- What it should do: Packages, original identities and destination fingerprints are revalidated before staging and again before protected application. Corrupt originals introduced after review refuse the real restore action, preserve the active record and retain conflicting source bytes.
- Reach it: NO click path and NO proof file are recorded for this older row. Look for the feature by its name (Ctrl+K searches screens and actions, or browse the tab that matches the category). Give it about five minutes; if you cannot find it, mark BLOCKED with "not found by name" and say where you looked.
- Expect to see: the behaviour described under "What it should do".
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/B-10-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/B-10-tablet.png`

### B-11 Crash and interrupted-write recovery (partial)
- Requirement: Last confirmed snapshot survives forced termination.
- What it should do: Backup restore now journals before-images and recovers prepared/writing phases before editor hydration; ambiguous save acknowledgements stop writes and replay the durable phase on reload. Injected module failures and simulated persisted interruption pass, including browser rollback and damaged-journal refusal.
- Reach it: NO click path and NO proof file are recorded for this older row. Look for the feature by its name (Ctrl+K searches screens and actions, or browse the tab that matches the category). Give it about five minutes; if you cannot find it, mark BLOCKED with "not found by name" and say where you looked.
- Expect to see: the behaviour described under "What it should do".
- Known limits (not a failure): actual forced process termination mid-write, mixed-version windows and native recovery drills are not proved. [section 04]
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/B-11-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/B-11-tablet.png`

### B-12 Concurrent edit protection (partial)
- Requirement: Stale writer cannot silently overwrite a newer revision.
- What it should do: This is a proof-only row: no application code changed. In one browser profile with two windows (they share storage) at both viewports, with real clicks, I found two layers and tested both.
- Reach it: use the proof file's steps (no short click path is recorded).
- Expect to see: the behaviour described above.
- Known limits (not a failure): Partial: the per-module records (price books, design, inventory, BOM state and the rest) were not each exercised with two windows in the browser; they are protected by the same lease and, at unit level, by their own compare-and-write checks (Q-12), not by a per-module two-window journey. The old window has no editing controls after a takeover, so its attempted edit was made by 
- Proof file: `proof/growth/2026-10-22-b12-concurrent-edit-protection/steps/B-12.md`
- What the finished screen looks like (existing captures to compare with): `proof/growth/2026-10-22-b12-concurrent-edit-protection/runs/desktop-1280x800/01-second-window-read-only.png`, `proof/growth/2026-10-22-b12-concurrent-edit-protection/runs/desktop-1280x800/02-first-window-now-read-only.png`, `proof/growth/2026-10-22-b12-concurrent-edit-protection/runs/desktop-1280x800/03-newer-revision-refused.png`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/B-12-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/B-12-tablet.png`

### B-13 Storage failure recovery (partial)
- Requirement: Full disk/quota error preserves previous data and supports retry.
- What it should do: I tried it on two more places than the register had, at both viewports with real clicks, with the browser's storage filled to its quota. A: a reviewed price book (a per-module record) is saved.
- Reach it: use the proof file's steps (no short click path is recorded).
- Expect to see: the behaviour described above.
- Known limits (not a failure): Partial: IndexedDB (the plan originals and attachments) was not filled, so a full IndexedDB store is untested; storage was exhausted by filling localStorage only. A real full disk, an OS-level write failure and the native build were not tested. Two places were exercised in the browser here (price books and the main project record) plus the architectural design in Z-09; the othe
- Proof file: `proof/growth/2026-10-22-b13-storage-failure-recovery/steps/B-13.md`
- What the finished screen looks like (existing captures to compare with): `proof/growth/2026-10-22-b13-storage-failure-recovery/runs/desktop-1280x800/01-price-book-save-refused.png`, `proof/growth/2026-10-22-b13-storage-failure-recovery/runs/desktop-1280x800/02-project-save-refused.png`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/B-13-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/B-13-tablet.png`

### B-14 Migration and retention (partial)
- Requirement: Older supported backups upgrade with a reversible audit record.
- What it should do: The register's remaining boundary was that migration is not reversible and produces no audit record. When a project loaded from the legacy (schema 1) record is first saved as the current record, an audit entry is written BEFORE the write (and the save is refused if it cannot be stored): kind, schema 1 to 2, time, the original key, the original bytes' SHA-256 and size, and the result's SHA-256 and revision, marked app
- Reach it: Project > Project library, under the archive box
- Expect to see: "Project record upgrades: none yet. If an older project record is upgraded it is listed here, with a way to reverse it."
- Known limits (not a failure): Partial: the acceptance speaks of backups. Only the main project record's schema 1 to 2 upgrade is audited; backup-archive restore and per-module records are not. Reversal applies to the open project's main record; there is no retention period for the kept original (it is discarded only on explicit confirmation). Earlier assessment (partial, 2026-09-10): A supported legacy sche
- Proof file: `proof/growth/2026-10-22-b14-migration-audit/steps/B-14.md`
- What the finished screen looks like (existing captures to compare with): `proof/growth/2026-10-22-b14-migration-audit/runs/desktop-1280x800/01-upgrade-recorded.png`, `proof/growth/2026-10-22-b14-migration-audit/runs/desktop-1280x800/02-after-reversal.png`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/B-14-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/B-14-tablet.png`

## Category C: CAD precision and drawing tools (7 rows)

### C-01 Lines, polylines, arcs and circles (partial)
- Requirement: Exact coordinates survive save and CAD exchange.
- What it should do: Lines, arcs and circles are authored entities and survive a hash-bound DXF round trip that restores stable IDs exactly (`src/studio/architect/model.ts`, `exchange.ts`; `architect.test.ts` "DXF parametric round trip preserves stable IDs"). A general open polyline entity does not exist: an imported LWPOLYLINE is exploded into separate lines.
- Reach it: NO click path and NO proof file are recorded for this older row. Look for the feature by its name (Ctrl+K searches screens and actions, or browse the tab that matches the category). Give it about five minutes; if you cannot find it, mark BLOCKED with "not found by name" and say where you looked.
- Expect to see: the behaviour described under "What it should do".
- Known limits (not a failure): a polyline entity, and coordinate survival through DWG and IFC rather than DXF alone. [section 02]
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/C-01-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/C-01-tablet.png`

### C-03 Object snaps and tracking (verified)
- Requirement: Endpoint, midpoint, perpendicular and intersection picks are correct.
- What it should do: Seven snap kinds are computed geometrically and each is asserted independently, including line-circle and circle-circle intersections and a tangent at an irrational point (`src/studio/architect/precision.ts` snapPoint; `architect.test.ts` "snap candidates resolve endpoint, midpoint, intersection, perpendicular, extension, centre and tangent"; 72 tests logged 2026-09-10). Live proof: a synthetic `xray.architect/v1` fi
- Reach it: NO click path and NO proof file are recorded for this older row. Look for the feature by its name (Ctrl+K searches screens and actions, or browse the tab that matches the category). Give it about five minutes; if you cannot find it, mark BLOCKED with "not found by name" and say where you looked.
- Expect to see: the behaviour described under "What it should do".
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/C-03-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/C-03-tablet.png`

### C-04 Numeric and relative entry (verified)
- Requirement: Typed distance/angle yields the expected measured geometry.
- What it should do: The earlier remaining boundary (typed angle and absolute or relative coordinate entry not implemented, no visual proof) is closed: the exact-entry field now accepts `4500` (length along the aim), `4500<30` (length and angle from the last point, degrees from the X axis toward +Y), `1200,3400` (absolute point) and `@4000,0` (offset from the last point), keeps negative signs, places a typed point exactly with no snap, a
- Reach it: Design > Architectural workspace, Wall tool, then the "Exact entry mm / °" field above the plan: type 0,0 Enter, then 4500<30 Enter
- Expect to see: A wall exactly 4500 mm long at 30 degrees; @-800,600 draws a relative offset; a bad entry says what to type and draws nothing
- Proof file: `proof/growth/2026-10-22-c04-typed-entry/steps/C-04.md`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/C-04-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/C-04-tablet.png`

### C-09 Offset, trim, extend and fillet (verified)
- Requirement: Edge cases retain valid connected geometry.
- What it should do: Offset, mirror, trim, extend and a tangential fillet are real solvers with asserted results and explicit edge-case refusals: a radius too large for its segments, parallel segments that cannot meet, and an intersection already inside the segment are each rejected with a stated reason (`src/studio/architect/precision.ts`; `architect.test.ts`). A synthetic connected-reference fixture applies offset, extend, trim, mirror
- Reach it: use the proof file's steps (no short click path is recorded).
- Expect to see: the behaviour described above.
- Proof file: `proof/growth/2026-10-21-c09-connected-geometry/steps/C-09.md`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/C-09-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/C-09-tablet.png`

### C-12 Dimensions, leaders and text (partial)
- Requirement: Annotation values update and plot legibly at scale.
- What it should do: The architectural workspace has a new Free dimension tool next to Dimension. Two clicks on the plan place a dimension between any two picked points, not tied to a wall: extension lines, a dimension line, ticks and the measured length written along the line.
- Reach it: Design > Architectural workspace > Free dimension tool, then two clicks on the plan (set Tracking to Free angle for a diagonal; about 4 clicks)
- Expect to see: A dimension between your two points with its measured length; its offset is editable in the inspector
- Known limits (not a failure): Partial: only the free linear dimension is added. Aligned-to-wall variants, angular and radial dimensions, leaders and user-placed text still do not exist, so most of the register's list remains open. The two points are fixed numbers, not attached to walls or corners: if a wall is moved afterwards the dimension stays where it was picked, so 'annotation values update' holds for 
- Proof file: `proof/growth/2026-10-22-c12-free-dimensions/steps/C-12.md`
- What the finished screen looks like (existing captures to compare with): `proof/growth/2026-10-22-c12-free-dimensions/runs/desktop-1280x800/01-free-dimension-drawn.png`, `proof/growth/2026-10-22-c12-free-dimensions/runs/desktop-1280x800/02-after-reload-offset-changed.png`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/C-12-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/C-12-tablet.png`

### C-13 Hatches, lineweights and plot styles (partial)
- Requirement: Plot output matches declared styles.
- What it should do: This is a proof-only row: no application code changed. In the browser at both viewports I loaded the demonstration design and read every line the plan draws on screen with its real computed stroke colour and width (186 lines in 7 distinct width and colour styles, including the 4-unit grey hatch lines and the 5 to 18 unit dark outlines).
- Reach it: Design > Architectural workspace > Load demonstration > Drawing sheets > Export sheet as PDF (4 clicks)
- Expect to see: The PDF draws each line at the weight and colour the screen shows, at the sheet scale
- Known limits (not a failure): Partial: the register's other open item stands. There is still no user control of lineweight, colour or plot style, so 'declared' here means the weights and colours the app itself assigns, not a user's plot-style table. Only straight lines were compared. Wall and slab outlines are filled paths drawn with a transform in the PDF, and circles, arcs and text were not compared; thei
- Proof file: `proof/growth/2026-10-22-c13-screen-pdf-style-parity/steps/C-13.md`
- What the finished screen looks like (existing captures to compare with): `proof/growth/2026-10-22-c13-screen-pdf-style-parity/runs/desktop-1280x800/01-plan-on-screen.png`, `proof/growth/2026-10-22-c13-screen-pdf-style-parity/runs/desktop-1280x800/02-drawing-sheets-after-export.png`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/C-13-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/C-13-tablet.png`

### C-14 Undo, redo and transaction history (verified)
- Requirement: One user operation undoes atomically without losing active context.
- What it should do: Undo and redo form a two-stack history capped at 60 steps with redo invalidated on a new edit, bound to Ctrl+Z and Ctrl+Y, and one architect operation is one transaction (`src/studio/architect/ArchitectWorkspace.tsx`). The assistant undo path is separately proven in the SC-08 journeys.
- Reach it: NO click path and NO proof file are recorded for this older row. Look for the feature by its name (Ctrl+K searches screens and actions, or browse the tab that matches the category). Give it about five minutes; if you cannot find it, mark BLOCKED with "not found by name" and say where you looked.
- Expect to see: the behaviour described under "What it should do".
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/C-14-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/C-14-tablet.png`

## Category D: Documents, sheets and drawing registers (15 rows)

### D-01 Multi-file and multi-page import (verified)
- Requirement: PDFs with different page sizes preserve every original page.
- What it should do: The fresh review found no defect and made no code change. A synthetic four-page PDF (A3 landscape, A4 portrait, A1 landscape and an A4 page stored with a 90 degree rotation) and a two-page second file (A3 landscape, US Letter) were imported through the real file chooser at desktop 1280x800 and tablet 834x1112; every page was checked from the rendered image for its rendered aspect (within 1%), displayed aspect (within
- Reach it: Drawings > Open drawing, choose a multi-page PDF (or several PDFs). Then Takeoff > Measure
- Expect to see: The project sheets list on the left has one entry per page ("01 Sheet 1", "02 Sheet 2" ...), each page keeping its own size and orientation; switch pages with the sheet list or Next Page
- Proof file: `proof/growth/2026-10-22-d01-multipage-import/steps/D-01.md`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/D-01-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/D-01-tablet.png`

### D-02 Sheet names and numbers (verified)
- Requirement: Rename changes labels without breaking evidence references.
- What it should do: . Code: src/studio/SheetManager.tsx, src/studio/sheetLifecycle.ts, src/studio/useSheetLifecycle.ts, src/studio/Studio.tsx, src/studio/sheetLifecycle.test.ts; Proof: proof/growth/2026-10-19-d02-sheet-rename/README.md, proof/growth/2026-10-19-d02-sheet-rename/focused-tests.log, proof/growth/2026-10-19-d02-sheet-rename/browser-results.json, proof/growth/2026-10-19-d02-sheet-rename/03-after-reload.png, proof/growth/2026-
- Reach it: NO click path and NO proof file are recorded for this older row. Look for the feature by its name (Ctrl+K searches screens and actions, or browse the tab that matches the category). Give it about five minutes; if you cannot find it, mark BLOCKED with "not found by name" and say where you looked.
- Expect to see: the behaviour described under "What it should do".
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/D-02-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/D-02-tablet.png`

### D-03 Add and duplicate drawing sheets (verified)
- Requirement: New sheet receives an independent identity and layout.
- What it should do: The fresh review found no defect and made no code change. At desktop 1280x800 and tablet 834x1112 with real clicks and keyboard input, Add drawing sheet turned the implicit legacy sheet into a stored set of two with a new sheet id, number and viewport id; Duplicate sheet produced "Drawing sheet 2 copy" with a new sheet id, a new number, every viewport on a new id and the same geometry; renaming the copy and changing 
- Reach it: Design > Architectural workspace > Load demonstration > Drawing sheets (tab), then Add drawing sheet or Duplicate sheet
- Expect to see: A second sheet appears in "Active drawing sheet" with a new number; name, paper size and scale are editable and survive a reload
- Proof file: `proof/growth/2026-10-22-d03-add-duplicate-sheets/steps/D-03.md`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/D-03-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/D-03-tablet.png`

### D-04 Remove with impact preview (verified)
- Requirement: Review lists dependent takeoffs, links and viewports before removal.
- What it should do: The fresh review found and fixed a defect: import creates a blank calibration record for every page and the archive review counted it, so a page that was never calibrated read "Calibrations retained: 1"; only a locked scale, a candidate or a chosen page rotation now counts (`src/studio/sheetLifecycle.ts`), and the new test fails with 1 for 0 on the pre-fix code. At desktop 1280x800 and tablet 834x1112, with a real mo
- Reach it: Drawings > Sheets & files, with a drawing that has more than one page open: "Manage sheets: rename, archive, recover, group" is already open; click Archive on a sheet
- Expect to see: A preview lists what the sheet holds (measured runs, saved views) before anything happens; Cancel changes nothing, Confirm archive moves it to the Archived list
- Proof file: `proof/growth/2026-10-22-d04-remove-impact-preview/steps/D-04.md`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/D-04-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/D-04-tablet.png`

### D-05 Restore removed sheets (verified)
- Requirement: Restored sheet recovers annotations, scale and original ordering.
- What it should do: The fresh review found no defect and made no code change. At desktop 1280x800 and tablet 834x1112, with a real mouse-made locked scale, measured run, saved view and source annotation on page 1 and the sheets reordered to 1, 3, 2: archiving page 1 and recovering it put it back at the head of the list, not the end, with the calibrations, runs, annotations and saved views byte-identical to before; the recovered page sho
- Reach it: Drawings > Sheets & files > Manage sheets (open by itself for a multi-page drawing) > the Archived (n) tab > Recover
- Expect to see: The sheet returns to Active with its measurements and saved view, in the position it had
- Proof file: `proof/growth/2026-10-22-d05-restore-removed-sheets/steps/D-05.md`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/D-05-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/D-05-tablet.png`

### D-06 Reorder and group sheets (verified)
- Requirement: Discipline groups and order persist after restart and export.
- What it should do: The fresh review found no defect and made no code change. At desktop 1280x800 and tablet 834x1112, three sheets were named and given disciplines Electrical, Architecture and Civil in the Edit sheet form, Group by discipline sorted them alphabetically (pages 2, 3, 1), Move up changed the order to 2, 1, 3, the exported sheet-register JSON matched the screen (order, original pages, names, disciplines, source sha256), an
- Reach it: Drawings > Sheets & files > Manage sheets (open by itself for a multi-page drawing): Edit sheet to rename and set the discipline, the Discipline picker, Group by discipline, Move up and Move down, and the discipline filter
- Expect to see: Sheets grouped under their discipline in your order; the order and groups survive closing and reopening the browser
- Proof file: `proof/growth/2026-10-22-d06-reorder-group-sheets/steps/D-06.md`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/D-06-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/D-06-tablet.png`

### D-07 Title blocks and templates (verified)
- Requirement: Project metadata updates linked fields without clipping.
- What it should do: The fresh review found no defect and made no code change. At desktop 1280x800 and tablet 834x1112, typing a design name, project address and drawing revision with the real keyboard updated the linked title block fields on the authored sheet ("A-101 / REV B / A3"); a 145 character name and 270 character address were shortened with an ellipsis on A3 with the full text kept as a tooltip, ended before the sheet number an
- Reach it: Design > Architectural workspace > Load demonstration > Drawing sheets; change the project name and the Paper size (A3, A1)
- Expect to see: The title block text fits its box at A3 and A1 with a very long project name; Export vector PDF carries the same title block
- Proof file: `proof/growth/2026-10-22-d07-title-blocks/steps/D-07.md`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/D-07-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/D-07-tablet.png`

### D-08 Viewports and per-view scale (verified)
- Requirement: Independent scales measure correctly in exported PDF.
- What it should do: The fresh review found no defect and made no code change. At desktop 1280x800 and tablet 834x1112, three viewports of the 9000 mm by 6000 mm demonstration building were given scales 1:50, 1:100 and 1:200 on an A1 sheet; the exported vector PDF, measured with pdf.js operator lists, drew 3 horizontal lines of exactly 9000/scale paper mm and 2 vertical lines of exactly 6000/scale paper mm inside each viewport frame for 
- Reach it: Drawing sheets > Add viewport (three times), then each viewport's "Viewport scale"
- Expect to see: Each viewport on the paper has its own scale and label; changing one leaves the others alone
- Proof file: `proof/growth/2026-10-22-d08-viewport-scales/steps/D-08.md`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/D-08-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/D-08-tablet.png`

### D-09 Drawing revisions and supersession (verified)
- Requirement: Old revision remains retrievable and visibly superseded.
- What it should do: . Code: src/studio/domain.ts, src/studio/sourceDrawingRegisterModel.ts, src/studio/SourceDrawingRegister.tsx, src/studio/store.ts; Proof: proof/growth/2026-10-18-audit-to-az/evidence-sc-03c/README.md, proof/growth/2026-10-18-audit-to-az/evidence-sc-03c/browser-run-r5/browser-results.json, proof/growth/2026-10-18-audit-to-az/evidence-sc-03c/browser-run-r5/current-revision-p2.png, proof/growth/2026-10-18-audit-to-az/ev
- Reach it: NO click path and NO proof file are recorded for this older row. Look for the feature by its name (Ctrl+K searches screens and actions, or browse the tab that matches the category). Give it about five minutes; if you cannot find it, mark BLOCKED with "not found by name" and say where you looked.
- Expect to see: the behaviour described under "What it should do".
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/D-09-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/D-09-tablet.png`

### D-10 Revision overlay and slip-sheeting (verified)
- Requirement: Added/deleted geometry is inspectable with alignment controls.
- What it should do: The fresh review found and fixed a defect: the overlay's alignment fields dropped a typed "-", so "-800" became +800 and an earlier revision could not be slipped left or down by typing; `RevisionOverlay.tsx` now keeps the draft text, the clamp has a unit test, and the harness failed before the fix and passes after. At desktop 1280x800 and tablet 834x1112, comparing Rev A with Rev B of a synthetic design, the removed 
- Reach it: Drawing sheets > "Compare revisions (Revision Delta)", pick two revisions
- Expect to see: The earlier revision laid over the later one with added, removed and changed elements coloured; "Changed elements only"; Earlier x/y and rotation to align an earlier sheet
- Proof file: `proof/growth/2026-10-22-d10-revision-overlay/steps/D-10.md`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/D-10-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/D-10-tablet.png`

### D-11 OCR and sheet indexing (partial)
- Requirement: Suggested names are reviewable and uncertainty is visible.
- What it should do: The sheet register (Drawings > Sheets & files > Sheet register) has a new 'Suggest names from page text' button. It reads the text layer of every page of the open PDF, in the browser, and for each page offers the largest usable printed text as a suggestion: 'Suggested name from the page text (not confirmed): Synthetic ground floor plan', with Accept, Edit first and Ignore.
- Reach it: Drawings > Sheets & files > Sheet register > Suggest names from page text (open a PDF first; about 3 clicks)
- Expect to see: Each page with printed text shows "Suggested name from the page text (not confirmed)" with Accept, Edit first, Ignore; a page with no text says so; nothing is renamed until you accept
- Known limits (not a failure): Partial: no optical character recognition. A scanned sheet with no text layer gets 'no text found', so the feature helps only PDFs exported from CAD or word processors. The register's mention of OCR is not delivered. The suggestion is the largest printed text on the page, not a parsed title block: it can pick a big note, a company name or a sheet number instead of the title, wh
- Proof file: `proof/growth/2026-10-22-d11-sheet-name-suggestions/steps/D-11.md`
- What the finished screen looks like (existing captures to compare with): `proof/growth/2026-10-22-d11-sheet-name-suggestions/runs/desktop-1280x800/01-generic-names-before.png`, `proof/growth/2026-10-22-d11-sheet-name-suggestions/runs/desktop-1280x800/02-suggestions-shown.png`, `proof/growth/2026-10-22-d11-sheet-name-suggestions/runs/desktop-1280x800/03-names-after-reload.png`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/D-11-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/D-11-tablet.png`

### D-12 Cross-sheet references and hyperlinks (partial)
- Requirement: Detail callout opens the intended sheet revision.
- What it should do: Design > Architectural workspace > Drawing sheets now has a Cross-sheet references section for the active sheet. The person types a label (for example Detail 3), picks the sheet it points to, and picks either the live sheet or one of that sheet's issued revisions (listed as 'Rev A - For Review (superseded)').
- Reach it: Design > Architectural workspace > Drawing sheets > Cross-sheet references: label, Points to, Revision, Add reference, then Open (about 6 clicks)
- Expect to see: The target sheet at the chosen revision, with its superseded banner where it applies; a reference to a superseded revision says "Superseded target: ... superseded by Rev B"
- Known limits (not a failure): Partial: there is no drawn callout symbol on the sheet and no hyperlink inside the exported PDF; the register's 'detail callout' is delivered as a record in the sheet register that the person follows with Open. Someone holding only the printed or PDF sheet cannot follow it. A reference points at a whole sheet, not at a detail or a place on it, and is not created by clicking on 
- Proof file: `proof/growth/2026-10-22-d12-cross-sheet-references/steps/D-12.md`
- What the finished screen looks like (existing captures to compare with): `proof/growth/2026-10-22-d12-cross-sheet-references/runs/desktop-1280x800/01-no-references.png`, `proof/growth/2026-10-22-d12-cross-sheet-references/runs/desktop-1280x800/02-superseded-target-flagged.png`, `proof/growth/2026-10-22-d12-cross-sheet-references/runs/desktop-1280x800/03-opened-superseded-revision.png`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/D-12-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/D-12-tablet.png`

### D-13 Batch printing and issue sets (verified)
- Requirement: Selected sheets export in reviewed order with an issue register.
- What it should do: The fresh review found no defect and made no code change. At desktop 1280x800 and tablet 834x1112, three sheets were reordered to A-101, S-003, S-002; S-002 was ticked before A-101 with S-003 left out and the purpose "For tender" typed; the review listed A-101 then S-002 (managed order, not click order) with the purpose and revisions; an edit after the review made it stale and disabled the export button; the exported
- Reach it: Drawing sheets > "Issue a drawing set (n of m selected)" > choose sheets and the Issue purpose > Review issue
- Expect to see: A review of exactly what will be issued, in the order you set; a changed sheet makes the review stale; the issued set is kept
- Proof file: `proof/growth/2026-10-22-d13-batch-issue-sets/steps/D-13.md`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/D-13-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/D-13-tablet.png`

### D-14 Bookmarks and saved views (verified)
- Requirement: A named saved view restores the correct original page and viewport.
- What it should do: Saved views store original page, zoom, aspect and source-relative centre per source revision (`src/studio/sheetBookmarks.ts`; `src/studio/sheetLifecycle.ts`; `src/studio/SourceSheetBookmarks.tsx`). The fresh review found and fixed a defect: after a discipline edit or grouping on a page holding saved views, the next edit was refused as "changed in another window" because results were serialised in a different key orde
- Reach it: use the proof file's steps (no short click path is recorded).
- Expect to see: the behaviour described above.
- Proof file: `proof/growth/2026-10-21-d14-saved-views/steps/D-14.md`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/D-14-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/D-14-tablet.png`

### D-15 Visual and vector revision delta (verified)
- Requirement: Two issued revisions report added, removed and changed geometry with a quantity variance table.
- What it should do: The fresh review found and fixed a defect: comparing the working design with an issued revision reported unchanged walls, slabs and levels as modified whenever an edit rebuilt an element with a different key order; elements are now compared by canonical JSON (`src/studio/architect/revisionDelta.ts`), and `revisionDeltaIssues.test.ts` fails with 11 false changes on the pre-fix code. The browser harness seeds a synthet
- Reach it: Drawing sheets > Compare revisions, tick "Revision clouds"
- Expect to see: Revision clouds drawn round what changed, on the aligned overlay
- Proof file: `proof/growth/2026-10-22-d15-revision-delta/steps/D-15.md`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/D-15-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/D-15-tablet.png`

## Category E: Estimation, pricing and commercial work (15 rows)

### E-01 Pricing workbook import (verified)
- Requirement: XLSX/CSV sheets preview without executing spreadsheet formulas.
- What it should do: The register's boundary for this row was proof across the real app and the stated limits. In the live development browser at desktop 1280x800 and tablet 834x1112 a generated synthetic workbook is read through the real file chooser: a mapped formula never becomes a rate even with a cached value, an unmapped note formula is counted and never used, the worksheet and heading row are chosen explicitly, the preview shows t
- Reach it: Estimate > Import price sheet > Choose CSV or Excel workbook (3 clicks), pick an .xlsx
- Expect to see: The worksheet picker and the first rows with their row numbers; a formula cell in a rate column is blocked with its cell address; an .xlsm, a legacy .xls or a file over 2 MB is refused with the reason
- Proof file: `proof/growth/2026-10-22-e01-e02-workbook-import/steps/E-01.md`
- What the finished screen looks like (existing captures to compare with): `proof/growth/2026-10-22-e01-e02-workbook-import/runs/desktop-1280x800/01-xlsm-refused.png`, `proof/growth/2026-10-22-e01-e02-workbook-import/runs/desktop-1280x800/02-mapped-formula-blocked.png`, `proof/growth/2026-10-22-e01-e02-workbook-import/runs/desktop-1280x800/03-row-errors-named.png`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/E-01-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/E-01-tablet.png`

### E-02 Column and worksheet mapping (verified)
- Requirement: SKU, description, unit and rate map with row-level errors.
- What it should do: The row's boundary was proof across the real app. In the live development browser at both viewports a workbook is mapped through the real controls: the worksheet and heading row are selected, SKU, description, unit and rate columns are suggested and shown, and each bad row is reported once by its physical line in plain words (Line 3: Supplier unit is required; Line 4 and Line 5: Rate needs a non-negative decimal).
- Reach it: Same as E-01, then choose the worksheet and the header row
- Expect to see: "Match your columns" (SKU, description, unit, rate) and, for bad rows, "Import blocked until these lines are corrected" listing Line 3, Line 4
- Proof file: `proof/growth/2026-10-22-e01-e02-workbook-import/steps/E-02.md`
- What the finished screen looks like (existing captures to compare with): `proof/growth/2026-10-22-e01-e02-workbook-import/runs/desktop-1280x800/01-xlsm-refused.png`, `proof/growth/2026-10-22-e01-e02-workbook-import/runs/desktop-1280x800/02-mapped-formula-blocked.png`, `proof/growth/2026-10-22-e01-e02-workbook-import/runs/desktop-1280x800/03-row-errors-named.png`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/E-02-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/E-02-tablet.png`

### E-03 Named price books and revisions (verified)
- Requirement: Supplier revisions coexist and old estimates remain reproducible.
- What it should do: Price books are append-only and revisioned so supplier revisions coexist and an earlier revision remains readable, with archive supported and a live CSV import creating a named book at library revision 1 (`src/studio/pricing/priceBooks.ts`; SC-12 journey). A synthetic two-revision supplier book is now imported through the real file chooser, one revision-1 rate is applied to a priced worksheet line, the estimate Q-E03
- Reach it: use the proof file's steps (no short click path is recorded).
- Expect to see: the behaviour described above.
- Proof file: `proof/growth/2026-10-21-e03-price-book-revisions/steps/E-03.md`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/E-03-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/E-03-tablet.png`

### E-04 Currency, tax and effective dates (verified)
- Requirement: Mixed currencies never total without a reviewed conversion.
- What it should do: The register's remaining boundary was that no reviewed conversion path existed, so mixed currencies were only separated. A reviewed conversion (from, to, rate, source, effective date, reviewer, decimals) can now be added, listed and removed.
- Reach it: Estimate > Priced worksheet, above the line items
- Expect to see: "Currency conversion appears when your price books use two currencies." Once a second currency is priced the line is replaced by the Currency conversion section
- Proof file: `proof/growth/2026-10-22-e04-reviewed-conversion/steps/E-04.md`
- What the finished screen looks like (existing captures to compare with): `proof/growth/2026-10-22-e04-reviewed-conversion/runs/desktop-1280x800/01-separated-no-conversion.png`, `proof/growth/2026-10-22-e04-reviewed-conversion/runs/desktop-1280x800/02-converted-after-reload.png`, `proof/growth/2026-10-22-e04-reviewed-conversion/runs/desktop-1280x800/03-after-removal.png`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/E-04-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/E-04-tablet.png`

### E-05 Unit and pack normalization (verified)
- Requirement: Each/metre/square-metre/pack conversion shows its dimensional basis.
- What it should do: The conversion engine landed earlier (checkpoint dimensional-pack-normalization, b76b3916) but the row was never proven in the running app. A synthetic material register is committed through the store and mapped to a synthetic supplier book in the real Estimate tab.
- Reach it: Estimate > Priced worksheet, at the top
- Expect to see: "Material register pricing appears when this project has a material register, made from a design in Design > Architectural workspace > Materials & cost (desktop app)."
- Proof file: `proof/growth/2026-10-22-e05-unit-pack-normalization/steps/E-05.md`
- What the finished screen looks like (existing captures to compare with): `proof/growth/2026-10-22-e05-unit-pack-normalization/runs/desktop-1280x800/01-pack-basis-before-save.png`, `proof/growth/2026-10-22-e05-unit-pack-normalization/runs/desktop-1280x800/02-mapping-after-reload.png`, `proof/growth/2026-10-22-e05-unit-pack-normalization/runs/desktop-1280x800/03-priced-line-pack.png`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/E-05-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/E-05-tablet.png`

### E-06 Apply and remove a price book (partial)
- Requirement: Impact preview preserves manual overrides and supports undo.
- What it should do: Moving priced worksheet lines to another revision of the same price book now has an impact preview (per line: will change, already on the revision, kept because the unit, currency, tax basis or stock code does not match, or kept because the estimator chose to keep its rate), an apply that re-pins only the changing lines, and an undo that restores the previous pins exactly. The undo record is saved with the library an
- Reach it: Estimate > Priced worksheet, under the E-04 line
- Expect to see: "Applying a newer revision appears when a price book you have priced from has a newer revision. Import the sheet again and choose "New revision of" that book."
- Known limits (not a failure): Partial: the acceptance text speaks of measured quantities. Lines priced from the material register are skipped by design (change their mapping instead), and there is no path that removes a whole price book from measured quantities. There is no manual-rate concept on a worksheet line; 'manual override' here means a line the estimator chooses to keep at its current rate. Earlier
- Proof file: `proof/growth/2026-10-22-e06-apply-price-book/steps/E-06.md`
- What the finished screen looks like (existing captures to compare with): `proof/growth/2026-10-22-e06-apply-price-book/runs/desktop-1280x800/01-preview.png`, `proof/growth/2026-10-22-e06-apply-price-book/runs/desktop-1280x800/02-applied-undo-available.png`, `proof/growth/2026-10-22-e06-apply-price-book/runs/desktop-1280x800/03-after-undo.png`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/E-06-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/E-06-tablet.png`

### E-07 Supplier quote comparison (verified)
- Requirement: Equal specifications compare landed cost and exclusions.
- What it should do: A comparison holds one specification (description, quantity, unit). Supplier quotes are typed against it with rate, quoted quantity and unit, currency, charges, tax basis, validity, source reference and exclusions that may carry the estimator's own allowance.
- Reach it: Same, then Go to: Supplier comparison
- Expect to see: "Supplier quote comparison": landed cost per supplier, exclusions flagged "NOT like for like", unlike quotes listed as not comparable
- Proof file: `proof/growth/2026-10-22-e07-supplier-comparison/steps/E-07.md`
- What the finished screen looks like (existing captures to compare with): `proof/growth/2026-10-22-e07-supplier-comparison/runs/desktop-1280x800/01-landed-cost-and-exclusions.png`, `proof/growth/2026-10-22-e07-supplier-comparison/runs/desktop-1280x800/02-not-comparable.png`, `proof/growth/2026-10-22-e07-supplier-comparison/runs/desktop-1280x800/03-after-reload-and-removal.png`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/E-07-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/E-07-tablet.png`

### E-08 Material, labour and plant build-ups (partial)
- Requirement: Assembly rate reconciles to separately editable components.
- What it should do: Plant is now a separately pinned component of a contractor rate revision, beside material and labour: an hourly plant supplier rate, plant hours per measured unit and a stated basis. For a 5 m wall with an independently worked build-up the UI shows material 57.75, labour 100.00, plant 125.00, markup 56.55, net 339.30, GST 33.94 and a total of 373.24; the totals reconcile in integer cents (material + labour + plant + 
- Reach it: Estimate > Industry worksheets > Quantity classification, above "Measured cost plan"
- Expect to see: "Cost changes are off until a drawing is open, calibrated and measured: open one in Drawings, set the scale and measure in Takeoff > Measure." (It used to say "Checking source geometry", which sounded like loading.)
- Known limits (not a failure): Partial, as the register already stated: broader assemblies (the acceptance asks for an assembly rate) and production-built or native qualification remain; no tick. The seeded job lives in memory, so the reload check reads the durable draft record rather than re-opening the worksheet. Earlier assessment (partial, 2026-09-10): QS contractor revisions independently pin material a
- Proof file: `proof/growth/2026-10-22-e08-e09-build-up/steps/E-08.md`
- What the finished screen looks like (existing captures to compare with): `proof/growth/2026-10-22-e08-e09-build-up/runs/desktop-1280x800/01-rate-form.png`, `proof/growth/2026-10-22-e08-e09-build-up/runs/desktop-1280x800/02-priced-with-plant.png`, `proof/growth/2026-10-22-e08-e09-build-up/runs/desktop-1280x800/03-recorded-revision.png`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/E-08-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/E-08-tablet.png`

### E-09 Waste, yield and productivity (verified)
- Requirement: Assumptions remain separate from measured net quantities.
- What it should do: The register's remaining boundary was that yield and productivity assumptions did not exist. A rate revision can now carry a yield factor (supplier material units consumed per measured unit, labelled so it cannot be read as coverage) and labour hours per measured unit (the labour rate must then be hourly), both exact decimals beside the existing wastage percentage.
- Reach it: use the proof file's steps (no short click path is recorded).
- Expect to see: the behaviour described above.
- Proof file: `proof/growth/2026-10-22-e08-e09-build-up/steps/E-09.md`
- What the finished screen looks like (existing captures to compare with): `proof/growth/2026-10-22-e08-e09-build-up/runs/desktop-1280x800/01-rate-form.png`, `proof/growth/2026-10-22-e08-e09-build-up/runs/desktop-1280x800/02-priced-with-plant.png`, `proof/growth/2026-10-22-e08-e09-build-up/runs/desktop-1280x800/03-recorded-revision.png`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/E-09-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/E-09-tablet.png`

### E-10 Discount, margin and contingency (verified)
- Requirement: Formula order is explicit and totals independently reconcile.
- What it should do: Discount, contingency and margin are now applied to the priced worksheet in one fixed, shown order per currency and tax group: discount on the subtotal, contingency on the discounted amount, then margin (a markup on cost, as Daniel decided) on the amount after contingency. The estimator types all three percentages; none is defaulted.
- Reach it: Same, then Go to: Discount and margin
- Expect to see: "Discount, contingency and margin": three percentages you type and the working shown line by line
- Proof file: `proof/growth/2026-10-22-e10-adjustments/steps/E-10.md`
- What the finished screen looks like (existing captures to compare with): `proof/growth/2026-10-22-e10-adjustments/runs/desktop-1280x800/01-refused-percentage.png`, `proof/growth/2026-10-22-e10-adjustments/runs/desktop-1280x800/02-adjusted-total.png`, `proof/growth/2026-10-22-e10-adjustments/runs/desktop-1280x800/03-after-reload.png`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/E-10-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/E-10-tablet.png`

### E-11 Tender alternates and scenarios (verified)
- Requirement: Base and options compare without altering the accepted baseline.
- What it should do: A tender option or alternate is a named scenario of extra priced lines and omitted base lines, with a reason and a source. It is never written into the worksheet: it is evaluated in memory through the same composeEstimate (escalation, conversion, discount, contingency, margin, tax once), so its total equals the estimate with those lines really in the worksheet; the unit test with the E-13 example gives 1574.06 for th
- Reach it: Same, then Go to: Scenarios
- Expect to see: "Tender alternates and scenarios": each option or alternate against the base, Accept and Reject buttons, and the accepted total
- Proof file: `proof/growth/2026-10-22-e11-scenarios/steps/E-11.md`
- What the finished screen looks like (existing captures to compare with): `proof/growth/2026-10-22-e11-scenarios/runs/desktop-1280x800/01-scenarios-compared.png`, `proof/growth/2026-10-22-e11-scenarios/runs/desktop-1280x800/02-accepted-and-rejected.png`, `proof/growth/2026-10-22-e11-scenarios/runs/desktop-1280x800/03-after-reload.png`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/E-11-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/E-11-tablet.png`

### E-12 Escalation and exchange rates (verified)
- Requirement: Source and effective date bind each applied factor.
- What it should do: A reviewed escalation factor (name, percentage, all books or one book, rates dated on or before a cut-off, effective date, source, reviewer) raises priced lines in effective-date order, compounding, with each step rounded up to the cent; lines whose supplier rate is dated after the cut-off are skipped with the reason shown, and a factor never lowers a rate. Priced lines and supplier rates are never rewritten.
- Reach it: Same, then Go to: Escalation
- Expect to see: "Escalation": a percentage with its source, effective date and reviewer; the line total rises and the factors compound
- Proof file: `proof/growth/2026-10-22-e12-escalation/steps/E-12.md`
- What the finished screen looks like (existing captures to compare with): `proof/growth/2026-10-22-e12-escalation/runs/desktop-1280x800/01-first-escalation.png`, `proof/growth/2026-10-22-e12-escalation/runs/desktop-1280x800/02-compounded.png`, `proof/growth/2026-10-22-e12-escalation/runs/desktop-1280x800/03-after-removal-and-reload.png`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/E-12-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/E-12-tablet.png`

### E-13 Quote approval and issue (verified)
- Requirement: Issued estimate freezes rates, quantities, exclusions and revision.
- What it should do: Issuing a quote already froze its lines, quantities, rates and supplier book hashes. It now also requires a named approver, an explicit exclusions list and a revision label, composes ONE estimate total in a fixed order (escalation, currency conversion, discount, contingency, margin, then tax once), and seals the approval, exclusions, the composed total and the exact adjustment, escalation and conversion sets under a 
- Reach it: Ten clicks to a priced line, Priced worksheet > Go to: Draft quote > "Prepare a draft quote PDF", fill the quote fields, Review quote for issue, fill Approved by and the exclusions, Mark quote as issued
- Expect to see: "Sealed approval": approver, exclusions, the order the percentages were applied in, a SHA-256 and "Seal verified"
- Proof file: `proof/growth/2026-10-22-e13-sealed-quote/steps/E-13.md`
- What the finished screen looks like (existing captures to compare with): `proof/growth/2026-10-22-e13-sealed-quote/runs/desktop-1280x800/01-approve-and-seal.png`, `proof/growth/2026-10-22-e13-sealed-quote/runs/desktop-1280x800/02-sealed-issued-quote.png`, `proof/growth/2026-10-22-e13-sealed-quote/runs/desktop-1280x800/03-tampered-seal-fails.png`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/E-13-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/E-13-tablet.png`

### E-14 Cost-to-complete and variations (partial)
- Requirement: Approved changes reconcile original budget to current forecast.
- What it should do: Against a sealed issued quote (E-13) whose frozen composed total is the original budget, the estimator can propose a variation (signed amount, reason, source), decide it (approved or rejected, by a named person with a source) and record each cost to date (amount, date, source). Each is an append-only event that cites the quote's content hash; the issued quote is never edited and is byte-identical afterwards.
- Reach it: An issued quote first (E-13), then Priced worksheet > Go to: Variations and cost
- Expect to see: "Variations and cost to complete": propose a variation, Approve or Reject it, record a cost; approved total and cost to complete update
- Known limits (not a failure): Partial: the acceptance speaks of the current forecast. This reconciles the original budget to the approved budget and cost to date (cost to complete = approved total - cost to date); there is no typed forecast of the final cost (cost to date plus an estimate to complete), so no forecast variance is shown. Only a sealed quote can be a baseline; quotes issued before sealing have
- Proof file: `proof/growth/2026-10-22-e14-cost-control/steps/E-14.md`
- What the finished screen looks like (existing captures to compare with): `proof/growth/2026-10-22-e14-cost-control/runs/desktop-1280x800/01-approved-variation-and-cost.png`, `proof/growth/2026-10-22-e14-cost-control/runs/desktop-1280x800/02-after-reload.png`, `proof/growth/2026-10-22-e14-cost-control/runs/desktop-1280x800/03-overrun-flagged.png`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/E-14-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/E-14-tablet.png`

### E-15 Preliminaries and site allowances (partial)
- Requirement: Time-related and site-wide costs are built up separately from measured rates and carry into the estimate without double counting.
- What it should do: The estimator types preliminaries and site allowances (site establishment, scaffolding, craneage, supervision, waste) apart from the measured rates. A fixed item is one amount; a time-related item is a weekly rate times weeks, rounded up to the cent.
- Reach it: Ten clicks to a priced line, then Priced worksheet > Go to: Preliminaries
- Expect to see: "Preliminaries and site allowances": fixed or weekly-rate items you type, each with a source and a "not already in a measured rate" tick
- Known limits (not a failure): Partial: items are typed amounts or a weekly rate times weeks. There is no build-up of a preliminary from measured quantities or as a percentage of measured cost, and E-08 build-ups are not linked. A sealed quote and its PDF show preliminaries as one merged line per currency and tax group, not each item. Earlier assessment (gap, 2026-09-10): Added to the register on 2026-09-11 
- Proof file: `proof/growth/2026-10-22-e15-preliminaries/steps/E-15.md`
- What the finished screen looks like (existing captures to compare with): `proof/growth/2026-10-22-e15-preliminaries/runs/desktop-1280x800/01-preliminaries-added.png`, `proof/growth/2026-10-22-e15-preliminaries/runs/desktop-1280x800/02-double-count-refused.png`, `proof/growth/2026-10-22-e15-preliminaries/runs/desktop-1280x800/03-breakdown-in-estimate.png`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/E-15-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/E-15-tablet.png`

## Category F: Field work, construction and site delivery (12 rows)

### F-01 Offline field packages (partial)
- Requirement: Required drawings and checklists open without connectivity.
- What it should do: The construction worksheet's offline package section compares a typed required list with a typed bundled list and assembly fingerprints by exact id and revision, and reports a missing item, the wrong revision, a file that no longer matches its assembly fingerprint, an item with no assembly fingerprint, an extra item, repeated items and two different assembly fingerprints for one item (a defect found and fixed while w
- Reach it: use the proof file's steps (no short click path is recorded).
- Expect to see: the behaviour described above.
- Known limits (not a failure): Nothing opens a file or works without connectivity: it compares lists and SHA-256 fingerprints the user types, so 'open without connectivity' is not shown. There is no service worker and no real package is built or read. No standard is encoded, no qualified review has been done and Jev review is pending; no production, native or hardware claim.
- Proof file: `proof/growth/2026-10-24-f-rows-construction/steps/F-01.md`
- What the finished screen looks like (existing captures to compare with): `proof/growth/2026-10-24-construction-worksheet/runs/desktop-1280x800/03j-offline-package-result.png`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/F-01-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/F-01-tablet.png`

### F-02 RFIs (partial)
- Requirement: Question links to exact drawing revision and tracks response/closure.
- What it should do: The RFI register section takes the current revision of each drawing and RFIs with status, response and closure. It reports a question on a superseded revision, an unknown drawing, answered or closed dates out of order, and an open RFI past its due date by whole days from the as-of date the user types (the clock is never read).
- Reach it: use the proof file's steps (no short click path is recorded).
- Expect to see: the behaviour described above.
- Known limits (not a failure): Drawings and revisions are typed lists, not the project's real sheets, so the link to the exact drawing revision is by typed text. Nothing sends or receives an RFI. No standard is encoded, no qualified review has been done and Jev review is pending; no production, native or hardware claim.
- Proof file: `proof/growth/2026-10-24-f-rows-construction/steps/F-02.md`
- What the finished screen looks like (existing captures to compare with): `proof/growth/2026-10-24-construction-worksheet/runs/desktop-1280x800/03-result.png`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/F-02-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/F-02-tablet.png`

### F-03 Submittals and shop drawing review (partial)
- Requirement: Review route, due date and resubmission history persist.
- What it should do: The submittal register section takes a review route, due date, submissions with file fingerprints and reviews. Status is read from the latest submission, approval needs each reviewer on the route to have a final outcome (the engine counted approvals instead; a defect found and fixed with a test written first), and an unchanged resubmitted file, an early review, a reviewer off the route, out-of-order reviews and an ov
- Reach it: use the proof file's steps (no short click path is recorded).
- Expect to see: the behaviour described above.
- Known limits (not a failure): The history is typed, not read from real submissions, and no file is opened to check its fingerprint. Persistence is the worksheet's per-project draft save, not a submittal system of record. No standard is encoded, no qualified review has been done and Jev review is pending; no production, native or hardware claim.
- Proof file: `proof/growth/2026-10-24-f-rows-construction/steps/F-03.md`
- What the finished screen looks like (existing captures to compare with): `proof/growth/2026-10-24-construction-worksheet/runs/desktop-1280x800/03b-submittal-result.png`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/F-03-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/F-03-tablet.png`

### F-04 Daily site reports (partial)
- Requirement: Labour, plant, weather and work records retain author and attachments.
- What it should do: The daily site reports section keeps author and role, labour, plant, work records and attachments with author, capture time and SHA-256 fingerprint. Hours are added in exact hundredths (the engine used floating point; fixed with a test written first), weather hours lost reads Unknown unless stated, and a second report for one site and date, an attachment from another day, a repeated attachment and an empty report are
- Reach it: use the proof file's steps (no short click path is recorded).
- Expect to see: the behaviour described above.
- Known limits (not a failure): Attachments are typed entries with fingerprints: no photo or file is stored or opened and no capture context is read from a device. Weather is whatever the author types, never fetched. No standard is encoded, no qualified review has been done and Jev review is pending; no production, native or hardware claim.
- Proof file: `proof/growth/2026-10-24-f-rows-construction/steps/F-04.md`
- What the finished screen looks like (existing captures to compare with): `proof/growth/2026-10-24-construction-worksheet/runs/desktop-1280x800/03l-daily-reports-result.png`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/F-04-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/F-04-tablet.png`

### F-05 Tasks and punch lists (partial)
- Requirement: Assigned location-based defect closes only with recorded evidence.
- What it should do: The punch list section takes tasks with an area, an optional plan point, an assignee, a due date and a status. A task closes only with who closed it, when (with a time zone) and at least one piece of evidence with a fingerprint, and a closed task missing any is refused in a sentence.
- Reach it: use the proof file's steps (no short click path is recorded).
- Expect to see: the behaviour described above.
- Known limits (not a failure): The location is a typed area and an optional plan point in the user's own units, not a point picked on a real sheet, and evidence is a typed fingerprint, not a stored photo. Closure is a recorded claim: nothing checks the evidence shows the defect is fixed. No standard is encoded, no qualified review has been done and Jev review is pending; no production, native or hardware cla
- Proof file: `proof/growth/2026-10-24-f-rows-construction/steps/F-05.md`
- What the finished screen looks like (existing captures to compare with): `proof/growth/2026-10-24-construction-worksheet/runs/desktop-1280x800/03m-punch-list-result.png`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/F-05-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/F-05-tablet.png`

### F-06 Inspection and test plans (partial)
- Requirement: Hold points prevent progression until authorized release.
- What it should do: The inspection test plan section takes the people allowed to release a hold and the steps in order. It reports later work done past an unreleased hold, a release by someone not on the list, a release before completion, and later work before the release, and says work after the first unreleased hold is blocked.
- Reach it: use the proof file's steps (no short click path is recorded).
- Expect to see: the behaviour described above.
- Known limits (not a failure): Release is a recorded claim from typed names: there is no sign-in, so nothing proves who released a hold, and nothing in the app actually stops work. No real inspection is read. No standard is encoded, no qualified review has been done and Jev review is pending; no production, native or hardware claim.
- Proof file: `proof/growth/2026-10-24-f-rows-construction/steps/F-06.md`
- What the finished screen looks like (existing captures to compare with): `proof/growth/2026-10-24-construction-worksheet/runs/desktop-1280x800/03c-inspection-result.png`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/F-06-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/F-06-tablet.png`

### F-07 Photos, videos and geolocation (partial)
- Requirement: Original media and capture context survive synchronization.
- What it should do: Photographs exist as hash-bound evidence that can be linked to measured runs and gates, with unique link checking and digest cross-validation (`src/studio/bomContract.ts`, `PhotoEvidencePanel.tsx`). Remaining: there is no field capture path, and no geolocation, capture timestamp or original media synchronisation. [section 03]
- Reach it: NO click path and NO proof file are recorded for this older row. Look for the feature by its name (Ctrl+K searches screens and actions, or browse the tab that matches the category). Give it about five minutes; if you cannot find it, mark BLOCKED with "not found by name" and say where you looked.
- Expect to see: the behaviour described under "What it should do".
- Known limits (not a failure): there is no field capture path, and no geolocation, capture timestamp or original media synchronisation. [section 03]
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/F-07-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/F-07-tablet.png`

### F-08 Field markups and as-built capture (partial)
- Requirement: Redline links to source and proposed changed object.
- What it should do: The as-built redlines section takes drawings with their current revision and objects, and redlines (add, move or remove) with the drawing revision, the object and positions. It enforces what each kind needs, links a redline only to the current revision and an existing object, reports a superseded revision, an unknown drawing, an object not in the drawing and two redlines on one object (reported as conflicting, never 
- Reach it: use the proof file's steps (no short click path is recorded).
- Expect to see: the behaviour described above.
- Known limits (not a failure): Drawings, objects and positions are typed, not picked on a real sheet or model, and no redline is drawn on a plan. The redline is a proposal: nothing approves or applies it. No standard is encoded, no qualified review has been done and Jev review is pending; no production, native or hardware claim.
- Proof file: `proof/growth/2026-10-24-f-rows-construction/steps/F-08.md`
- What the finished screen looks like (existing captures to compare with): `proof/growth/2026-10-24-construction-worksheet/runs/desktop-1280x800/03d-as-built-result.png`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/F-08-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/F-08-tablet.png`

### F-09 Delivery docket and receiving (partial)
- Requirement: Received quantities reconcile order and damaged/rejected goods.
- What it should do: The delivery receiving section takes orders and dockets with lines and shows ordered, delivered, rejected, accepted and outstanding for each item, with the position short, complete or over, added in exact thousandths. A docket in another unit than the order is not counted and never converted, and an item ordered twice in different units is reported rather than added (a defect found and fixed with a test written first
- Reach it: use the proof file's steps (no short click path is recorded).
- Expect to see: the behaviour described above.
- Known limits (not a failure): Orders and dockets are typed, not read from a supplier system or a scanned docket, and rejected goods are a number, not a recorded inspection. Short and over are shown, not judged. No standard is encoded, no qualified review has been done and Jev review is pending; no production, native or hardware claim.
- Proof file: `proof/growth/2026-10-24-f-rows-construction/steps/F-09.md`
- What the finished screen looks like (existing captures to compare with): `proof/growth/2026-10-24-construction-worksheet/runs/desktop-1280x800/03e-delivery-result.png`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/F-09-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/F-09-tablet.png`

### F-10 Crew timesheets and productivity (partial)
- Requirement: Approved hours reconcile work package quantities.
- What it should do: The crew timesheets section totals hours per cost code in exact hundredths and gives productivity (installed quantity per hour) only where an installed quantity was entered; otherwise it reads Unknown, not zero. A worker over 24 hours in a day (still counted), the same worker, day and code entered twice, and an installed quantity for a cost code nobody worked are reported.
- Reach it: use the proof file's steps (no short click path is recorded).
- Expect to see: the behaviour described above.
- Known limits (not a failure): There is no approval step: 'approved hours' are not modelled, so the hours are whatever is typed. The installed quantity is typed, not read from a work package or measured evidence. No attendance is verified. No standard is encoded, no qualified review has been done and Jev review is pending; no production, native or hardware claim.
- Proof file: `proof/growth/2026-10-24-f-rows-construction/steps/F-10.md`
- What the finished screen looks like (existing captures to compare with): `proof/growth/2026-10-24-construction-worksheet/runs/desktop-1280x800/03f-timesheet-result.png`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/F-10-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/F-10-tablet.png`

### F-11 Permits and safety observations (partial)
- Requirement: Expired permits and unresolved hazards remain visible.
- What it should do: The permits and observations section covers a permit's first and last day, reports work with no covering permit, a condition not acknowledged, and work that cannot yet rely on a permit with an unacknowledged condition (a defect found and fixed with a test written first). Observations are counted, an open high-severity one is always reported, an overdue one is reported, and an observation closes only with a dated, nam
- Reach it: use the proof file's steps (no short click path is recorded).
- Expect to see: the behaviour described above.
- Known limits (not a failure): Permits and observations are typed, not read from a permit system, and no condition is judged. The as-of date is typed. Expiry is by the dates entered. No standard is encoded, no qualified review has been done and Jev review is pending; no production, native or hardware claim.
- Proof file: `proof/growth/2026-10-24-f-rows-construction/steps/F-11.md`
- What the finished screen looks like (existing captures to compare with): `proof/growth/2026-10-24-construction-worksheet/runs/desktop-1280x800/03g-safety-result.png`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/F-11-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/F-11-tablet.png`

### F-14 Offline synchronization conflicts (partial)
- Requirement: Conflicting field edits require review without losing either copy.
- What it should do: The offline synchronisation section classifies each typed push against the server's version and fingerprint: it applies cleanly, conflicts (edited from an old version with different content), is stale with nothing lost, is rejected (unknown record or a base version the server does not have), or disagrees with another device (neither applied). It never merges and never chooses a winner, and says both versions are kept
- Reach it: use the proof file's steps (no short click path is recorded).
- Expect to see: the behaviour described above.
- Known limits (not a failure): It classifies typed versions and fingerprints: there is no real synchronisation, storage of both copies, or resolution screen, so 'without losing either copy' is stated by the check and not enforced by a store. No standard is encoded, no qualified review has been done and Jev review is pending; no production, native or hardware claim.
- Proof file: `proof/growth/2026-10-24-f-rows-construction/steps/F-14.md`
- What the finished screen looks like (existing captures to compare with): `proof/growth/2026-10-24-construction-worksheet/runs/desktop-1280x800/03k-sync-result.png`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/F-14-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/F-14-tablet.png`

## Category H: HVAC, hydraulics, plumbing and fire services (6 rows)

### H-06 Water supply and sanitary routing (verified)
- Requirement: Pipe size, fall and connection direction are inspectable.
- What it should do: The plumbing worksheet takes a pipe run with its material, nominal diameter and length, a drainage run with its two invert levels, its length and the minimum gradient the designer supplies, and a network of nodes and pipes. It reports the pipe size by material and nominal diameter with the purchased order length, the fall, the gradient and the drop at each junction, and the connectivity of the network.
- Reach it: use the proof file's steps (no short click path is recorded).
- Expect to see: the behaviour described above.
- Proof file: `proof/growth/2026-10-22-h06-plumbing-worksheet/steps/H-06.md`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/H-06-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/H-06-tablet.png`

### H-07 Hydraulic networks and pumps (verified)
- Requirement: Flow, head and operating point match reference cases.
- What it should do: A reference case can now be checked. The computed flow and the head loss derived from the computed pressure drop, the fluid density and the gravity the designer used are compared with a published case's own flow, head loss and operating point within the tolerance the designer states, and a difference outside it is reported with the percentage.
- Reach it: use the proof file's steps (no short click path is recorded).
- Expect to see: the behaviour described above.
- Proof file: `proof/growth/2026-10-22-h06-plumbing-worksheet/steps/H-07.md`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/H-07-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/H-07-tablet.png`

### H-08 Stormwater and roof drainage (verified)
- Requirement: Catchment, design event and outlet capacity remain linked.
- What it should do: The catchment flow comes from the catchment area and the design event the designer states, and it is now linked to the capacity the designer states for each outlet. An outlet whose flow exceeds its stated capacity is reported with the utilisation percentage, and a catchment with no outlet keeps its flow in the total and is reported rather than dropped.
- Reach it: use the proof file's steps (no short click path is recorded).
- Expect to see: the behaviour described above.
- Proof file: `proof/growth/2026-10-22-h06-plumbing-worksheet/steps/H-08.md`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/H-08-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/H-08-tablet.png`

### H-10 Gas and process services (verified)
- Requirement: Service compatibility and design conditions are explicit.
- What it should do: A gas service declares its gas type and its design conditions, and the gas type declared at each appliance is compared with the one the service carries. A process service declares a fluid and its design conditions, and the fluid each consumer requires, each branch material's allowable pressure and temperature and each consumer's own limits are compared with them.
- Reach it: use the proof file's steps (no short click path is recorded).
- Expect to see: the behaviour described above.
- Proof file: `proof/growth/2026-10-22-h06-plumbing-worksheet/steps/H-10.md`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/H-10-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/H-10-tablet.png`

### H-11 Insulation and supports (verified)
- Requirement: Quantities distinguish bare pipe, insulation and support spacing.
- What it should do: The support run keeps bare pipe, insulation and the support count as three separate quantities. The spacing used is the selected spacing where one is supplied and the material's maximum otherwise; the support count that spacing needs over the run length is the length divided by that spacing, rounded up; a designed support count that disagrees with it is reported, as is a spacing over the material's maximum.
- Reach it: use the proof file's steps (no short click path is recorded).
- Expect to see: the behaviour described above.
- Proof file: `proof/growth/2026-10-22-h06-plumbing-worksheet/steps/H-11.md`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/H-11-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/H-11-tablet.png`

### H-13 Risers, schematics and schedules (verified)
- Requirement: Changes propagate consistently between representations.
- What it should do: The plumbing representations are the riser schedule, the fixture schedule, the pipe takeoff and the schematic, and a change to a riser has to reach every one of them. The worksheet now checks they agree: a fixture on a riser the schedule does not declare, a takeoff run on an undeclared riser, a fixture whose branch disagrees with its riser's, a takeoff run whose diameter has drifted from its riser's, a riser that nev
- Reach it: use the proof file's steps (no short click path is recorded).
- Expect to see: the behaviour described above.
- Proof file: `proof/growth/2026-10-22-h06-plumbing-worksheet/steps/H-13.md`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/H-13-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/H-13-tablet.png`

## Category I: Interoperability, imports and integrations (9 rows)

### I-01 DXF import/export (partial)
- Requirement: Independent reader verifies supported geometry, layers and units.
- What it should do: DXF export and import round-trip a parametric project byte-for-byte when the embedded hash matches, fall back to a warned geometry parse when the file has been edited, reject a file that does not declare units, and warn explicitly that imported vectors are references rather than inferred walls (`src/studio/architect/exchange.ts`; `architect.test.ts`). Independent reader added 2026-10-22: the exported DXF, downloaded 
- Reach it: Design > Architectural workspace > Load demonstration; the "CAD exchange" bar at the very bottom: Export DXF, Export IFC
- Expect to see: Two files download and open in other software; the independent readers' checks are in the steps file. On a narrow screen the buttons are now clear of the assistant bar
- Known limits (not a failure): layer support is limited by the absence of CAD layers (C-06). — moved to POST-V1-BACKLOG (v1 scope freeze 2026-09-24).
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/I-01-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/I-01-tablet.png`

### I-02 Native Windows DWG exchange (partial)
- Requirement: Binary file opens independently; unsupported objects are disclosed.
- What it should do: DWG import and export run through a bundled ACadSharp engine with magic-byte validation, a 16 MB cap, cancellation and round-trip verification, and an independent readback verified a 431-entity two-level fixture (`src-tauri/src/cad.rs`). Remaining: Windows desktop only, other platforms return an explicit unavailable result, and the installed-app path is unverified. — moved to POST-V1-BACKLOG (v1 scope freeze 2026-09-
- Reach it: NO click path and NO proof file are recorded for this older row. Look for the feature by its name (Ctrl+K searches screens and actions, or browse the tab that matches the category). Give it about five minutes; if you cannot find it, mark BLOCKED with "not found by name" and say where you looked.
- Expect to see: the behaviour described under "What it should do".
- Known limits (not a failure): Windows desktop only, other platforms return an explicit unavailable result, and the installed-app path is unverified. — moved to POST-V1-BACKLOG (v1 scope freeze 2026-09-24).
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/I-02-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/I-02-tablet.png`

### I-03 IFC geometry and property exchange (partial)
- Requirement: Declared schema validates with correct object identity.
- What it should do: DXF export writes a real ASCII drawing with header units, layer and linetype tables and LINE, LWPOLYLINE, CIRCLE, ARC and TEXT entities, and embeds the parametric project as SHA-256-bound chunks so an unmodified file round-trips to an identical project. A tampered file refuses to restore the stale embedded design and falls back to geometry, and a file that does not declare units is rejected (`src/studio/architect/exc
- Reach it: NO click path and NO proof file are recorded for this older row. Look for the feature by its name (Ctrl+K searches screens and actions, or browse the tab that matches the category). Give it about five minutes; if you cannot find it, mark BLOCKED with "not found by name" and say where you looked.
- Expect to see: the behaviour described under "What it should do".
- Known limits (not a failure): no desktop CAD application has opened either exported file. — moved to POST-V1-BACKLOG (v1 scope freeze 2026-09-24).
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/I-03-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/I-03-tablet.png`

### I-04 BCF issue exchange (partial)
- Requirement: Viewpoint, object references and discussion survive a second application.
- What it should do: IFC4 export writes a spatial project, site and building hierarchy with deterministic identifiers and semantic void and fill relationships, asserted at three of each plus a material layer set usage (`src/studio/architect/ifc.ts`; `architect.test.ts`). Remaining: IFC import does not exist, and no external IFC viewer or checker has validated the file. — moved to POST-V1-BACKLOG (v1 scope freeze 2026-09-24).
- Reach it: NO click path and NO proof file are recorded for this older row. Look for the feature by its name (Ctrl+K searches screens and actions, or browse the tab that matches the category). Give it about five minutes; if you cannot find it, mark BLOCKED with "not found by name" and say where you looked.
- Expect to see: the behaviour described under "What it should do".
- Known limits (not a failure): IFC import does not exist, and no external IFC viewer or checker has validated the file. — moved to POST-V1-BACKLOG (v1 scope freeze 2026-09-24).
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/I-04-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/I-04-tablet.png`

### I-08 PDF, image and vector export (partial)
- Requirement: Clipping, scale, fonts and transparency render correctly.
- What it should do: Sheet export produces real vector PDF through a document library rather than a raster capture, and source PDFs render for takeoff with per-page identity (`src/studio/architect/sheets.ts`, `documents.ts`). A five-page PDF was downloaded and inspected in an earlier slice.
- Reach it: Design > Architectural workspace > Load demonstration > Drawing sheets: "Export sheet as PDF" is in the first block beside Add drawing sheet (no scrolling); "Export vector PDF" is still above the paper preview
- Expect to see: A real vector PDF at A3 1:50 with the title block; the capture is that PDF rendered by a separate PDF engine
- Known limits (not a failure): the fonts are the standard-14 Helvetica face and are not embedded, clipping and transparency are asserted only because the sheet uses neither, and image export is not covered. — moved to POST-V1-BACKLOG (v1 scope freeze 2026-09-24).
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/I-08-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/I-08-tablet.png`

### I-09 Spreadsheet and tabular export (partial)
- Requirement: Column types, escaping and formulas are handled predictably.
- What it should do: CSV export escapes cells that begin with a formula character so a spreadsheet cannot execute them, and import refuses mapped formulas even when a cached value is present (`src/studio/pricing/priceBooks.ts`, `priceWorkbook.ts`; asserted by test). Remaining: column typing on export is not declared, and XLSX is read-only. — moved to POST-V1-BACKLOG (v1 scope freeze 2026-09-24).
- Reach it: NO click path and NO proof file are recorded for this older row. Look for the feature by its name (Ctrl+K searches screens and actions, or browse the tab that matches the category). Give it about five minutes; if you cannot find it, mark BLOCKED with "not found by name" and say where you looked.
- Expect to see: the behaviour described under "What it should do".
- Known limits (not a failure): column typing on export is not declared, and XLSX is read-only. — moved to POST-V1-BACKLOG (v1 scope freeze 2026-09-24).
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/I-09-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/I-09-tablet.png`

### I-10 Referenced file management (partial)
- Requirement: Missing external dependencies are reported before issue.
- What it should do: Missing dependencies are reported rather than silently ignored: backup restore preflight validates originals and reports missing or corrupt assets before any destination read, and the native CAD bridge reports an absent engine as unavailable (`src/studio/backupRestorePreflight.ts`, `src-tauri/src/cad.rs`). Remaining: there is no general external-reference manager for linked drawings. — moved to POST-V1-BACKLOG (v1 sc
- Reach it: NO click path and NO proof file are recorded for this older row. Look for the feature by its name (Ctrl+K searches screens and actions, or browse the tab that matches the category). Give it about five minutes; if you cannot find it, mark BLOCKED with "not found by name" and say where you looked.
- Expect to see: the behaviour described under "What it should do".
- Known limits (not a failure): there is no general external-reference manager for linked drawings. — moved to POST-V1-BACKLOG (v1 scope freeze 2026-09-24).
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/I-10-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/I-10-tablet.png`

### I-13 Import preview and cancellation (partial)
- Requirement: Invalid/cancelled import leaves current project unchanged.
- What it should do: A cancelled or invalid import leaves the project unchanged: the CAD bridge supports cancellation tokens, a malformed workbook preserves prior state, and an edited DXF refuses to restore a stale embedded design rather than partially applying it (`src-tauri/src/cad.rs`, `priceWorkbook.ts`, `exchange.ts`). Remaining: there is no import preview step before commit for every format. — moved to POST-V1-BACKLOG (v1 scope fre
- Reach it: NO click path and NO proof file are recorded for this older row. Look for the feature by its name (Ctrl+K searches screens and actions, or browse the tab that matches the category). Give it about five minutes; if you cannot find it, mark BLOCKED with "not found by name" and say where you looked.
- Expect to see: the behaviour described under "What it should do".
- Known limits (not a failure): there is no import preview step before commit for every format. — moved to POST-V1-BACKLOG (v1 scope freeze 2026-09-24).
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/I-13-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/I-13-tablet.png`

### I-14 Compatibility and loss reports (partial)
- Requirement: Every conversion lists supported scope and detected losses.
- What it should do: DXF import reports what it skipped, naming unsupported entity types and bulges, and warns that imported geometry is reference material rather than inferred design (`src/studio/architect/exchange.ts`). Remaining: DWG, IFC and PDF conversions do not produce a comparable supported-scope and loss report. — moved to POST-V1-BACKLOG (v1 scope freeze 2026-09-24).
- Reach it: NO click path and NO proof file are recorded for this older row. Look for the feature by its name (Ctrl+K searches screens and actions, or browse the tab that matches the category). Give it about five minutes; if you cannot find it, mark BLOCKED with "not found by name" and say where you looked.
- Expect to see: the behaviour described under "What it should do".
- Known limits (not a failure): DWG, IFC and PDF conversions do not produce a comparable supported-scope and loss report. — moved to POST-V1-BACKLOG (v1 scope freeze 2026-09-24).
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/I-14-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/I-14-tablet.png`

## Category N: Networks, electrical, controls and communications (9 rows)

### N-01 Single-line and circuit diagrams (partial)
- Requirement: Circuit identity is consistent across drawings and schedules.
- What it should do: The electrical worksheet's circuit identity section compares a typed circuit list with typed drawings and schedules by exact id and board, and reports a board mismatch, an unlisted circuit, a repeated mention, and a circuit on no drawing or schedule, each in a sentence; executed in Chrome at both viewports with the captures inspected. Remaining: the drawings and schedules are typed lists, nothing reads a real drawing
- Reach it: use the proof file's steps (no short click path is recorded).
- Expect to see: the behaviour described above.
- Known limits (not a failure): the drawings and schedules are typed lists, nothing reads a real drawing or draws or checks a single-line diagram, identity is exact text with no alias handling, and no qualified electrical review has been done. No standard is encoded and no production, native or hardware claim.
- Proof file: `proof/growth/2026-10-24-n-rows-electrical/steps/N-01.md`
- What the finished screen looks like (existing captures to compare with): `proof/growth/2026-10-22-electrical-worksheet/runs/desktop-1280x800/03k-identity.png`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/N-01-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/N-01-tablet.png`

### N-02 Electrical load schedules (partial)
- Requirement: Diversity and connected demand reconcile checked inputs.
- What it should do: The electrical worksheet's load schedule section shows connected load per circuit and board and a demand figure only where every circuit on the board has a diversity factor the user entered; otherwise demand reads Unknown, never zero. The circuit-to-board comparison (commit ae5aeff3) also checks the load schedule against the board ways.
- Reach it: use the proof file's steps (no short click path is recorded).
- Expect to see: the behaviour described above.
- Known limits (not a failure): The diversity factors and loads are typed, not read from a checked calculation or a diagram, and no diversity rule or standard is applied. 'Checked inputs' are not distinguished from unchecked ones. No standard is encoded, no qualified review has been done and Jev review is pending; no production, native or hardware claim.
- Proof file: `proof/growth/2026-10-24-n-rows-electrical/steps/N-02.md`
- What the finished screen looks like (existing captures to compare with): `proof/growth/2026-10-22-electrical-worksheet/runs/desktop-1280x800/03-result.png`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/N-02-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/N-02-tablet.png`

### N-03 Cable sizing and voltage drop (partial)
- Requirement: Selected assumptions reproduce a checked calculation.
- What it should do: The voltage drop section takes nominal voltage, load current, route length, the cable's mV per amp per metre and the allowed percentage, each with a source reference, and shows the drop in volts and percent and whether it is inside the limit. A second run long enough to fail is shown as outside it.
- Reach it: use the proof file's steps (no short click path is recorded).
- Expect to see: the behaviour described above.
- Known limits (not a failure): No cable is selected or sized, and no table or standard is encoded: the cable figure is typed. It reproduces a calculation only if the user supplies the same assumptions. It does not say a cable is suitable. No standard is encoded, no qualified review has been done and Jev review is pending; no production, native or hardware claim.
- Proof file: `proof/growth/2026-10-24-n-rows-electrical/steps/N-03.md`
- What the finished screen looks like (existing captures to compare with): `proof/growth/2026-10-22-electrical-worksheet/runs/desktop-1280x800/03-result.png`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/N-03-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/N-03-tablet.png`

### N-05 Lighting layout and calculations (partial)
- Requirement: Fixture data and measured illuminance match reference cases.
- What it should do: The lighting section takes fixture types with light output in lumens and rooms with area, target lux, fixture type and count and optional utilisation and maintenance factors. It shows the average lux, whether it meets the target, Unknown where a factor was not entered, and a sentence where a room falls short.
- Reach it: use the proof file's steps (no short click path is recorded).
- Expect to see: the behaviour described above.
- Known limits (not a failure): This is the lumen method on typed figures. There is no fixture library, no layout or photometric data, and no measured illuminance or published reference case to match. No standard is encoded. No standard is encoded, no qualified review has been done and Jev review is pending; no production, native or hardware claim.
- Proof file: `proof/growth/2026-10-24-n-rows-electrical/steps/N-05.md`
- What the finished screen looks like (existing captures to compare with): `proof/growth/2026-10-22-electrical-worksheet/runs/desktop-1280x800/03c-lighting.png`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/N-05-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/N-05-tablet.png`

### N-06 Earthing and lightning protection (partial)
- Requirement: Conductors and test points link to reviewed design criteria.
- What it should do: The earthing and bonding section compares a conductor against the minimum the user requires and an electrode's resistance against its limit (each with a source reference), and two lists of bond names (matched as exact text), reporting each disagreement in a sentence. Remaining: The criteria are typed with a source reference, not reviewed design criteria linked from a document.
- Reach it: use the proof file's steps (no short click path is recorded).
- Expect to see: the behaviour described above.
- Known limits (not a failure): The criteria are typed with a source reference, not reviewed design criteria linked from a document. There is no lightning protection, no test point model and no standard encoded. No standard is encoded, no qualified review has been done and Jev review is pending; no production, native or hardware claim.
- Proof file: `proof/growth/2026-10-24-n-rows-electrical/steps/N-06.md`
- What the finished screen looks like (existing captures to compare with): `proof/growth/2026-10-22-electrical-worksheet/runs/desktop-1280x800/03e-earthing.png`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/N-06-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/N-06-tablet.png`

### N-07 Panel and switchboard schedules (partial)
- Requirement: Ways, phases and equipment reconcile connected circuits.
- What it should do: The board ways section shows used and spare ways and the spare way numbers for each board and says in words when a way is used twice or out of range. The circuit-to-board comparison (commit ae5aeff3) reports a circuit whose way is on a different board than the load schedule says, or has no way.
- Reach it: use the proof file's steps (no short click path is recorded).
- Expect to see: the behaviour described above.
- Known limits (not a failure): Phases are not modelled, so phase balance is not checked, and the equipment on a way is not recorded. Ways and circuits are typed, not read from a switchboard drawing. No standard is encoded, no qualified review has been done and Jev review is pending; no production, native or hardware claim.
- Proof file: `proof/growth/2026-10-24-n-rows-electrical/steps/N-07.md`
- What the finished screen looks like (existing captures to compare with): `proof/growth/2026-10-22-electrical-worksheet/runs/desktop-1280x800/03b-board-ways.png`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/N-07-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/N-07-tablet.png`

### N-08 Cable tray and containment routes (partial)
- Requirement: Lengths, fill and clearances follow actual routing.
- What it should do: The containment section totals each route from its typed segments plus an allowance the user enters (none means zero), gives each circuit its cable length as the sum over the routes it travels in series, and rounds the order length up to a whole metre. Remaining: Lengths are typed, not measured from a real route on a plan.
- Reach it: use the proof file's steps (no short click path is recorded).
- Expect to see: the behaviour described above.
- Known limits (not a failure): Lengths are typed, not measured from a real route on a plan. Tray or conduit fill and clearances are not modelled and no support spacing or bend radius is checked. No standard is encoded, no qualified review has been done and Jev review is pending; no production, native or hardware claim.
- Proof file: `proof/growth/2026-10-24-n-rows-electrical/steps/N-08.md`
- What the finished screen looks like (existing captures to compare with): `proof/growth/2026-10-22-electrical-worksheet/runs/desktop-1280x800/03h-containment.png`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/N-08-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/N-08-tablet.png`

### N-12 Solar, batteries and EV charging (partial)
- Requirement: Equipment, demand and connection assumptions are explicit.
- What it should do: The solar, battery and charging section compares a string's open-circuit voltage at the coldest temperature the user gives with the inverter's limit, shows the DC to AC ratio without judging it, gives the usable battery energy from the usable fraction supplied, and compares the charger load at the simultaneity entered with the supply. Remaining: Every figure and assumption is typed: no module, inverter or battery lib
- Reach it: use the proof file's steps (no short click path is recorded).
- Expect to see: the behaviour described above.
- Known limits (not a failure): Every figure and assumption is typed: no module, inverter or battery library, no connection rule and no standard is encoded. Nothing says a design is permitted or safe. No standard is encoded, no qualified review has been done and Jev review is pending; no production, native or hardware claim.
- Proof file: `proof/growth/2026-10-24-n-rows-electrical/steps/N-12.md`
- What the finished screen looks like (existing captures to compare with): `proof/growth/2026-10-22-electrical-worksheet/runs/desktop-1280x800/03g-energy.png`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/N-12-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/N-12-tablet.png`

### N-14 Testing and electrical handover (partial)
- Requirement: Test results link to installed circuit and equipment revision.
- What it should do: The test records and handover section takes the tests required on each circuit with a pass limit (at least or at most), results with the measured value, date, tester and instrument, and instruments with a calibration due date. It says the handover is incomplete and gives each reason in a sentence.
- Reach it: use the proof file's steps (no short click path is recorded).
- Expect to see: the behaviour described above.
- Known limits (not a failure): Circuits and equipment are typed, so a result links to a circuit by exact text, not to an installed equipment revision. Measured values are typed, not imported from a tester. No pass limit or standard is encoded. No standard is encoded, no qualified review has been done and Jev review is pending; no production, native or hardware claim.
- Proof file: `proof/growth/2026-10-24-n-rows-electrical/steps/N-14.md`
- What the finished screen looks like (existing captures to compare with): `proof/growth/2026-10-22-electrical-worksheet/runs/desktop-1280x800/03f-handover.png`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/N-14-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/N-14-tablet.png`

## Category P: Procurement, products and pricing research (7 rows)

### P-02 Supplier and regional filters (partial)
- Requirement: Results show selected country, supplier and search timestamp.
- What it should do: . Country, include-only supplier domain and finish timestamp are carried in the result contract and display summary (unit-tested 2026-09-08); no live result has been rendered.
- Reach it: NO click path and NO proof file are recorded for this older row. Look for the feature by its name (Ctrl+K searches screens and actions, or browse the tab that matches the category). Give it about five minutes; if you cannot find it, mark BLOCKED with "not found by name" and say where you looked.
- Expect to see: the behaviour described under "What it should do".
- Known limits (not a failure): live result, location filter in the UI. [section 05]
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/P-02-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/P-02-tablet.png`

### P-05 Price basis and availability (partial)
- Requirement: Ex-tax/inc-tax, pack size, stock and delivery conditions remain explicit.
- What it should do: Price basis is explicit where rates exist: tax basis, tax percentage, currency, decimals, effective date and supplier are recorded per price book and never inferred (`src/studio/pricing/priceBooks.ts`). Remaining: pack size, stock and delivery conditions are not modelled, and no researched price carries a basis because research cannot run. [section 05]
- Reach it: NO click path and NO proof file are recorded for this older row. Look for the feature by its name (Ctrl+K searches screens and actions, or browse the tab that matches the category). Give it about five minutes; if you cannot find it, mark BLOCKED with "not found by name" and say where you looked.
- Expect to see: the behaviour described under "What it should do".
- Known limits (not a failure): pack size, stock and delivery conditions are not modelled, and no researched price carries a basis because research cannot run. [section 05]
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/P-05-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/P-05-tablet.png`

### P-06 Missing and quoted-only prices (partial)
- Requirement: Unknown price remains unknown instead of zero or invented value.
- What it should do: An unknown price stays unknown rather than becoming zero: the quantity bridge reports an explicit unavailable pricing status per line instead of substituting a value (`src/studio/crmBridge.ts`). Remaining: there is no quoted-only state distinct from unavailable. [section 05]
- Reach it: NO click path and NO proof file are recorded for this older row. Look for the feature by its name (Ctrl+K searches screens and actions, or browse the tab that matches the category). Give it about five minutes; if you cannot find it, mark BLOCKED with "not found by name" and say where you looked.
- Expect to see: the behaviour described under "What it should do".
- Known limits (not a failure): there is no quoted-only state distinct from unavailable. [section 05]
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/P-06-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/P-06-tablet.png`

### P-07 Price freshness and provenance (partial)
- Requirement: Each rate retains retrieval time, source URL and quoted currency.
- What it should do: The research contract carries a finish timestamp, the selected country and supplier filters, and duplicate links are collapsed, so a returned rate would keep its retrieval context (`src/lib/pricingResearch.server.ts`, `src/studio/pricing/pricingResearch.ts`). Remaining: no live retrieval has occurred, so no rate carries real provenance yet. [section 05]
- Reach it: NO click path and NO proof file are recorded for this older row. Look for the feature by its name (Ctrl+K searches screens and actions, or browse the tab that matches the category). Give it about five minutes; if you cannot find it, mark BLOCKED with "not found by name" and say where you looked.
- Expect to see: the behaviour described under "What it should do".
- Known limits (not a failure): no live retrieval has occurred, so no rate carries real provenance yet. [section 05]
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/P-07-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/P-07-tablet.png`

### P-08 Review before rate application (partial)
- Requirement: Unreviewed research never changes project costs.
- What it should do: Unreviewed research cannot change project cost because research results are never applied to rates at all: the panel presents candidates and the application path does not exist (`src/studio/pricing/PricingResearchPanel.tsx`). Remaining: this is currently satisfied by absence rather than by a working review gate, so it must be re-assessed when application is built. [section 05]
- Reach it: NO click path and NO proof file are recorded for this older row. Look for the feature by its name (Ctrl+K searches screens and actions, or browse the tab that matches the category). Give it about five minutes; if you cannot find it, mark BLOCKED with "not found by name" and say where you looked.
- Expect to see: the behaviour described under "What it should do".
- Known limits (not a failure): this is currently satisfied by absence rather than by a working review gate, so it must be re-assessed when application is built. [section 05]
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/P-08-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/P-08-tablet.png`

### P-09 Provider budgets and credentials (partial)
- Requirement: Secrets remain server/native-only and requests respect limits.
- What it should do: . Key read only from server FIRECRAWL_API_KEY with an operator enable flag; never in responses, failures or browser code (tested 2026-09-08); 64 KiB request, 35 s and 1 MiB response caps; single in-flight search; no automatic retry; nominal credit estimate shown separately from reported usage.
- Reach it: NO click path and NO proof file are recorded for this older row. Look for the feature by its name (Ctrl+K searches screens and actions, or browse the tab that matches the category). Give it about five minutes; if you cannot find it, mark BLOCKED with "not found by name" and say where you looked.
- Expect to see: the behaviour described under "What it should do".
- Known limits (not a failure): durable budget reservation/reconciliation, tenant authorization, native credential store. [section 05]
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/P-09-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/P-09-tablet.png`

### P-10 Search cancellation and retry (partial)
- Requirement: Cancel stops application; rate limits retain existing data.
- What it should do: . Cancel aborts the request and discards late responses; 429 maps to a retryable rate-limited failure; a seeded price book (1 book, 2 rows) stayed byte-identical across a failed search in the browser (2026-09-08); retry requires a fresh click.
- Reach it: NO click path and NO proof file are recorded for this older row. Look for the feature by its name (Ctrl+K searches screens and actions, or browse the tab that matches the category). Give it about five minutes; if you cannot find it, mark BLOCKED with "not found by name" and say where you looked.
- Expect to see: the behaviour described under "What it should do".
- Known limits (not a failure): live provider behaviour, cancel proven against a real in-flight request. [section 05]
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/P-10-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/P-10-tablet.png`

## Category PH: Phasing, existing fabric and demolition (1 rows)

### PH-01 Element lifecycle status (partial)
- Requirement: Existing, demolished, new and repaired elements stay visually and quantitatively distinct.
- What it should do: Authored walls/openings/slabs/roofs now retain explicit lifecycle plus supplied references; legacy remains unassigned. Classification UI/CSV, assistant edits, revision/persistence, frozen issue metadata and DXF round trips have bounded proof in planning/industry-work/residential-architecture.md.
- Reach it: NO click path and NO proof file are recorded for this older row. Look for the feature by its name (Ctrl+K searches screens and actions, or browse the tab that matches the category). Give it about five minutes; if you cannot find it, mark BLOCKED with "not found by name" and say where you looked.
- Expect to see: the behaviour described under "What it should do".
- Known limits (not a failure): phase visuals, lifecycle-aware procurement and full residential workflow acceptance. No source-verification promotion. [section 02]
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/PH-01-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/PH-01-tablet.png`

## Category Q: Quality, checking, compliance and proof (9 rows)

### Q-01 Requirement-to-evidence traceability (verified)
- Requirement: Each acceptance item points to exact fixture and output.
- What it should do: Every assessed row in this register names its code path and its executed test or inspected evidence, and slice records carry commands, results, screenshot paths and fixture digests (walkthrough.md; proof/growth/). Traceability is now enforced by a tool that fails closed: `planning/professional-coverage/evidence-paths.mjs` checks that every path a register row names resolves on disk and that every checked row names bo
- Reach it: use the proof file's steps (no short click path is recorded).
- Expect to see: the behaviour described above.
- Proof file: `proof/growth/2026-10-21-q01-traceability/steps/Q-01.md`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/Q-01-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/Q-01-tablet.png`

### Q-02 Smoke tests per delivered change (partial)
- Requirement: Actual screen renders with no uncaught runtime failures.
- What it should do: The register's boundary was that smoke coverage was per slice rather than a standing gate over every screen. scripts/smoke-all-screens.mjs is now that gate, and npm run smoke:screens runs it. It opens the app, then walks every screen it offers with real clicks: each main workflow tab, each workspace tool under it and every sub-tab set that appears, to any depth, at both viewports and in two states, an empty project a
- Reach it: use the proof file's steps (no short click path is recorded).
- Expect to see: the behaviour described above.
- Known limits (not a failure): Partial: it walks the screens reachable through tab sets with an empty project and with one drawing. It does not walk dialogs, wizards or states that need data (a priced worksheet, an issued quote, a measured run), and it presses nothing that changes data, so those screens are covered by their own row proofs rather than by this gate. Whether it runs on every change depends on s
- Proof file: `proof/growth/2026-10-22-q02-smoke-all-screens/steps/Q-02.md`
- What the finished screen looks like (existing captures to compare with): `proof/growth/2026-10-22-q02-smoke-all-screens/runs/desktop-1280x800/main-drawings.png`, `proof/growth/2026-10-22-q02-smoke-all-screens/runs/desktop-1280x800/main-takeoff.png`, `proof/growth/2026-10-22-q02-smoke-all-screens/runs/desktop-1280x800/main-design.png`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/Q-02-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/Q-02-tablet.png`

### Q-03 Screenshot and code-diff proof (verified)
- Requirement: Completed UI row has inspected PNG plus matching source diff.
- What it should do: The D-09 register row is the current example: its source diff in `src/studio/SourceDrawingRegister.tsx`, synthetic fixture identity, executed A–Z/register logs, built web output, and inspected desktop/mobile screenshots including `proof/growth/2026-10-18-audit-to-az/evidence-sc-03c/az-d09-build-final-r2-20261018.png` are recorded in `proof/growth/2026-10-18-audit-to-az/evidence-sc-03c/README.md`. The guardrail requir
- Reach it: NO click path and NO proof file are recorded for this older row. Look for the feature by its name (Ctrl+K searches screens and actions, or browse the tab that matches the category). Give it about five minutes; if you cannot find it, mark BLOCKED with "not found by name" and say where you looked.
- Expect to see: the behaviour described under "What it should do".
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/Q-03-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/Q-03-tablet.png`

### Q-04 Model geometry validation (partial)
- Requirement: Invalid solids, overlaps and missing faces are detected and explained.
- What it should do: Checks > Review issues now has a Design model check for the saved architectural design. It finds: two walls drawn between the same two points (a hidden duplicate surface whose area and cost count twice), walls overlapping along one line (reported with the overlap length in mm), and rooms with no wall on one side (named by side, so the area cannot be trusted).
- Reach it: Checks > Review issues (2 clicks), after a design exists in Design > Architectural workspace
- Expect to see: "Design model check": duplicate walls, overlapping walls and open rooms, each in words with why it matters; "No problems found" for a sound design
- Known limits (not a failure): Partial: this is not a solid-geometry validator. There is no B-rep in the app, so invalid solids, non-manifold edges and missing faces on an imported model (DXF, IFC) are not detected, and the check looks only at the saved architectural design, not at imported models. The open-room test is necessary, not sufficient: a room passes if some wall lies to its east, west, north and s
- Proof file: `proof/growth/2026-10-22-q04-model-check/steps/Q-04.md`
- What the finished screen looks like (existing captures to compare with): `proof/growth/2026-10-22-q04-model-check/runs/desktop-1280x800/01-sound-design-no-problems.png`, `proof/growth/2026-10-22-q04-model-check/runs/desktop-1280x800/02-problems-explained.png`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/Q-04-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/Q-04-tablet.png`

### Q-07 Drawing/model/quantity consistency (partial)
- Requirement: Edit updates all linked outputs or marks them stale.
- What it should do: Every export now writes a record to a per-project export log (xray:export-log:v1:<project>): the kind, file name, time, the revision of the record it came from (project record, architectural design or price books) and the SHA-256 and size of the exact bytes. The files themselves are unchanged so tools that read them keep working.
- Reach it: Export something (Takeoff > Download summary CSV, Checks > Evidence & exports > Export current manifest, Design > Drawing sheets > Export sheet as PDF), edit the project, then Checks > Evidence & exports (about 4 clicks)
- Expect to see: "Exports from this project": each file with its revision and SHA-256, and "Out of date: made from project record revision 3; it is now revision 4" once the project has moved on
- Known limits (not a failure): Partial: only five export kinds are logged. Quote PDFs and handover packages, DXF, DWG and IFC exports, backups, material takeoff and QS cost-plan packages, and assistant-made files are not, so they can still look current after an edit. Staleness is judged by the revision number of one record per export (project record, design, or price books). An edit that changes a different 
- Proof file: `proof/growth/2026-10-22-q07-export-staleness/steps/Q-07.md`
- What the finished screen looks like (existing captures to compare with): `proof/growth/2026-10-22-q07-export-staleness/runs/desktop-1280x800/01-export-listed-current.png`, `proof/growth/2026-10-22-q07-export-staleness/runs/desktop-1280x800/02-export-out-of-date.png`, `proof/growth/2026-10-22-q07-export-staleness/runs/desktop-1280x800/03-sheet-pdf-out-of-date-manifest-current.png`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/Q-07-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/Q-07-tablet.png`

### Q-10 Review and professional sign-off (partial)
- Requirement: Checker identity and limitations remain attached to issued result.
- What it should do: Issuing a drawing set (Design > Architectural workspace > Drawing sheets > Issue a drawing set) now has two fields, Checked by and Declared limitations. Both or neither: a name without limitations, or limitations without a name, is refused in words and no review is made.
- Reach it: Design > Architectural workspace > Drawing sheets > Issue a drawing set, fill Checked by and Declared limitations, Review issue (about 6 clicks)
- Expect to see: The review, the exported register page and the history card state the typed checker and limits (not an authenticated identity); an issue without them says so
- Known limits (not a failure): Partial: the checker name is typed by the person issuing and is not an authenticated identity (there are no accounts). Every place it appears says so, but anyone can type any name. Only drawing issues carry it. Quotes, takeoff manifests and exports from other screens do not have a declared checker or limitations from this change; takeoff evidence approval keeps its own named-pe
- Proof file: `proof/growth/2026-10-22-q10-issue-sign-off/steps/Q-10.md`
- What the finished screen looks like (existing captures to compare with): `proof/growth/2026-10-22-q10-issue-sign-off/runs/desktop-1280x800/01-review-shows-sign-off.png`, `proof/growth/2026-10-22-q10-issue-sign-off/runs/desktop-1280x800/02-history-keeps-sign-off.png`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/Q-10-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/Q-10-tablet.png`

### Q-11 Evidence integrity and reproducibility (partial)
- Requirement: Hashes bind source, app build, fixture and result.
- What it should do: Evidence is hash-bound end to end: release stages record frozen source, executable and installer digests, fixtures are hashed, and BOM evidence digests are cross-validated (LATEST-VERIFIED-BUILD.md; proof/growth/2026-09-09-az5-release/). Remaining: reproducing a build from its recorded hashes has not been executed. [section 06]
- Reach it: NO click path and NO proof file are recorded for this older row. Look for the feature by its name (Ctrl+K searches screens and actions, or browse the tab that matches the category). Give it about five minutes; if you cannot find it, mark BLOCKED with "not found by name" and say where you looked.
- Expect to see: the behaviour described under "What it should do".
- Known limits (not a failure): reproducing a build from its recorded hashes has not been executed. [section 06]
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/Q-11-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/Q-11-tablet.png`

### Q-12 Regression and adversarial tests (partial)
- Requirement: Malformed files, cancellations and stale edits preserve data.
- What it should do: The register's boundary was that adversarial coverage was per slice rather than a standing suite over every store. src/studio/persistence/adversarialStores.test.ts is now that suite for the stores that hold a person's work. Each store is described once by an adapter (architect design, project materials, source takeoff, price books, component inventory, project record, reference price sheet, connection trial, bill of 
- Reach it: use the proof file's steps (no short click path is recorded).
- Expect to see: the behaviour described above.
- Known limits (not a failure): Partial: two data stores are not yet under the suite and are listed by name in the key-family test: scale-recovery (a one-shot rollback note written when a CAD scale is applied) and project-shelf (the parked records of projects that are not open, reached through project switch, archive, recycle bin and restore planning, each with its own tests but with no standalone adapter her
- Proof file: `proof/growth/2026-10-22-q12-adversarial-stores/steps/Q-12.md`
- What the finished screen looks like (existing captures to compare with): `proof/growth/2026-10-22-q12-adversarial-stores/runs/desktop-1280x800/01-hostile-bytes-seeded.png`, `proof/growth/2026-10-22-q12-adversarial-stores/runs/desktop-1280x800/02-estimate-after-hostile-bytes.png`, `proof/growth/2026-10-22-q12-adversarial-stores/runs/desktop-1280x800/03-design-after-hostile-bytes.png`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/Q-12-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/Q-12-tablet.png`

### Q-14 Honest capability states (verified)
- Requirement: Planned, partial, failed and verified remain visibly distinct.
- What it should do: The A-Z register displays verified, partial, planned, gap, in-progress, failed, dependency-blocked and not-assessed states and keeps the checkbox separate from the assessment (`planning/professional-coverage/assessment.mjs`; `planning/professional-coverage/generate.mjs`). Q-05 carries a named plan in the planned state, and the state cards and row badges use distinct labels and colors.
- Reach it: NO click path and NO proof file are recorded for this older row. Look for the feature by its name (Ctrl+K searches screens and actions, or browse the tab that matches the category). Give it about five minutes; if you cannot find it, mark BLOCKED with "not found by name" and say where you looked.
- Expect to see: the behaviour described under "What it should do".
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/Q-14-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/Q-14-tablet.png`

## Category R: Review, visualization and coordination (8 rows)

### R-01 Orbit, pan, zoom and fit (partial)
- Requirement: Model remains reachable at different scales and aspect ratios.
- What it should do: . Navigation milestone verified 2026-09-08; full row remains open.
- Reach it: NO click path and NO proof file are recorded for this older row. Look for the feature by its name (Ctrl+K searches screens and actions, or browse the tab that matches the category). Give it about five minutes; if you cannot find it, mark BLOCKED with "not found by name" and say where you looked.
- Expect to see: the behaviour described under "What it should do".
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/R-01-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/R-01-tablet.png`

### R-02 Walk and fly navigation (partial)
- Requirement: Movement direction, collision and floor levels match visible controls.
- What it should do: . Navigation milestone verified 2026-09-08; full row remains open.
- Reach it: NO click path and NO proof file are recorded for this older row. Look for the feature by its name (Ctrl+K searches screens and actions, or browse the tab that matches the category). Give it about five minutes; if you cannot find it, mark BLOCKED with "not found by name" and say where you looked.
- Expect to see: the behaviour described under "What it should do".
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/R-02-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/R-02-tablet.png`

### R-04 Visibility by discipline and phase (partial)
- Requirement: Saved views reproduce selected object sets.
- What it should do: Saved views restore camera and display state, and the model viewer separates source reconstructions from a designed model with an explicit status (`src/studio/architect/designedScene.ts`, SC-21). Remaining: there is no visibility control by discipline or phase, so a saved view cannot reproduce a selected object set. [section 02]
- Reach it: NO click path and NO proof file are recorded for this older row. Look for the feature by its name (Ctrl+K searches screens and actions, or browse the tab that matches the category). Give it about five minutes; if you cannot find it, mark BLOCKED with "not found by name" and say where you looked.
- Expect to see: the behaviour described under "What it should do".
- Known limits (not a failure): there is no visibility control by discipline or phase, so a saved view cannot reproduce a selected object set. [section 02]
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/R-04-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/R-04-tablet.png`

### R-05 Source-linked 3D inspection (partial)
- Requirement: Picked object opens matching source evidence and assumptions.
- What it should do: Picked objects carry source identity and evidence state, a designed scene reports no source identity rather than borrowing a catalogue digest, and every reconstruction object is marked inferred with its own digest (`src/studio/SourceBuildingViewer.tsx`, `designedScene.ts`; SC-21 fix). Remaining: opening the matching source page region from a picked object is not proven by an inspected journey. [section 02]
- Reach it: NO click path and NO proof file are recorded for this older row. Look for the feature by its name (Ctrl+K searches screens and actions, or browse the tab that matches the category). Give it about five minutes; if you cannot find it, mark BLOCKED with "not found by name" and say where you looked.
- Expect to see: the behaviour described under "What it should do".
- Known limits (not a failure): opening the matching source page region from a picked object is not proven by an inspected journey. [section 02]
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/R-05-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/R-05-tablet.png`

### R-06 Roof and facade integrity (partial)
- Requirement: Gables join roof slopes without floating faces or hidden duplicate surfaces.
- What it should do: Roof planes cover the footprint exactly and bear at the wall elevation, gables join intersecting slopes with host cutouts, and fascia and gutter profiles are mitred with finite volume and disappear cleanly when disabled, all asserted by test (`src/studio/architect/geometry.ts`; `architect.test.ts`). Native visual checks passed in an earlier slice.
- Reach it: NO click path and NO proof file are recorded for this older row. Look for the feature by its name (Ctrl+K searches screens and actions, or browse the tab that matches the category). Give it about five minutes; if you cannot find it, mark BLOCKED with "not found by name" and say where you looked.
- Expect to see: the behaviour described under "What it should do".
- Known limits (not a failure): no general duplicate-surface or floating-face detector runs across an arbitrary imported model. [section 02]
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/R-06-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/R-06-tablet.png`

### R-07 Materials, lighting and render views (partial)
- Requirement: Export matches saved camera and material settings.
- What it should do: Material and weather display settings persist and validate, and an AI real-life view renders from the current camera and appears on the render pane with a caption stating its source link status (`src/lib/renderAi.server.ts`; SC-12 and SC-21 journeys). Remaining: rendering is web-only and the native build refuses it, and export matching a saved camera is not asserted. [section 02]
- Reach it: NO click path and NO proof file are recorded for this older row. Look for the feature by its name (Ctrl+K searches screens and actions, or browse the tab that matches the category). Give it about five minutes; if you cannot find it, mark BLOCKED with "not found by name" and say where you looked.
- Expect to see: the behaviour described under "What it should do".
- Known limits (not a failure): rendering is web-only and the native build refuses it, and export matching a saved camera is not asserted. [section 02]
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/R-07-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/R-07-tablet.png`

### R-08 Viewpoint snapshots (partial)
- Requirement: Snapshot retains camera, selection, model revision and annotation.
- What it should do: Snapshots record the camera and require a real source identity, and captures are returned to the assistant as evidence (`capture_workspace_image`, recordModelView). Remaining: selection and annotation are not retained in a snapshot. [section 02]
- Reach it: NO click path and NO proof file are recorded for this older row. Look for the feature by its name (Ctrl+K searches screens and actions, or browse the tab that matches the category). Give it about five minutes; if you cannot find it, mark BLOCKED with "not found by name" and say where you looked.
- Expect to see: the behaviour described under "What it should do".
- Known limits (not a failure): selection and annotation are not retained in a snapshot. [section 02]
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/R-08-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/R-08-tablet.png`

### R-14 Image/video export and accessibility (partial)
- Requirement: Output is legible and controls support keyboard operation.
- What it should do: This is a proof-only row: no application code changed. I ran the same audit used for U-05 on the surfaces the register named, with a synthetic drawing open so the review surface has content: Visualise, Visualise > 3D viewer, Visualise > Renders, Checks, Checks > Review issues and Checks > Evidence & exports.
- Reach it: use the proof file's steps (no short click path is recorded).
- Expect to see: the behaviour described above.
- Known limits (not a failure): Partial: no 3D model was loaded, so the 3D canvas itself (orbit, fly, walk, picking) and its on-canvas controls were not walked; with no model the viewer shows its empty state. The render surface was audited without an AI render present. Image and video export were not exercised: no image was exported and no recorded video was produced. The register's note that video export is 
- Proof file: `proof/growth/2026-10-22-r14-render-review-accessibility/steps/R-14.md`
- What the finished screen looks like (existing captures to compare with): `proof/growth/2026-10-22-r14-render-review-accessibility/runs/desktop-1280x800/01-keyboard-focus-visualise.png`, `proof/growth/2026-10-22-r14-render-review-accessibility/runs/desktop-1280x800/02-renders-surface.png`, `proof/growth/2026-10-22-r14-render-review-accessibility/runs/desktop-1280x800/03-review-issues-surface.png`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/R-14-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/R-14-tablet.png`

## Category S: Structural and specialist engineering (4 rows)

### S-01 Analytical model and connectivity (partial)
- Requirement: Nodes, releases and offsets reproduce intended load path.
- What it should do: The model connectivity section takes nodes with positions and members joining two nodes and reports counts, connected parts, straight-line member lengths, a member naming a missing node, zero-length members, nodes at the same position, unused nodes and separate parts, each in a sentence. Remaining: This is a graph and geometry check.
- Reach it: use the proof file's steps (no short click path is recorded).
- Expect to see: the behaviour described above.
- Known limits (not a failure): This is a graph and geometry check. Releases, offsets, supports and load path are not modelled and nothing is analysed, so it does not show the model reproduces the intended load path. Nodes are typed, not read from a model file. No standard is encoded, no qualified review has been done and Jev review is pending; no production, native or hardware claim.
- Proof file: `proof/growth/2026-10-24-s-rows-structural/steps/S-01.md`
- What the finished screen looks like (existing captures to compare with): `proof/growth/2026-10-22-structural-worksheet/runs/desktop-1280x800/03d-model-result.png`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/S-01-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/S-01-tablet.png`

### S-02 Materials, sections and member libraries (partial)
- Requirement: Selected values retain source and design units.
- What it should do: The member schedule section takes sections with an optional mass per metre and members with a section and a length, each with a source reference, and shows total and order length (rounded up to a whole metre) and mass per section. A section with no mass reads Unknown, and so does the total.
- Reach it: use the proof file's steps (no short click path is recorded).
- Expect to see: the behaviour described above.
- Known limits (not a failure): No library of materials or sections is held: every value is typed with its source. Design units beyond metres and kilograms are not modelled, and no strength or standard is applied. No standard is encoded, no qualified review has been done and Jev review is pending; no production, native or hardware claim.
- Proof file: `proof/growth/2026-10-24-s-rows-structural/steps/S-02.md`
- What the finished screen looks like (existing captures to compare with): `proof/growth/2026-10-22-structural-worksheet/runs/desktop-1280x800/03-result.png`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/S-02-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/S-02-tablet.png`

### S-03 Loads, combinations and mass (partial)
- Requirement: Applied load totals and combination factors reconcile.
- What it should do: The load combinations section takes load cases (a signed magnitude or a mass with a gravity the user supplies), combinations and a factor for each case in each, and shows each total, with opposing loads negative. A combination with an unknown case, a repeated case or mixed units reads Unknown, and an unused case is reported.
- Reach it: use the proof file's steps (no short click path is recorded).
- Expect to see: the behaviour described above.
- Known limits (not a failure): Only the factors the user types are applied: no load factor, combination rule, gravity value or standard is held. Mass is only for loads the user enters, with no model mass takeoff. No standard is encoded, no qualified review has been done and Jev review is pending; no production, native or hardware claim.
- Proof file: `proof/growth/2026-10-24-s-rows-structural/steps/S-03.md`
- What the finished screen looks like (existing captures to compare with): `proof/growth/2026-10-22-structural-worksheet/runs/desktop-1280x800/03c-load-result.png`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/S-03-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/S-03-tablet.png`

### S-13 Fabrication detailing and reinforcement schedules (partial)
- Requirement: Marks, quantities and geometry reconcile issued drawings.
- What it should do: The bar schedule section takes bar sizes with a mass per metre and bar marks with a diameter, count and cut length, and shows bars, total length, order length (rounded up to a whole metre) and mass per diameter. A diameter with no bar size reads Unknown mass and the total too, and repeated marks or sizes are reported.
- Reach it: use the proof file's steps (no short click path is recorded).
- Expect to see: the behaviour described above.
- Known limits (not a failure): Geometry and issued drawings are not read, so marks are not reconciled with a drawing. Laps, cover, hooks and bending allowances are not added. No detailing check is made. No standard is encoded, no qualified review has been done and Jev review is pending; no production, native or hardware claim.
- Proof file: `proof/growth/2026-10-24-s-rows-structural/steps/S-13.md`
- What the finished screen looks like (existing captures to compare with): `proof/growth/2026-10-22-structural-worksheet/runs/desktop-1280x800/03b-bar-result.png`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/S-13-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/S-13-tablet.png`

## Category SO: Set-out and discrete optimisation (1 rows)

### SO-01 Modular division and bay set-out (partial)
- Requirement: A run divides into bays within a maximum spacing and the remainder is resolved by a stated rule.
- What it should do: Explicit recipe bay layout now supports full bays plus one terminal cut for each uninterrupted span, or equal bays within the declared spacing. Both TypeScript and Python preserve gate deductions including half-millimetre boundaries and share corner posts.
- Reach it: NO click path and NO proof file are recorded for this older row. Look for the feature by its name (Ctrl+K searches screens and actions, or browse the tab that matches the category). Give it about five minutes; if you cannot find it, mark BLOCKED with "not found by name" and say where you looked.
- Expect to see: the behaviour described under "What it should do".
- Known limits (not a failure): installed desktop end-to-end generation, built-browser interaction and tablet proof, graphical post-position editing, configurable start/end cut placement, minimum cut-width/product constraints and engineering approval. This is a bounded fencing upgrade, not whole-industry acceptance. [section 02]
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/SO-01-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/SO-01-tablet.png`

## Category T: Takeoff, measurement and quantities (12 rows)

### T-01 Scale calibration per sheet (verified)
- Requirement: Known distance measures correctly after rotation and reload.
- What it should do: Per-sheet calibration converts supported input units to metres, binds candidates and measurements to the active document ID and SHA-256, and records a deliberate quarter-turn view for each sheet. Synthetic live proof uploads a new two-page PDF, rotates page 1 before calibration, locks a two-point 4.00 m known dimension, confirms page 2 remains unrotated, reloads the project, then measures the source line as 3.999999 
- Reach it: NO click path and NO proof file are recorded for this older row. Look for the feature by its name (Ctrl+K searches screens and actions, or browse the tab that matches the category). Give it about five minutes; if you cannot find it, mark BLOCKED with "not found by name" and say where you looked.
- Expect to see: the behaviour described under "What it should do".
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/T-01-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/T-01-tablet.png`

### T-02 Separate axes and distorted scans (partial)
- Requirement: Calibration records anisotropy or blocks unsupported measurement.
- What it should do: Calibration refuses zero-length points, singular transforms and inconsistent converted distances, and records declared, inferred and manual provenance with conflict detection that is independent of candidate order and requires explicit resolution (`src/studio/calibration.ts` reconcileCalibrationCandidates). Remaining: anisotropic separately scaled axes are not represented, so distorted scans are refused rather than m
- Reach it: NO click path and NO proof file are recorded for this older row. Look for the feature by its name (Ctrl+K searches screens and actions, or browse the tab that matches the category). Give it about five minutes; if you cannot find it, mark BLOCKED with "not found by name" and say where you looked.
- Expect to see: the behaviour described under "What it should do".
- Known limits (not a failure): anisotropic separately scaled axes are not represented, so distorted scans are refused rather than measured. [section 04]
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/T-02-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/T-02-tablet.png`

### T-03 Lengths, perimeters and counts (verified)
- Requirement: Totals match independently measured fixture values.
- What it should do: The earlier remaining boundary (totals not reconciled against an independently measured fixture across a whole sheet set) is closed. A deterministic three-sheet synthetic PDF with its own printed scale bar on each sheet (10 m, 10 m and 20 m for 400 pt) was calibrated sheet by sheet with real mouse clicks at desktop 1280x800 and tablet 834x1112; each calibration equalled the fixture's own metres per point exactly.
- Reach it: Drawings > Open drawing (a PDF with a printed scale), Takeoff > Measure: type the bar length, Pick two points, Lock scale; then Run, Area and Marker, Add item, and pick each measurement's item
- Expect to see: Per-item totals by sheet and the downloaded summary CSV, equal to what was drawn; areas show two decimals
- Proof file: `proof/growth/2026-10-22-t03-sheet-set-totals/steps/T-03.md`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/T-03-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/T-03-tablet.png`

### T-04 Areas, holes and net deductions (verified)
- Requirement: Openings subtract once and self-intersections are rejected.
- What it should do: The earlier remaining boundary (net deduction proven in the design model, not for user-drawn takeoff polygons with holes on a source sheet) is closed: the review found the source-area engine already refused invalid holes but a user could not draw one, so "Add deduction (opening)" was built (`sourceAreaChanges.ts` `hole` and `remove-hole`; `store.ts` `beginAreaDeduction`; `SourceAreaEditor.tsx`), with tests that fail 
- Reach it: Takeoff > Measure: Area, trace a room, classify it as a room area, then "Add deduction (opening)" and draw inside it
- Expect to see: The net area drops by each opening once; an opening that overlaps another, crosses the edge or lies outside is refused with its reason
- Proof file: `proof/growth/2026-10-22-t04-area-deductions/steps/T-04.md`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/T-04-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/T-04-tablet.png`

### T-05 Volumes, slopes and elevations (partial)
- Requirement: 3D quantity basis distinguishes projected from actual surface.
- What it should do: Volume carries an explicit basis: the area-depth method names its calibration and every depth evidence id, and results are re-verified against their operands and job revision so a stale snapshot is refused (`src/studio/construction/quantity.ts`). Remaining: projected versus actual sloped surface area is not distinguished, which is the substance of this row. [section 04]
- Reach it: NO click path and NO proof file are recorded for this older row. Look for the feature by its name (Ctrl+K searches screens and actions, or browse the tab that matches the category). Give it about five minutes; if you cannot find it, mark BLOCKED with "not found by name" and say where you looked.
- Expect to see: the behaviour described under "What it should do".
- Known limits (not a failure): projected versus actual sloped surface area is not distinguished, which is the substance of this row. [section 04]
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/T-05-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/T-05-tablet.png`

### T-07 Assembly breakdowns (verified)
- Requirement: Element quantity decomposes into explicit materials and assumptions.
- What it should do: The earlier remaining boundary (assumptions recorded per material rather than presented as a reviewable assembly breakdown) is closed: the Materials & cost tab now has an Assembly breakdown listing each wall, slab and roof with its material lines, their thickness, net and order area, volume, density, weight, waste and rate source, an Assumptions list on every line and a separate Unresolved list that states what is mi
- Reach it: Design > Architectural workspace > Load demonstration > Materials & cost, scroll to "Assembly breakdown"
- Expect to see: Every wall, slab and roof with its material lines, the assumptions behind each quantity and an Unresolved list for what is missing
- Proof file: `proof/growth/2026-10-22-t07-assembly-breakdown/steps/T-07.md`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/T-07-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/T-07-tablet.png`

### T-08 Duplicate detection and exclusions (partial)
- Requirement: Overlapping takeoffs are reviewable before totaling.
- What it should do: Source-bound run and sketch length lines on the same verified project, drawing revision, sheet, and takeoff item are checked for positive-length collinear overlap. Implicated quantities stay out of totals until an operator includes both as distinct or explicitly excludes one as a duplicate; decisions bind to the source hash, geometry fingerprints, assignment and scope, and edits invalidate the current decision.
- Reach it: Takeoff > Measure: Marker, place two markers a pixel apart, Add item (count) and assign both
- Expect to see: "Overlap and duplicate review" above the items table: Both are distinct, or Exclude either; the total is withheld until you decide
- Known limits (not a failure): area duplicate review, cross-view reconciliation and broader duplicate patterns are not covered, so this row remains partial and unchecked. [section 04]
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/T-08-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/T-08-tablet.png`

### T-09 Revision quantity comparison (verified)
- Requirement: Additions, removals and changed quantities reconcile prior issue.
- What it should do: The source drawing register compares reviewed, assigned takeoff totals for an explicitly linked prior and current issue, after re-reading and SHA-256 checking both project-scoped source files. Each issue requires a fresh review of every named takeoff item, including explicit zeroes; missing, stale, ambiguous, foreign or incompatible evidence blocks the comparison.
- Reach it: NO click path and NO proof file are recorded for this older row. Look for the feature by its name (Ctrl+K searches screens and actions, or browse the tab that matches the category). Give it about five minutes; if you cannot find it, mark BLOCKED with "not found by name" and say where you looked.
- Expect to see: the behaviour described under "What it should do".
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/T-09-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/T-09-tablet.png`

### T-10 Measurement source links (verified)
- Requirement: Each quantity opens the exact source page, focuses its region, visibly highlights the linked geometry, and confirms the current source revision.
- What it should do: The existing resolver fails closed on project/document/hash/page/entity mismatch, re-resolves at click time, and exposes no source filename or checksum. A fresh isolated browser project with a generated three-page PDF clicked all six supported links (run, gate, area, perimeter, sketch, marker): each opened its expected page, selected the linked entity, returned a new `focused` result and showed the current-revision s
- Reach it: NO click path and NO proof file are recorded for this older row. Look for the feature by its name (Ctrl+K searches screens and actions, or browse the tab that matches the category). Give it about five minutes; if you cannot find it, mark BLOCKED with "not found by name" and say where you looked.
- Expect to see: the behaviour described under "What it should do".
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/T-10-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/T-10-tablet.png`

### T-11 Stock lengths, packs and wastage (verified)
- Requirement: Purchased quantities remain distinct from net measured demand.
- What it should do: The earlier remaining boundary (stock lengths and pack sizes not modelled; waste said to be unavailable on source-sheet takeoffs) is closed: every source takeoff item already carried a waste percentage and an order quantity, and an item can now also carry a stock length or pack size so that net quantity, order quantity (net plus waste) and purchased quantity (whole packs, rounded up) are three separate figures, with 
- Reach it: Takeoff > Measure: the Add item row has "Stock length / pack (optional)"; each item row has its own pack field next to the waste %
- Expect to see: A line such as "Buy 7 x 6.00 m = 42.00 m (3.50 m left over)" under the order quantity, and four more columns in both CSVs
- Proof file: `proof/growth/2026-10-22-t11-stock-lengths-packs/steps/T-11.md`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/T-11-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/T-11-tablet.png`

### T-12 Manual, model and AI quantity provenance (verified)
- Requirement: User can distinguish and review each quantity origin.
- What it should do: Provenance was already enforced for calibration candidates (method, evidence, document ID, source SHA-256), assistant measurements carry tool receipts, and takeoff measurements show Manual, AI assistant, Mixed or Not recorded origins. The earlier remaining boundary (model-derived quantity origins unavailable) is closed: every line of the design Assembly breakdown now states "Model-derived from authored geometry, desi
- Reach it: Design > Architectural workspace > Materials & cost > Assembly breakdown; "Sync to project material register" at the top of that tab
- Expect to see: "Origin: Model-derived from authored geometry, design revision N" and a register status on every line (not synced, out of date, review pending, reviewed); Refresh register status
- Proof file: `proof/growth/2026-10-22-t12-model-origin/steps/T-12.md`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/T-12-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/T-12-tablet.png`

### T-13 Reconciliation and audit exports (verified)
- Requirement: Summary totals reproduce detailed rows with units and rounding.
- What it should do: Money totals are summed in integer minor units grouped by currency, tax basis and decimal places, and CSV export escapes formula-leading cells (`src/studio/pricing/priceBooks.ts`). The takeoff evidence CSV includes item-sheet/item totals and measurement details, retains full precision in detail rows, and declares 0.001 rounding on aggregate rows.
- Reach it: NO click path and NO proof file are recorded for this older row. Look for the feature by its name (Ctrl+K searches screens and actions, or browse the tab that matches the category). Give it about five minutes; if you cannot find it, mark BLOCKED with "not found by name" and say where you looked.
- Expect to see: the behaviour described under "What it should do".
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/T-13-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/T-13-tablet.png`

## Category U: Usability, performance and everyday flexibility (10 rows)

### U-01 Role-specific workspace presets (partial)
- Requirement: Architect and estimator get useful tools without separate data copies.
- What it should do: Settings > Layout now starts with 'Where the app opens': Everyone, Architect and Estimator, each with a sentence saying what it does. Everyone opens on Drawings as before, Architect opens on Design > Sketch & redesign, and Estimator opens on Estimate > Costs & pricing.
- Reach it: Settings > Layout > "Where the app opens": Everyone, Architect, Estimator (3 clicks), then reload
- Expect to see: The app opens on Drawings, Design > Sketch & redesign, or Estimate > Costs & pricing; nothing is hidden and the project is the same
- Known limits (not a failure): Partial, as the register said: there are no accounts, so a role cannot belong to a person; this preset belongs to the browser profile and is shared by anyone using it. A preset only chooses the opening screen. It does not change which tools, panels or commands are shown, so an architect and an estimator see the same app; I chose not to hide anything because the main complaint i
- Proof file: `proof/growth/2026-10-22-u01-role-presets/steps/U-01.md`
- What the finished screen looks like (existing captures to compare with): `proof/growth/2026-10-22-u01-role-presets/runs/desktop-1280x800/01-role-preset-architect.png`, `proof/growth/2026-10-22-u01-role-presets/runs/desktop-1280x800/02-opens-on-design.png`, `proof/growth/2026-10-22-u01-role-presets/runs/desktop-1280x800/03-opens-on-estimate.png`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/U-01-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/U-01-tablet.png`

### U-02 Search, command palette and shortcuts (partial)
- Requirement: Common commands work from keyboard and show discoverable labels.
- What it should do: I added a command list. A Commands button with its shortcut (Ctrl+K) sits in the header, and Ctrl+K or Cmd+K opens the list from anywhere, including while typing in a field.
- Reach it: Press Ctrl+K on any screen, or the Commands button in the header (1 click). Type price, scale or export; Enter goes there. Choose "Show keyboard shortcuts" for the keys
- Expect to see: A searchable list of screens and actions, and a list of the keys the studio answers to
- Known limits (not a failure): Partial: the list finds screens and three actions, not project content (a price book, a takeoff item, a rate) and not individual sections of a long screen; the section jump lists remain where they were. The single-letter drawing keys and 1 to 9 still do nothing while focus is in a text field, as before; only Ctrl+K works there. No production, native or customer-data claim. [sec
- Proof file: `proof/growth/2026-10-22-u02-command-palette/steps/U-02.md`
- What the finished screen looks like (existing captures to compare with): `proof/growth/2026-10-22-u02-command-palette/runs/desktop-1280x800/01-command-list-open.png`, `proof/growth/2026-10-22-u02-command-palette/runs/desktop-1280x800/02-typed-price.png`, `proof/growth/2026-10-22-u02-command-palette/runs/desktop-1280x800/03-no-match.png`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/U-02-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/U-02-tablet.png`

### U-03 Resizable panels and saved layouts (partial)
- Requirement: Layout restores on the user's monitor without hiding actions.
- What it should do: I found and fixed a real defect with that case. A layout saved at 1920 px wide with the widest rails the Settings drawer allows (left 440, right 600) was restored unchanged at 1280 px, which left a 240 px drawing column: the measure tool buttons wrapped into a tower and the plan preview and its toolbar were clipped.
- Reach it: Settings > Layout, set the left and right menu width sliders to their maximum on a large screen, then open the app on a smaller one (about 4 clicks)
- Expect to see: The drawing column keeps at least 560 px; the wide layout returns on the large screen
- Known limits (not a failure): Partial: a second physical monitor, moving a window between monitors and a device with a different pixel ratio were not tested; the smaller-viewport restore is the stand-in and is not the same as a real multi-monitor run. Layouts are stored per browser profile on the device; there is no per-account or cross-device saved layout. Earlier assessment (partial, 2026-09-10): Panels r
- Proof file: `proof/growth/2026-10-22-u03-saved-layout-on-smaller-screen/steps/U-03.md`
- What the finished screen looks like (existing captures to compare with): `proof/growth/2026-10-22-u03-saved-layout-on-smaller-screen/runs/desktop-1280x800/01-wide-layout-restored-on-this-screen.png`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/U-03-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/U-03-tablet.png`

### U-04 Large plan/model navigation (partial)
- Requirement: Representative heavy fixture meets recorded load and interaction budget.
- What it should do: This is a proof-only row: no application code changed. I made a deterministic synthetic 13-page vector drawing set (about 1 MB: 3,200 line segments, two rectangles and a 1,000-point scale bar on every page; fixtures/make-heavy-pdf.mjs writes it and its SHA-256 is recorded).
- Reach it: Drawings > Open drawing, a 13-page PDF (proof/growth/2026-10-22-u04-heavy-plan-budget/fixtures/synthetic-heavy-13-page.pdf); Takeoff > Measure, Next Page
- Expect to see: Pages change in about half a second; the budget and the measured times are in the harness result
- Known limits (not a failure): Partial: the budget is mine and is recorded, not agreed with anyone, and the machine is a fast one; the numbers are for this fixture on this machine in headless Chromium and say nothing about a laptop or a tablet. They are several times looser than the measured values on purpose, so a slower machine does not fail the run by noise. The fixture is a synthetic vector set, not a re
- Proof file: `proof/growth/2026-10-22-u04-heavy-plan-budget/steps/U-04.md`
- What the finished screen looks like (existing captures to compare with): `proof/growth/2026-10-22-u04-heavy-plan-budget/runs/desktop-1280x800/01-page-1-of-13.png`, `proof/growth/2026-10-22-u04-heavy-plan-budget/runs/desktop-1280x800/02-page-13-of-13.png`, `proof/growth/2026-10-22-u04-heavy-plan-budget/runs/desktop-1280x800/03-calibrated-and-measured-on-page-13.png`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/U-04-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/U-04-tablet.png`

### U-05 Accessible focus, contrast and labels (partial)
- Requirement: Core workflow is usable without pointer or color alone.
- What it should do: I scanned every screen of the core workflow (13 screens and sub-screens with a drawing open) and the first screens by keyboard. Findings: no visible control lacked an accessible name; the small text in the Design workspace (field labels, notes, the status line, the page subtitle) was between 4.26:1 and 4.42:1, just under AA, and the '2D measured plan' and '3D measured model' labels on Estimate were at 1.9:1 because t
- Reach it: Press Tab from the top of any screen (0 clicks): each stop shows a ring; Tab to a "Resize ..." bar under the top rows. Design > Architectural workspace for the darkened small text
- Expect to see: A visible ring on every stop, a 3px blue bar on a focused resize handle, readable field labels and notes
- Known limits (not a failure): Partial: keyboard focus was walked on three screens and the first 60 stops of each, not every screen to its end, and not inside the 3D viewer, the plan canvas or the Live assistant, which need pointer input to draw or orbit. The contrast scan is mine, not an audited tool: it reads computed text colours against the nearest opaque background and does not see text over images or g
- Proof file: `proof/growth/2026-10-22-u05-focus-contrast-labels/steps/U-05.md`
- What the finished screen looks like (existing captures to compare with): `proof/growth/2026-10-22-u05-focus-contrast-labels/runs/desktop-1280x800/01-keyboard-focus-takeoff.png`, `proof/growth/2026-10-22-u05-focus-contrast-labels/runs/desktop-1280x800/02-design-workspace-contrast.png`, `proof/growth/2026-10-22-u05-focus-contrast-labels/runs/desktop-1280x800/03-estimate-evidence-label.png`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/U-05-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/U-05-tablet.png`

### U-06 Touch and small-screen field use (partial)
- Requirement: Critical actions remain reachable without horizontal clipping.
- What it should do: Both viewports were run with touch enabled and every action made by tap, using Playwright's touchscreen: Open drawing (the synthetic file picker), Takeoff, a known distance, Pick two points, two touch taps on the printed scale bar, Lock scale, the Run tool, two touch taps and Finish trace (a 20.00 m run), then Estimate > Import price sheet, Review import and Save reviewed price book, ending at Library (1). On nine sc
- Reach it: Any screen on a touch device: Estimate shows the plan toolbar (Snap, Vectors, Manual) wrapped inside the side panel; Design > Architectural workspace has Live 3D, Roof and All levels checkboxes
- Expect to see: Nothing runs off the screen edge; the toggles are at least 24 px tall
- Known limits (not a failure): Partial: no phone-sized screen (the rules allow only 1280x800 and 834x1112), no real touch device, no pinch zoom, long press, rotation or on-screen keyboard behaviour; Playwright's touch emulation sends touch events but is not a finger on glass. Only nine screens were scanned and only after the touch journey; dialogs other than Settings, the 3D viewer controls and the assistant
- Proof file: `proof/growth/2026-10-22-u06-touch-no-clipping/steps/U-06.md`
- What the finished screen looks like (existing captures to compare with): `proof/growth/2026-10-22-u06-touch-no-clipping/runs/desktop-1280x800/01-measured-by-touch.png`, `proof/growth/2026-10-22-u06-touch-no-clipping/runs/desktop-1280x800/02-estimate-after-touch-import.png`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/U-06-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/U-06-tablet.png`

### U-08 Progress, cancellation and background jobs (partial)
- Requirement: Long operation shows honest status and can be stopped.
- What it should do: Survey: operations with an abort path in the app are the Live assistant (Stop), AI layout (Cancel), AI material review (Cancel), CAD conversion (Cancel CAD) and the server-side research and tracing calls. In a code search I found no progress text or Cancel for drawing import, price sheet import or PDF export, and I did not test those by running them.
- Reach it: Design > Architectural workspace > AI layout > Generate AI proposal, then Cancel (about 4 clicks); or the Live assistant, send a message, then the Stop button
- Expect to see: "AI layout cancelled. Your design is unchanged." and Generate is available again; a late answer changes nothing
- Known limits (not a failure): Partial: the register's boundary stands. A code search found no progress indicator or Cancel for drawing import, price sheet import, PDF and CSV export or the production build (not exercised here), and I did not add one; this row proves the operations that already can be stopped. AI material review and CAD conversion have the same Cancel pattern and their own cancelled wording 
- Proof file: `proof/growth/2026-10-22-u08-cancel-and-progress/steps/U-08.md`
- What the finished screen looks like (existing captures to compare with): `proof/growth/2026-10-22-u08-cancel-and-progress/runs/desktop-1280x800/01-ai-layout-working.png`, `proof/growth/2026-10-22-u08-cancel-and-progress/runs/desktop-1280x800/02-ai-layout-cancelled.png`, `proof/growth/2026-10-22-u08-cancel-and-progress/runs/desktop-1280x800/03-assistant-working.png`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/U-08-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/U-08-tablet.png`

### U-09 Useful validation and empty states (partial)
- Requirement: User can recover from invalid input without losing edits.
- What it should do: I walked the forms where a person types several values and one of them can be wrong, and found one real defect: on Takeoff > Measure, the Add item form cleared the typed item name and pack size even when the add was refused, so a pack size of 0 lost the name (the store refused it with 'A stock length or pack size must be greater than 0.' and the form emptied anyway). The panel now reports whether the store accepted t
- Reach it: Takeoff > Measure > Takeoff items: type a name, put 0 in Stock length / pack, Add item (3 clicks). Also Estimate > Costs & pricing > Import price sheet with a tax of -5, and the priced-line quantity box
- Expect to see: A plain message next to the form, and everything you typed still in place so you can fix just the bad value
- Known limits (not a failure): Partial: three forms and six empty screens were proven, not every input in the app. Other forms (Settings fields, the calibration known distance, cost control, preliminaries, scenarios) were not walked here. On Takeoff > Measure, typing a non-number or a negative in the Known distance box only disables Lock scale and shows the general 'set the scale' guidance; it does not name 
- Proof file: `proof/growth/2026-10-22-u09-validation-empty-states/steps/U-09.md`
- What the finished screen looks like (existing captures to compare with): `proof/growth/2026-10-22-u09-validation-empty-states/runs/desktop-1280x800/empty-takeoff.png`, `proof/growth/2026-10-22-u09-validation-empty-states/runs/desktop-1280x800/empty-estimate.png`, `proof/growth/2026-10-22-u09-validation-empty-states/runs/desktop-1280x800/price-book-invalid-tax.png`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/U-09-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/U-09-tablet.png`

### U-11 Per-user preferences and units (partial)
- Requirement: Preference changes do not reinterpret existing geometry.
- What it should do: This is a proof-only row: no code changed. In the browser at both viewports I opened a synthetic drawing, calibrated it with real clicks (a 100-unit bar entered as 10 m, so 0.1 m per unit) and traced a run with real pointer events (20.00 m).
- Reach it: Settings > Appearance (Charcoal), Layout, Measurement toggles after measuring a run (about 6 clicks)
- Expect to see: The measured run and the scale are unchanged, also after a reload
- Known limits (not a failure): Partial, as the register said: there is no per-user unit choice to test against. Units are fixed (metres for takeoff, millimetres in the architectural workspace), so this proves display and layout preferences leave geometry alone, not that a future unit preference would. Preferences are stored on the device for the browser profile; there is no per-account storage, so 'per-user'
- Proof file: `proof/growth/2026-10-22-u11-preferences-keep-geometry/steps/U-11.md`
- What the finished screen looks like (existing captures to compare with): `proof/growth/2026-10-22-u11-preferences-keep-geometry/runs/desktop-1280x800/01-measured-before-preferences.png`, `proof/growth/2026-10-22-u11-preferences-keep-geometry/runs/desktop-1280x800/02-preferences-changed.png`, `proof/growth/2026-10-22-u11-preferences-keep-geometry/runs/desktop-1280x800/03-after-reload.png`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/U-11-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/U-11-tablet.png`

### U-13 Onboarding and sample isolation (partial)
- Requirement: Sample work cannot be mistaken for the user's source project.
- What it should do: The register said onboarding had no dedicated flow. A project with no drawing now opens on Drawings with a Getting started card under the Open a drawing block: 'This project starts empty.
- Reach it: Open the app on a new project (0 clicks: Drawings is first). Or Project > New > Save and start new project
- Expect to see: The "How a job goes in X-Ray" card under Open a drawing: the project starts empty, nothing is an example, five steps with Go there buttons. It disappears once a drawing is open
- Known limits (not a failure): Partial: onboarding is a static card, not a guided tour, and it shows whenever a project has no drawing rather than only on a person's first visit; there is no dismiss or remember-me. The isolation proof covers the six main screens of an empty project and the Project > New route. Other ways to switch project (open from the library, restore a backup) and a second-tab race keep t
- Proof file: `proof/growth/2026-10-22-u13-onboarding-sample-isolation/steps/U-13.md`
- What the finished screen looks like (existing captures to compare with): `proof/growth/2026-10-22-u13-onboarding-sample-isolation/runs/desktop-1280x800/01-new-project-getting-started.png`, `proof/growth/2026-10-22-u13-onboarding-sample-isolation/runs/desktop-1280x800/02-getting-started-steps.png`, `proof/growth/2026-10-22-u13-onboarding-sample-isolation/runs/desktop-1280x800/03-go-there-lands-on-estimate.png`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/U-13-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/U-13-tablet.png`

## Category V: Versioning, collaboration and staff handoff (3 rows)

### V-01 Named project versions (partial)
- Requirement: Saved milestone reopens exact drawing, sources and commercial state.
- What it should do: Project and design revisions increment only on a real structural change, a no-op keeps the revision, and stale writes are refused against the last loaded bytes (`src/studio/architect/model.ts` revise; `architect.test.ts`). Remaining: there is no browsable version history to restore from. [section 04]
- Reach it: NO click path and NO proof file are recorded for this older row. Look for the feature by its name (Ctrl+K searches screens and actions, or browse the tab that matches the category). Give it about five minutes; if you cannot find it, mark BLOCKED with "not found by name" and say where you looked.
- Expect to see: the behaviour described under "What it should do".
- Known limits (not a failure): there is no browsable version history to restore from. [section 04]
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/V-01-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/V-01-tablet.png`

### V-03 Staff handoff package (partial)
- Requirement: Fresh recipient profile restores complete reviewed project context.
- What it should do: A transferred v2 package now restores source-linked saved work into a fresh isolated browser context, with a recovery copy and protected original insertion. Code: src/studio/workspaceRestoreStorage.ts.
- Reach it: NO click path and NO proof file are recorded for this older row. Look for the feature by its name (Ctrl+K searches screens and actions, or browse the tab that matches the category). Give it about five minutes; if you cannot find it, mark BLOCKED with "not found by name" and say where you looked.
- Expect to see: the behaviour described under "What it should do".
- Known limits (not a failure): full reviewed-context fixture coverage, explicitly excluded assistant/runtime context and actual named-recipient acceptance; no external delivery was performed. [section 04]
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/V-03-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/V-03-tablet.png`

### V-10 Checkout/reservation and live collaboration (partial)
- Requirement: Concurrent edits resolve without silent last-writer loss.
- What it should do: Concurrent editing is handled by refusal rather than merging: a stale writer is blocked, another window marks the workspace stale and pauses silent autosave, and a reload recovers the newer revision (`src/studio/store.ts`, `persistence.ts`; SC-02). Remaining: there is no checkout, reservation or live collaboration, and the native two-window case is not drivable through the test harness. [section 04]
- Reach it: NO click path and NO proof file are recorded for this older row. Look for the feature by its name (Ctrl+K searches screens and actions, or browse the tab that matches the category). Give it about five minutes; if you cannot find it, mark BLOCKED with "not found by name" and say where you looked.
- Expect to see: the behaviour described under "What it should do".
- Known limits (not a failure): there is no checkout, reservation or live collaboration, and the native two-window case is not drivable through the test harness. [section 04]
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/V-10-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/V-10-tablet.png`

## Category X: Extensibility, automation and AI assistance (9 rows)

### X-02 Versioned data schema (verified)
- Requirement: Unsupported schema is rejected with original bytes preserved.
- What it should do: An unsupported project schema version fails closed with a stated expected version and returns the original stored bytes untouched, while a supported legacy version migrates forward. The refusal path is unit-tested: `src/studio/persistence.test.ts` asserts the refused job is null, the error names version 99 and expected 2, and both the reported raw text and the stored bytes remain unchanged; `src/studio/persistence.ts
- Reach it: NO click path and NO proof file are recorded for this older row. Look for the feature by its name (Ctrl+K searches screens and actions, or browse the tab that matches the category). Give it about five minutes; if you cannot find it, mark BLOCKED with "not found by name" and say where you looked.
- Expect to see: the behaviour described under "What it should do".
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/X-02-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/X-02-tablet.png`

### X-06 AI extraction from source plans (verified)
- Requirement: Suggested object retains exact source region and uncertainty.
- What it should do: A fresh row review found the register's stated boundary was out of date. It said extraction from a source plan retained neither an exact source region nor an uncertainty value; it was written against the architect layout proposals.
- Reach it: Takeoff > Quantities & components > Project material takeoff, above the Materials / AI review tabs, until a PDF is registered
- Expect to see: "AI review needs a PDF registered under Source documents: open a drawing, then Register active drawing."
- Proof file: `proof/growth/2026-10-22-x06-source-region-uncertainty/steps/X-06.md`
- What the finished screen looks like (existing captures to compare with): `proof/growth/2026-10-22-x06-source-region-uncertainty/runs/desktop-1280x800/01-proposals-keep-quote-and-uncertainty.png`, `proof/growth/2026-10-22-x06-source-region-uncertainty/runs/desktop-1280x800/02-region-1-on-the-source-page.png`, `proof/growth/2026-10-22-x06-source-region-uncertainty/runs/desktop-1280x800/03-region-2-on-the-source-page.png`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/X-06-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/X-06-tablet.png`

### X-07 AI layout/design proposals (partial)
- Requirement: Proposal is separately reviewable before modifying authored design.
- What it should do: The register's boundary was that there was no side-by-side proposal preview before acceptance. The AI layout review pane previewed only the proposal; it now draws the current design for the selected level beside the proposal, on the same extents and captioned 'Current design, unchanged', so the two compare directly before Apply.
- Reach it: Design > Architectural workspace > AI layout (3 clicks), then Generate AI proposal
- Expect to see: "Review before applying": your current level and the proposal side by side, the assumptions, and Apply or Discard. Nothing changes until Apply
- Known limits (not a failure): Partial: this covers the AI layout proposals. An edit the Live assistant proposes is reviewed through the permission prompt, which names it in plain words (X-12), but it has no geometry preview. The comparison is two drawings side by side, not an overlay or a diff of changed elements. Earlier assessment (partial, 2026-09-10): Proposals cannot silently modify the authored design
- Proof file: `proof/growth/2026-10-22-x07-layout-proposal-review/steps/X-07.md`
- What the finished screen looks like (existing captures to compare with): `proof/growth/2026-10-22-x07-layout-proposal-review/runs/desktop-1280x800/01-proposal-previewed-design-unchanged.png`, `proof/growth/2026-10-22-x07-layout-proposal-review/runs/desktop-1280x800/02-after-apply-the-level-holds-the-proposal.png`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/X-07-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/X-07-tablet.png`

### X-08 Voice and natural-language actions (verified)
- Requirement: Intended edit is understandable and reversible.
- What it should do: The register's only boundary was that voice input does not conduct an autonomous conversation. That is the design, not a gap: speech is turned into words in the composer for the person to review, and nothing is sent or changed until they send it.
- Reach it: Live assistant > Assistant settings > Go to: Voice > Speak instructions, then Stop recording
- Expect to see: Your words appear in the message box for you to read; nothing is sent until you press send. An edit is described in plain words and undone with Undo
- Proof file: `proof/growth/2026-10-22-x08-understandable-reversible/steps/X-08.md`
- What the finished screen looks like (existing captures to compare with): `proof/growth/2026-10-22-x08-understandable-reversible/runs/desktop-1280x800/00-speech-is-words-to-review.png`, `proof/growth/2026-10-22-x08-understandable-reversible/runs/desktop-1280x800/01-plain-receipt-after-the-edit.png`, `proof/growth/2026-10-22-x08-understandable-reversible/runs/desktop-1280x800/02-assistant-undo-in-words.png`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/X-08-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/X-08-tablet.png`

### X-10 Tool permission and secret boundaries (partial)
- Requirement: AI cannot reveal keys or issue unapproved external mutations.
- What it should do: The register's boundary was that no adversarial attempt to extract a key had been executed. A fresh review found a real hole: the assistant routes refused a reply that carried the key in its plain form only, and a MiniMax error status message from the upstream was returned to the browser verbatim, so a hostile or compromised upstream, which is the only party handed the key, could hand it back as a URL-encoded or base
- Reach it: Nothing to open: it is protection. If a provider reply contains a key the assistant says the response failed validation, and a provider error shows with the key replaced by [redacted]
- Expect to see: The refusal message in the chat
- Known limits (not a failure): Partial: the 'model' is a deterministic stand-in provider, not a live model, so nothing here shows how a real model behaves; it shows that nothing a provider returns can carry a key to the browser in the spellings checked. Only the common spellings are detected (plain, URL-encoded, base64, JSON-escaped, reversed, case-changed). A hostile upstream that splits, hashes or otherwis
- Proof file: `proof/growth/2026-10-22-x10-secret-boundary/steps/X-10.md`
- What the finished screen looks like (existing captures to compare with): `proof/growth/2026-10-22-x10-secret-boundary/runs/desktop-1280x800/01-echo-text-refused.png`, `proof/growth/2026-10-22-x10-secret-boundary/runs/desktop-1280x800/02-echo-status-redacted.png`, `proof/growth/2026-10-22-x10-secret-boundary/runs/desktop-1280x800/03-after-all-attacks.png`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/X-10-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/X-10-tablet.png`

### X-11 Usage limits and cost reporting (partial)
- Requirement: Provider usage is capped and reported per operation.
- What it should do: The register's two boundaries were that per-operation monetary cost was not reported and that the figures were a client estimate. Each assistant task already kept the tokens the provider reported for its responses; they are now shown on the task record and in the task history as 'N tokens reported by the provider'.
- Reach it: Live assistant > Assistant settings (the sliders icon) > Go to: Cost reporting; then send a message and open Work packet
- Expect to see: Type a currency, a price per million tokens and its source; each task then shows "N tokens reported by the provider, AUD x at your rate". With no rate it shows tokens only
- Known limits (not a failure): Partial: the cap and the context meter are still a client-side estimate of tokens, not provider-reported usage; only the per-response totals the provider reports are exact. The provider reports one total per response, so cost uses a single blended rate per million tokens; it does not separate input and output prices. Earlier assessment (partial, 2026-09-10): Usage is estimated 
- Proof file: `proof/growth/2026-10-22-x11-usage-cost/steps/X-11.md`
- What the finished screen looks like (existing captures to compare with): `proof/growth/2026-10-22-x11-usage-cost/runs/desktop-1280x800/01-tokens-without-a-rate.png`, `proof/growth/2026-10-22-x11-usage-cost/runs/desktop-1280x800/02-cost-rate-entered.png`, `proof/growth/2026-10-22-x11-usage-cost/runs/desktop-1280x800/03a-history-cost-operation-a.png`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/X-11-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/X-11-tablet.png`

### X-12 Human review and rejection (partial)
- Requirement: Rejected proposal leaves authoritative design unchanged.
- What it should do: Fresh review in the live development browser found that a person could not actually reject: at 1280x800 the Sketch inspector left the docked assistant as a 268x210 panel, so the Allow once, Allow for this chat and Deny buttons of the Draw design elements prompt sat below the viewport (y 833, 883 and 933 in an 800px window) and the composer was unreachable too; on the tablet floating panel the top-right resize box cov
- Reach it: Live assistant, ask it to draw something, then answer the prompt "The assistant wants to: Draw design elements". Deny, Escape and closing the panel all decline
- Expect to see: Allow once, Allow for this chat and Deny, always fully on screen; a declined request changes nothing
- Known limits (not a failure): Partial: rejecting a change that has already been applied still relies on undo rather than a proposal queue. This proof covers declining a proposal before it is applied. The model is a deterministic provider fixture, not a live model: it proves the app's review and rejection path, not any model's behaviour. Earlier assessment (partial, 2026-09-10): A denied permission prompt le
- Proof file: `proof/growth/2026-10-22-x12-permission-reachability/steps/X-12.md`
- What the finished screen looks like (existing captures to compare with): `proof/growth/2026-10-22-x12-permission-reachability/runs/desktop-1280x800/01-first-prompt-reachable.png`, `proof/growth/2026-10-22-x12-permission-reachability/runs/desktop-1280x800/02-draw-prompt-reachable.png`, `proof/growth/2026-10-22-x12-permission-reachability/runs/desktop-1280x800/03-keyboard-focus-in-prompt.png`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/X-12-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/X-12-tablet.png`

### X-13 Automation provenance (verified)
- Requirement: Prompt/input version, tool and accepted changes are traceable.
- What it should do: The register's boundary was that the prompt or manual version in force was not recorded alongside the accepted changes. The task record now carries the SHA-256 and size of the exact operating manual text the model was given, the work-packet policy, the workflow contract version and the provider, captured when the task starts, and the same manual hash is written into the intake event and into every tool intent and too
- Reach it: Live assistant > send any message > "Work packet" (the line under the header)
- Expect to see: "Instructions in force: operating manual (hash), policy, workflow, provider", and Export task record for the full journal
- Proof file: `proof/growth/2026-10-22-x13-automation-provenance/steps/X-13.md`
- What the finished screen looks like (existing captures to compare with): `proof/growth/2026-10-22-x13-automation-provenance/runs/desktop-1280x800/01-instructions-in-force-on-the-task-record.png`, `proof/growth/2026-10-22-x13-automation-provenance/runs/desktop-1280x800/02-after-export.png`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/X-13-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/X-13-tablet.png`

### X-14 Integration health and retries (partial)
- Requirement: Unavailable service is visible and retry does not duplicate work.
- What it should do: A fresh review through the browser found a real way for a retry to duplicate work. The duplicate-call guard only knew the call IDs inside the request it was about to send, but the provider request carries just a short summary of earlier messages, so the call IDs of an earlier exchange were never in it.
- Reach it: Live assistant > Assistant settings > Go to: Provider connection > Refresh connection
- Expect to see: "AI provider": the provider and model when it is up, "Provider status is unavailable" when it is not; a failed request shows in the chat and a retry cannot repeat an edit that already happened
- Known limits (not a failure): Partial: there is still no automatic retry policy. Recovery is a person re-sending or refreshing the connection; the proof is that a failure is visible, makes one request and a manual retry cannot replay an executed call. The guard is by call identity. A provider that repeats the same action under a new call ID is not detected by it; such an edit still needs a current design re
- Proof file: `proof/growth/2026-10-22-x14-integration-health/steps/X-14.md`
- What the finished screen looks like (existing captures to compare with): `proof/growth/2026-10-22-x14-integration-health/runs/desktop-1280x800/01-provider-down-is-visible.png`, `proof/growth/2026-10-22-x14-integration-health/runs/desktop-1280x800/02-refresh-recovers.png`, `proof/growth/2026-10-22-x14-integration-health/runs/desktop-1280x800/03-failed-request-is-shown.png`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/X-14-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/X-14-tablet.png`

## Category Z: Zero-loss delivery, release and business continuity (9 rows)

### Z-01 Reproducible build identity (partial)
- Requirement: Proof records commit, dirty diff and artifact hashes.
- What it should do: Release stages freeze the source, count the collected files, record executable and installer digests, inject and verify a build identity and check for source drift after quality assurance (proof/growth/2026-09-09-az5-release/pipeline.log; LATEST-VERIFIED-BUILD.md). Remaining: builds run from an uncommitted working tree, so a commit and dirty-diff record is not part of the identity. [section 06]
- Reach it: NO click path and NO proof file are recorded for this older row. Look for the feature by its name (Ctrl+K searches screens and actions, or browse the tab that matches the category). Give it about five minutes; if you cannot find it, mark BLOCKED with "not found by name" and say where you looked.
- Expect to see: the behaviour described under "What it should do".
- Known limits (not a failure): builds run from an uncommitted working tree, so a commit and dirty-diff record is not part of the identity. [section 06]
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/Z-01-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/Z-01-tablet.png`

### Z-03 Offline cold start (partial)
- Requirement: Installed app opens source and design without development services.
- What it should do: The packaged Windows application starts and completes journeys from an isolated profile without development services, including retained sheets, price books and saved views (SC-11, SC-13 native runs). Remaining: cold start is proven for the packaged executable, not for an installed application. [section 06]
- Reach it: NO click path and NO proof file are recorded for this older row. Look for the feature by its name (Ctrl+K searches screens and actions, or browse the tab that matches the category). Give it about five minutes; if you cannot find it, mark BLOCKED with "not found by name" and say where you looked.
- Expect to see: the behaviour described under "What it should do".
- Known limits (not a failure): cold start is proven for the packaged executable, not for an installed application. [section 06]
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/Z-03-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/Z-03-tablet.png`

### Z-04 Web production parity (partial)
- Requirement: Built site completes the same declared workflows as development.
- What it should do: Each release runs the same declared journeys against the built site and the native application, most recently 40 runs and 765 commands across both for build 8e14ac427997. Remaining: parity is asserted for the declared journeys only, with rendering web-only and the native refusal documented. [section 06]
- Reach it: NO click path and NO proof file are recorded for this older row. Look for the feature by its name (Ctrl+K searches screens and actions, or browse the tab that matches the category). Give it about five minutes; if you cannot find it, mark BLOCKED with "not found by name" and say where you looked.
- Expect to see: the behaviour described under "What it should do".
- Known limits (not a failure): parity is asserted for the declared journeys only, with rendering web-only and the native refusal documented. [section 06]
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/Z-04-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/Z-04-tablet.png`

### Z-07 Backup/restore disaster drill (partial)
- Requirement: Clean machine restoration proves complete recoverability.
- What it should do: The previously missing apply path now restores transferred backup data into fresh browser storage and verifies the original source SHA-256. Code: src/studio/workspaceRestoreStorage.ts.
- Reach it: NO click path and NO proof file are recorded for this older row. Look for the feature by its name (Ctrl+K searches screens and actions, or browse the tab that matches the category). Give it about five minutes; if you cannot find it, mark BLOCKED with "not found by name" and say where you looked.
- Expect to see: the behaviour described under "What it should do".
- Known limits (not a failure): clean-machine and native disaster drills with complete project context; a fresh browser context is not a clean machine. [section 06]
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/Z-07-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/Z-07-tablet.png`

### Z-08 Observability without secrets (partial)
- Requirement: Error reports omit keys, private prompts and unauthorized documents.
- What it should do: I made a hostile provider: every failure is a 500 or 502 whose body echoes a prompt sentinel, an Authorization: Bearer token, an sk- style key and an api_key=value pair, as a misbehaving upstream or proxy could. In the browser at both viewports the journey was: send an assistant message and let it fail; open Design > Architectural workspace > AI layout > Generate AI proposal and let that fail; then audit every place 
- Reach it: use the proof file's steps (no short click path is recorded).
- Expect to see: the behaviour described above.
- Known limits (not a failure): Partial: there is still no error-reporting pipeline (no telemetry, no crash reporter); this audits the error outputs that exist. Nothing here proves a future pipeline would be safe. Redaction is by shape. A credential with an unusual shape, or one that is not labelled, passes through; the server-side exact-value removal (X-10) remains the main protection and this is defence in 
- Proof file: `proof/growth/2026-10-22-z08-errors-without-secrets/steps/Z-08.md`
- What the finished screen looks like (existing captures to compare with): `proof/growth/2026-10-22-z08-errors-without-secrets/runs/desktop-1280x800/01-assistant-error-redacted.png`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/Z-08-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/Z-08-tablet.png`

### Z-09 Performance and resource limits (partial)
- Requirement: Oversized files fail safely without freezing or partial writes.
- What it should do: An earlier session wrote the harness (commit c9b74896) but never ran it. I read it, ran it, and it failed at once: it passed a 101 MiB file to the file chooser as an in-memory buffer, which Playwright refuses above 50 MB, so it never reached the app.
- Reach it: use the proof file's steps (no short click path is recorded).
- Expect to see: the behaviour described above.
- Known limits (not a failure): Partial: one oversized input (a 101 MiB PDF, 1 MiB over the limit), one malformed input (text named .pdf), and one store filled (the architectural design in localStorage). Oversized price sheets, backups, attachments, SVG or DXF files and photos were not run through the browser here. Only localStorage was exhausted. The plan binary and attachment stores (IndexedDB) were not fil
- Proof file: `proof/growth/2026-10-22-z09-resource-limits/steps/Z-09.md`
- What the finished screen looks like (existing captures to compare with): `proof/growth/2026-10-22-z09-resource-limits/runs/desktop-1280x800/01-oversized-refused.png`, `proof/growth/2026-10-22-z09-resource-limits/runs/desktop-1280x800/02-storage-full-edit-refused.png`, `proof/growth/2026-10-22-z09-resource-limits/runs/desktop-1280x800/03-after-space-freed-and-reload.png`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/Z-09-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/Z-09-tablet.png`

### Z-10 Rollback and forward compatibility (partial)
- Requirement: Failed upgrade can recover last confirmed data revision.
- What it should do: Two journeys at both viewports with real clicks. A: an older schema 1 project record is stored and the browser's storage is filled to its quota, so the upgrade cannot be written.
- Reach it: use the proof file's steps (no short click path is recorded).
- Expect to see: the behaviour described above.
- Known limits (not a failure): Partial, as the register said: there is no application version upgrade path (no installer or updater step) to test. This proves the data upgrade the app has, schema 1 to 2 of the project record, not an upgrade of the application. The last confirmed revision here is the original older record kept beside the new one; a partial write after the record was replaced, or a crash in th
- Proof file: `proof/growth/2026-10-22-z10-upgrade-rollback/steps/Z-10.md`
- What the finished screen looks like (existing captures to compare with): `proof/growth/2026-10-22-z10-upgrade-rollback/runs/desktop-1280x800/01-upgrade-failed-storage-full.png`, `proof/growth/2026-10-22-z10-upgrade-rollback/runs/desktop-1280x800/02-upgrade-recorded-reversible.png`, `proof/growth/2026-10-22-z10-upgrade-rollback/runs/desktop-1280x800/03-newer-record-preserved.png`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/Z-10-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/Z-10-tablet.png`

### Z-12 Proof expiry after changes (partial)
- Requirement: Dependency changes reopen affected completed acceptance rows.
- What it should do: I added `npm run proof:expiry` (scripts/proof-expiry.mjs). Every pricing-rows package already pins the code commit its verify.mjs checked, and every row lists the source files it depends on; the tool puts the two together.
- Reach it: use the proof file's steps (no short click path is recorded).
- Expect to see: the behaviour described above.
- Known limits (not a failure): Partial: the mechanism covers the pricing-rows package only (the rows in proof/growth/2026-10-22-az-pricing-rows/rows.mjs). Other rows verified elsewhere in the register (for example Z-13 and the older audit packages) have no machine-readable list of the files they depend on, so they cannot expire automatically. The dependency list of a row is the list of source files someone w
- Proof file: `proof/growth/2026-10-22-z12-proof-expiry/steps/Z-12.md`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/Z-12-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/Z-12-tablet.png`

### Z-13 Release notes and capability contract (verified)
- Requirement: Users see delivered limits and verified platform support.
- What it should do: The verified build record already stated what the build delivers, its digests and its known limits (LATEST-VERIFIED-BUILD.md). The earlier remaining boundary (a repository record rather than notes visible to a user inside the application) is closed: Settings has an "About this build" section that shows the verified build id, what it delivers, a platform table (Windows desktop packaged executable Verified; web app Ver
- Reach it: Settings (top right) > About this build (last section)
- Expect to see: The verified build id, what it delivers, a platform table (Windows desktop Verified; the installed application Not verified; macOS and Linux Not tested) and the known limits
- Proof file: `proof/growth/2026-10-22-z13-capability-contract/steps/Z-13.md`
- [ ] Desktop 1280x800: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/Z-13-desktop.png`
- [ ] Tablet 834x1112: PASS / FAIL / BLOCKED. Screenshot: `proof/growth/2026-10-24-chrome-checklist/screens/Z-13-tablet.png`

## Results table to copy into RESULTS.md

| Row | Desktop | Tablet | What I saw (one line) | Desktop screenshot | Tablet screenshot |
|---|---|---|---|---|---|
| (one line per row above) | | | | | |

At the end of RESULTS.md add: the date and time, the commit you tested (`git rev-parse --short HEAD`), counts of PASS, FAIL and BLOCKED, and the list of every FAIL and BLOCKED row with its reason.
