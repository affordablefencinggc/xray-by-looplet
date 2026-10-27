# Q-07 Drawing/model/quantity consistency: the second slice (2026-10-27, worker w-quality)

Branch `feature/quality-consistency` in `C:\repos\xray-engine-w-quality`, branched from `codex/automatic-live-plan-trace-20261017` at 532cc6a4.
Code commits: `3b9258e6` (the check, the panel, the tests) and `cf281d6f` (wording). Evidence is committed after them.
Nothing here is ticked and the register was not edited. Jev review is pending and no approval is claimed. Development browser only: no production, native or hardware claim.

## The named remaining boundary (from the register row)

"Quote PDFs and handover packages, backups, material takeoff and QS cost-plan packages, and assistant-made files are not logged, so they can still look current after an edit. DWG is disabled in the web build. A DXF or IFC that another tool re-saves or edits is not seen: the log knows only files this app produced."

## What I did NOT do, and why (so nobody expects it)

Logging more files means adding a `logExport` call at each export site. I did not, because each site is in a file I must not touch:
- Quote PDFs and handover packages: `src/studio/pricing/PriceBookPanel.tsx` (changing it expires about fourteen verified rows; the brief says report instead).
- The material takeoff CSV and backup: `src/studio/ProjectMaterialsPanel.tsx` is claimed on the board by `w-storage` (feature/storage-concurrent-failure-adversarial). I left it. The two calls it needs, for the chief or `w-storage` to add: after the `download(projectMaterialsCsv(value), "project-materials.csv", ...)` at about line 1091 and after the `download(JSON.stringify(projectMaterialsExport(value)...), "project-materials-backup.json", ...)` at about line 377, call `logExport(kind, value.projectId, filename, value.revision, data)` with two new export kinds whose basis is the material register revision; `ExportLogPanel` then needs the register revision (an IndexedDB read) for the status. I did not add the kinds without their call sites.
- QS cost-plan packages, project backups, assistant-made files: other owners (industry modules, storage, assistant). Not touched. This part of the boundary is NOT closed.

## What I did instead: compare the records those outputs come from, in numbers

The log marks a file out of date by a revision number. It cannot tell whether a number moved with nothing changed, or whether an output says something the model does not. `src/studio/consistency.ts` (pure) compares what saved records SAY with what the model COMPUTES, and `src/studio/ConsistencyPanel.tsx` shows it on Checks > Evidence & exports (mounted from `ExportLogPanel.tsx`, below the export list). Every finding gives both figures.
1. **Design and material register** (the material takeoff): each design quantity line against its register line, in m2.
2. **Issued drawings and the model**: the latest issued drawing set froze its geometry, so the difference to the model now is measured: elements changed, added, removed, and the quantity lines then and now, with the largest change.
3. **Issued quotes and price books** (the record every quote PDF and handover package is made from): a quote priced from revision 1 of a price book whose revision 2 now exists.

## What was wrong (measured)

- **The register sync cannot see a quantity that was typed over.** Unit test and browser: sync a design, type a different quantity into a design line in Takeoff > Quantities & components > Project material takeoff and save. `designSyncSummary` returns `{ add: 0, update: 0, retire: 0 }` and the Design screen says "Material register already matches this design revision." (capture `03-the-sync-says-it-matches.png`), because the sync tests the revision text in the line's calculation, not the number. In the run the line said 23.00 m2 while its own calculation and the design said 21.07 m2. Syncing would not correct it either (a line from the current revision is skipped). The new check names it: `Register line "Wall 1 / Brickwork" says 23.00 m2, but its own calculation records 21.07 m2 from design revision 2 and the design still computes 21.07 m2: the quantity was edited by hand after the sync. Syncing will not correct it...`
- **Recording a drawing issue moves the model revision on.** In the app the issue is recorded with a save that bumps the design revision (issue made at model revision 2, model now revision 3 with no element changed). Any check that compares revision numbers alone calls the freshly issued drawings out of date. The new check compares the frozen geometry, so that case reads "the sheets still show the model" and a real change reads as a change.
- **A model change after issue was invisible.** After a wall was made taller (Brickwork 21.07 -> 23.79 m2): "Issue "For tender" (design revision A, model revision 2, issued 2026-10-27) does not match the model any more (now revision 4). The sheets show 230.79 m2 of quantity lines; the model now has 233.50 m2: 1 element changed, 0 added, 0 removed. Largest change: "Wall 1 / Brickwork" 21.07 -> 23.79 m2 (+2.71). Issue a new drawing set before sending these sheets."

## Evidence

- Unit: `gates/unit-exportlog.log` (16/16; nine new tests in `src/studio/exportLog.test.ts`). Break-on-purpose: `gates/mutations.json`, 12 edits to `consistency.ts`, each turned at least one test red (hand-edit detection off, numbers ignored, orphan/missing/unit findings off, classified design compared, revision-only called a disagreement, issue compared by revision number only, changed elements not counted, quote revision check off).
- Browser, headless Chromium, real clicks, fresh profile per size, desktop 1280x800 and tablet 834x1112: `browser/consistency.mjs`; green result `browser/consistency.json` (PASS, 24 checks, 16 captures, 0 browser errors, source commit cf281d6f, `source.changes` empty). Panel captures are the panel element (`runs/*/0N-*.png`); `03` is the whole Design screen. I read all 16 captures: each shows the text asserted in `consistency.json`, and no text is cut at either size (on desktop the fixed Diagnostics bar touches the bottom edge of the panel in `08`, the last sentence is complete).
  1. Demonstration design, nothing synced, issued or quoted: each part says there is nothing to compare, in words.
  2. Design > Materials & cost > Sync (a real confirmation click, "9 added"): "Design revision 2 and the material register agree: 9 lines, 230.79 m2 in the design and 230.79 m2 in the register."
  3. A design line's quantity is typed over by hand in the real edit form (21.075 -> 23). The Design screen's sync says the register already matches; the check names the line with 23.00, 21.07 and 21.07.
  4. Design > Drawing sheets > Issue a drawing set (Export issue PDF records it): the drawings still show the model (revision moved on, no element changed); the register line is now reported as behind because issuing moved the revision.
  5. A wall made taller by typing 3000 into Wall height mm: the register line is behind (holds 23.00 m2 from design revision 2, design now computes 23.79 m2) and the issued drawings no longer match the model (numbers above).
  6. Sync again and issue again: the register agrees (233.50 m2 both) and the issued drawings still show the model; headline "Nothing found out of step between the saved records."
  7. An issued quote and a newer price book revision: **made with the app's own price-book and quote functions run in the page, NOT through the quote form** (the quote form is in `PriceBookPanel.tsx`, which I did not drive). With revision 1 only: "1 issued quote was priced from the latest revision of every price book it used." After a revision 2 is saved, within one 2.5 second poll of the open panel: "Quote "Q-SYN-1" (issued 2026-10-27) was priced from "Synthetic rates" revision 1; revision 2 now exists (effective 2026-10-01). Check whether the rates changed before sending the quote again."
- Red runs (expected to fail, each failed at both viewports; `runs-red-*/*/99-state-at-the-failing-check.png`, all read):
  - `browser/consistency-red-hand-edit-not-seen.json`: hand-edit detection off; the panel shows only the bare "holds 23.00 m2 and the design computes 21.07 m2".
  - `browser/consistency-red-moved-wall-not-seen.json`: changed elements not counted; after the taller wall the panel says "The latest issued drawing set still shows the model." (the false assurance the check exists to prevent).
  - `browser/consistency-red-newer-price-book-not-seen.json`: newer-revision test off; with revision 2 present the panel still says the quote used the latest revision.
- Gates: `gates/gates.txt`.

## Limits

- Not a log of more files (see above). Quote PDFs, handover packages, material takeoff files, QS cost-plan packages, backups and assistant-made files are still not listed in "Exports from this project", and a file another program re-saved is still not seen. The check covers the saved RECORDS, not files.
- The design/register comparison covers design-linked register lines (key prefix `design:<project>:`) of a design that is not classified for alteration work; a classified design is reported as not compared (its quantities need a reviewed alteration basis). The comparison tolerance is 0.005 m2 (the two decimals shown). A line that was behind AND typed over reads as behind (the check cannot tell the two apart).
- Drawings: only the latest issue is compared; the geometry compared is levels, walls, openings, slabs, roofs, lines, circles, arcs, grids, room tags and dimensions (free dimensions are not in the frozen snapshot). An issue with no frozen geometry (older records) says it cannot be measured and claims nothing.
- Quotes: only newer revisions of the price books a quote used are compared. A quote is not compared with the material register it was priced from (that register's commit revision lives in the BOM store, not in the saved records read here).
- The panel re-reads the saved records every 2.5 seconds; the register is read from IndexedDB, and an unreadable register is reported as not compared.

## OWNER-QUESTION (default applied: left as is)

Should the material register sync overwrite a design line that was typed over by hand, and should the Design screen stop saying "Material register already matches this design revision." when a number differs? Today it never overwrites a line from the current revision and says it matches. Default applied: no change to `materialBridge.ts` (it is design-quantity code outside this slice and a behaviour change); the new check names the line instead.

## Proposed register wording (the chief decides)

Q-07, state stays **partial**. Add to the description: "Checks > Evidence & exports now also has a Drawing, model and quantity check that compares saved records in numbers: each design quantity line against its material register line (a quantity typed over by hand at the current revision, which the register sync reports as matching, is named with all three figures), the latest issued drawing set against the model as it is now (frozen geometry: elements changed, added, removed, quantity lines then and now), and issued quotes against newer revisions of the price books they used. A revision that moves with nothing changed is a note, not a disagreement." Code commits `3b9258e6`, `cf281d6f`; proof `proof/growth/2026-10-27-quality-consistency/README.md`. Replace the Remaining text with: "Partial: quote PDFs and handover packages, backups, material takeoff files, QS cost-plan packages and assistant-made files are still not listed in the export log (their export sites are in files owned elsewhere; for the material takeoff the two calls needed are named in the proof README), so as files they can still look current after an edit; the new check covers the saved records they come from, not the files. A DXF or IFC re-saved by another tool is not seen. DWG is disabled in the web build."
