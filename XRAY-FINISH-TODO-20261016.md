# X-Ray: everything required to finish the tasks set so far

Written 2026-10-16 from the session record and the state of the three repos.
Effort: S = under half a day, M = one to two days, L = several days. Estimates, not commitments.
"Recovery" = `xray-recovery` (the full studio, source of truth). "Old repo" = `C:\repos\xray-engine`
(slimmer, superseded). Feature branch = `claude/dxf-view-hookup` @ `75041abe`.

## 0. Where things stand

| Task you set | Status |
|---|---|
| Take over from Gemini and finish its work | Done in the old repo (3 commits). Remaining items in section 1. |
| Check nothing is missing vs Bluebeam / Revit | Audit done (`XRAY-GAP-AUDIT-20261015.md`). Build-out is section 4. |
| Convert documents to PDF | DXF done end to end on the web host. Everything else is section 3. |
| Show it off | Done. |
| Put the work in the correct repo and merge into latest | Engine port merged. Feature branch not yet merged (section 1). |
| Commit everything and verify | Done and verified (2,225 recovery tests, 0 fail; build; python; rust; browser). |

## 1. Landing what already exists (blockers for everything else)

| # | Item | Needed | Effort |
|---|---|---|---|
| 1.1 | Merge `claude/dxf-view-hookup` into `codex/takeover-wardoo-plan-trace` | Other agent commits their `src/studio/store.ts` and `scripts/src-test-files.json` first (they are the only 2 files that overlap); then merge, resolve additive conflicts, rerun `npm test`, build, python, cargo, browser flow. | S |
| 1.2 | Decide the fate of the old repo `C:\repos\xray-engine` | Archive it, or keep only as a reference. Its UI work was deliberately not ported. Its 3 commits are safe on `codex/xray-needle-engine-bridge`. | S |
| 1.3 | Untracked files in the old repo | Decide: `Riley AI Metallic Tech Badge.png` (yours), `.autopilot/` (generated, safe to delete), `{}` (empty accidental file, safe to delete). | S |
| 1.4 | Push / pull request | Nothing is pushed anywhere. Say whether to push the feature branch and open a PR. | S |
| 1.5 | Clean up | Worktree `xray-recovery-claude-port` holds a 640 MB real `node_modules` copy; remove the worktree after merge. Stop the dev servers on 8080 (old UI) and 8090 (recovery). | S |
| 1.6 | Old-repo ledger leftovers | R-02 CI workflow green on push (web + Windows/Linux Tauri artifacts) is untested; K-05 legacy Supabase anon keys live outside this repo (Looplet-main); optional custom `public/og.jpg` share card. | S-M |

## 2. Pre-existing problems found (not caused by this work; fix or consciously accept)

| # | Item | Needed | Effort |
|---|---|---|---|
| 2.1 | ~~Recovery lint error `prefer-const` on `bomPersistenceError` in `store.ts`~~ | **Done** (`const`). | S |
| 2.2 | Rust host flaky test `transport_br_015_019_terminal_path_error_and_cleanup_table` | Failed once under parallel load, passes alone and on 2 reruns. Find the shared-state race. | M |
| 2.3 | 4 script tests fail when every `scripts/*.test.mjs` is run (inventory, proof HTTP route, read-only server, attachment structure) | Not in the official test command. Either fix or delete from the glob so nobody trusts them. | M |
| 2.4 | Recovery sweeper reports TODO 0/0 | Mind-map TODO file format no longer matches the parser; fix the parser or retire the check. | S |
| 2.5 | ~~`store.ts` `setScale` stub; `scaleM` still read by `IsoCanvas.tsx`~~ | **Checked, not a defect.** `setScale` is a deliberate fail-closed guard covered by `calibrationStore.test.ts`; `scaleM` is kept in sync with the locked calibration and drives the hover distance label. Left as is. | - |
| 2.6 | ~~Area/sketch values used raw distance x `metresPerUnit`, runs use `calibration.transform`~~ | **Done.** Both go through `canvasPointToDocument` like runs. Test proves the fix: without it a 20-unit square measured 100 m2 instead of 25 (4x). `areaCommit.test.ts`. | S |
| 2.7 | ~~Area commit did not check for a simple polygon; "Finish trace" enabled with fewer than 3 area points~~ | **Done.** `polygon.ts` refuses crossing, pinched, folded, repeated and zero-area outlines (keeps the user's points, says why); Finish needs 3 points for area. Sketch traces are open polylines and are intentionally not checked. Verified in the UI. | S |
| 2.8 | `ingestCalibrationCandidate` / `createScaleCalibrationCandidate` have no non-test caller; only auto-detected scale is hard-coded to one SHA (`printedScale.ts`) | Wire real scale detection (title-block / bar) or remove dead code. | M |
| 2.9 | `crmBridge.ts` is dead code (`success:false`), assigns trades by array position, hard-codes `scaleM: 1` | Build the real CRM push (see 4.10) or delete the file and its test. | S-M |
| 2.10 | Fixture-specific features read as general (`SourceTakeoffPanel`, `altitudeTakeoff.ts`, material register stock features keyed to `ALTITUDE_SHA`) | Generalise or label as demo-only so users do not expect them on their drawings. | M |

## 3. Documents to PDF (the "convert everything" task)

Done: engine converter, `--view`, `/api/cad-view` (dev-only), client, viewer swap, exact seeded scale,
recorded once per document (`DocumentRevision.cadView`), verified on the demo house (14.00 m).

| # | Item | Needed | Effort |
|---|---|---|---|
| 3.1 | Desktop (Tauri) host command for the CAD view | Typed, bounded command alongside `job-to-bom` and `contract-status`; must not reuse the legacy path-based run (host disables it on purpose). Extend `windows_security_tests.rs`; fix picker filters (desktop lists pdf/dxf/svg only; Rust rejects `.dwg`). Rebuild the sidecar (`src-tauri/bin` was never rebuilt; a throwaway build was verified byte-identical). | L |
| 3.2 | Hosted builds | `/api/cad-view` returns 503 outside local dev. Decide the hosted story: desktop-only for CAD, or a hardened server-side converter. | M (decision first) |
| 3.3 | Real-world DXF hardening | **Synthetic stress done** (`test_viewpdf_robustness.py`, 8 cases, no converter change needed): curves/bulges/splines/ellipses, hatches, rotated and formatted text, leaders, 3-level nested blocks with attributes, a missing xref, paper-space + frozen/off layers excluded from extents, survey-scale far origin (331,250 / 6,128,900), 12 mm part and 40 km site, 22,500 entities in about 2 s, missing linetype/style/image, 4 dimension kinds. **Still open:** real jobs from you (the file types and quirks I cannot invent), the 30 MB / 26 MB caps on genuinely large plans, true xref resolution. | M |
| 3.4 | ~~Stale-sheet guard~~ | **Done.** The revision records the page size; `cadSheetGuard.ts` accepts a re-rendered sheet when page size, ratio and scale are identical (bytes need not match) and refuses anything else. Sheets recorded before this change still require identical bytes (re-import to upgrade). | - |
| 3.5 | Sheet manager previews | Non-active documents still preview with the legacy renderer; make previews consistent or label them. | S |
| 3.6 | Legacy DXF documents | No migration: documents with measurements keep the old renderer. Add a "redraw as CAD sheet" action that is only offered when the sheet has no measurements. | M |
| 3.7 | PDF layers | Emit optional content groups per CAD layer so layers can be toggled. | M |
| 3.8 | Exact part highlight for nested placements | Map holds top-level handles only; nested INSERT chains highlight their whole parent. Record child boxes or accept and document. | M |
| 3.9 | DWG | Needs the ODA File Converter (licensing and install). Decide, then wire web and desktop. | M (decision first) |
| 3.10 | IFC | Needs per-storey plan cuts (geometry slicing); `ifcopenshell` not installed; `web-ifc` in `package.json` is unused; IFC is not in the plan picker. | L |
| 3.11 | Images and scans | Wrap image in a PDF page; OCR is PDF-only and opt-in today; scale must be calibrated by hand. Add to picker. | M |
| 3.12 | SVG to PDF | Viewer already opens SVG. A real converter needs a library; PyMuPDF is AGPL (your call), alternatives are svglib/cairosvg. | M (decision first) |
| 3.13 | Document the bridge | Ledger/README entries for `/api/cad-view`, `XRAY_PYTHON_EXECUTABLE`, the dev-only posture, the `cadView` revision field. | S |

## 4. Measuring and takeoff gaps in the studio (Bluebeam / Revit audit)

Already good, do not rebuild: per-sheet calibration with lock and evidence, run polylines with gate
deductions, vertex editing, undo/redo for runs and gates, pitch-adjusted roof areas, BOM with waste and
stock-length plan, CSV/PDF quote/JSON evidence, sheet manager, saved views.

| # | Item | Needed | Effort |
|---|---|---|---|
| 4.1 | Engine quantities in the UI | **Done for CAD sources** (Option A, additive): `CadEngineQuantities` under Takeoff > Quantities & components shows tier, formula, allowances, purchase plan, checks and review items for a DXF drawn as a CAD sheet. **Still open:** PDF sources (engine quantities from the PDF text layer are not shown) and reconciling with the frozen `job-to-bom` path (BOM tier is still a constant `single-source`); that is the larger contract decision. | M (PDF) / L (reconcile) |
| 4.2 | CAD evidence rings | **Done**: handle -> box (nested chains resolve to their root), "Show N places on the sheet" switches to Measure and rings them (DOM layer + magnifier), with a Clear notice; verified on the demo house (5 doors -> 5 rings, all inside the sheet). `-vN` mesh suffixes still not stripped (survey meshes). Exact part highlight for nested placements remains 3.8. | S |
| 4.3 | Free-standing count marker | **Done** (Marker tool, key K): one click places a numbered marker worth 1 ea on the open sheet, stored as a source annotation (`kind: "marker"`, one point) so it follows the drawing, survives reload and per-document switching; needs a locked calibration like every measurement; a repeat click on an existing marker is ignored silently (an error banner shifted the canvas under the second click of a double click); markers feed count items in Takeoff items (a length item refuses them); a marker placed before its drawing was verified is listed but not counted. Verified on the demo house: 5 clicks on the 5 doors match the engine's 5 DOOR_900MM, positions exact. **Still open:** symbol auto-count (4.13), marker colour/labels, drag to move. | M |
| 4.4 | Perimeter, rectangle, circle/arc, angle tools | **v1 done**: Rectangle (R, two corners), Circle (E, centre + edge), Arc (B, start / point on curve / end) and Angle (N, arm / corner / arm). Each draws on its last click with a live preview and size, snaps like every other tool, needs a locked scale, is one undo step. Built in drawing space so a rotated or skewed sheet cannot turn a circle into an ellipse. A circle is a 96-sided outline with EXACTLY the circle's area (perimeter within 0.02%); an arc is a trace whose length is within 0.01% of the true curve; an angle is a reading in degrees that takes nothing off. Every area now also lists its **perimeter** (no room/roof classification needed, same verified source/scale/topology as the area), assignable to a length takeoff item and shown in the markup list. Verified on the demo house: rectangle on the 14 m x 9 m wall = 126.00 m2 and 46.00 m perimeter -> a 46.00 m fence item. Independent review (3 lenses, 13 agents) found and fixed: a roof plane's plan outline was offered as an edge length (now refused with a reason; trace eaves/ridge/rakes as runs), a double click on a shape's last point left an orphan point that drew a second shape on the next click (repeat presses ignored), a half-drawn shape surviving a project switch (cleared on load), and R/B stealing keys from the Draftsman view. Known: perimeter is the outer boundary only (openings are not added). **Still open:** rotated rectangle (3 clicks), ellipse, arc-by-centre, perimeter including openings as a separate line, angle as a takeoff quantity (pitch), editing a circle's radius by handle. | M-L |
| 4.5 | Volume (area x depth) and run pitch factor | Volume is run x width x depth only; pitch applies to roof areas only. | M |
| 4.6 | Draw cutouts / holes | Model, measure, validate and drag exist; nothing creates one, so deductions are always 0. | M |
| 4.7 | Snap to the drawing's linework | **v1 done**: snaps to endpoints, midpoints, crossings, perpendiculars and nearest-on-line from the drawing's own vectors (CAD sheets: exact lines from the engine, dashes joined; PDFs: stroked vector paths read from the page, dashes joined; scans/images: says there is nothing to snap to). Ortho/polar angle lock (key O, polar steps 5-90 deg) that stops exactly where the locked direction meets a line. Used for run, area, marker and calibration clicks through one resolver, so the indicator shows exactly what a click records; per-kind glyphs and an angle guide. Verified on the demo house (sloppy clicks give the exact 14.00 m wall; calibration from snapped clicks exact). Independent review (4 lenses, 27 agents) found and fixed: dash joining bridged real openings (now bounded to dash scale), hatch strokes captured as linework and made the sheet non-deterministic (hatches excluded, random seeded), long diagonals missed grid cells, hidden PDF layers stayed snappable (now honoured), off-axis crossings under ortho, a 48-segment cap hiding real endpoints, arc bezier joints offered as endpoints, silent index truncation, markers snapping onto each other (markers now place exactly where clicked), reused marker numbers, oversized responses. **Known limits:** PDF clip rectangles are not applied; dashed arcs/circles offer dash ends (not centre/quadrants); a dashed polyline loses collinear mid-vertices; arcs in PDFs snap to their flattened vertices only, centre/quadrant snaps, tangent, snap to areas/markers of other sheets, per-snap-type toggles, ortho from keyboard Shift (Shift stays pan). | L |
| 4.8 | Undo and editing | **v1 done**: one undo/redo history now covers runs, gates, areas, hand traces, markers, area edits and deletes, in the order they were done (Ctrl/Cmd+Z, Ctrl+Shift+Z, Ctrl+Y, plus the existing buttons); every undo is a recorded revision. Ctrl/Cmd-click builds a group selection of runs, traces, areas, gates and markers (amber rings); Delete removes the whole group as ONE undoable step; plain click selects a marker; Escape clears; Backspace/Delete/Ctrl+Z take back the last point of a trace in progress first. Other Ctrl/Cmd/Alt combinations are no longer swallowed as tool keys (Ctrl+S/A/L used to switch tools). Independent review (3 lenses, 15 agents) found and fixed: undo restored whole snapshots and could overwrite later unrecorded edits (run spec, photo links, approvals) - history now reverses only what the step changed and skips a step with a clear message if the same item was edited since; takeoff assignments lost after undoing a delete; Delete acting on a selection from another sheet/drawing (selection now cleared on sheet change and limited to what is on screen); Delete on a selected gate also deleting its run; undo/redo/Delete only active in the Measure and Sketch panes, with a note saying what was undone and on which sheet; Ctrl+Z on non-Latin layouts. **Deliberately not done:** undo of calibration lock/unlock (it re-derives every measurement on the sheet and has its own audit trail; unlock to change it), copy/paste of measurements (a pasted copy double counts quantities; needs a product decision), repeat last tool. **Still open:** box select, assignment undo (4.10), undo of takeoff-item edits. | M |
| 4.9 | Markup metadata and list | Rename runs, colour, layer/subject, status on all markups, author and time on create; markups list with sort, filter, totals by sheet. | M |
| 4.10 | Named takeoff items / assemblies | **v1 done** (Takeoff > Measure, below the drawing): define items (name, length/area/count, waste %), assign runs, traces, areas and gates, totals by item and sheet with waste applied (counts round up), rename in place, remove, CSV export with formula-injection guard; stored on the job (`takeoffItems`, `takeoffAssignments`) so run/area/gate shapes and approvals are untouched; areas count only when the source-area measurement verifies them; uncountable assignments are listed with their reason, never added. **Still open:** colour on the sheet, reusable tool sets across jobs, totals across all drawings of a job (today: the active drawing), assigning from the sheet selection, undo of assignments, items in the Proof/evidence export and the CRM quote lines. | M |
| 4.11 | Exports | XLSX write (only read of price books exists); marked-up PDF with `/Measure` annotations from the UI (engine `markup_writer.py` does it for the CLI/MCP only); a real CRM push or delete the stub (see 2.9). | M-L |
| 4.12 | Units and scale | Imperial units; ratio presets; scale detection beyond one hard-coded SHA (see 2.8). | M |
| 4.13 | Auto-count by symbol | Nothing exists in the UI (engine counts CAD blocks only). | L |
| 4.14 | Revision overlay / compare | Exists for authored architect models only, not two imported PDFs. | L |
| 4.15 | Sheet tools | Page rotate; find-in-sheet; sheet index is present. | S-M |
| 4.16 | Revit fidelity | Not audited: IFC base quantities by type/level/material, spaces and rooms, openings net vs gross, linked models. Needs 3.10 first. | L |

## 5. Quality gates for every item above

- New behaviour has tests before it ships; regression tests for each bug fixed.
- Run recovery's own `npm test` (currently 2,225 tests, 0 fail), `npm run build`,
  `python -m pytest engine/python` (281 pass, 1 skipped), `cargo test --offline` in `engine/host`,
  `tsc --noEmit`, and eslint on changed files.
- Browser-verify each user-visible change on the real app with a real PDF and the demo DXF
  (`engine/fixtures/cad/demo-house.dxf`), desktop and 390 px wide, no console errors.
- After running recovery's verifiers, `git checkout --` the files they rewrite
  (`proof/master-plan.json`, `SWEEPER-VERIFICATION-LEDGER.md`); never commit them as changes.
- Never edit the shared recovery tree directly while the other agent has uncommitted work; use a
  worktree and merge only after they commit.

## 6. Decisions needed from you

1. Archive the old repo? (1.2)
2. Push and open a PR? (1.4)
3. SVG converter licence: accept PyMuPDF (AGPL) or use svglib/cairosvg? (3.12)
4. Hosted builds: is CAD desktop-only? (3.2)
5. DWG: install and licence the ODA converter? (3.9)
6. IFC: in scope, and for plan takeoff or 3D only? (3.10, 4.16)
7. Priority order for section 4; my suggestion is 4.1 and 4.2 first, then 4.10, then 4.3-4.9, then exports.
8. Which of the fixture-specific features (2.10) are real product features vs demos?

## Suggested order

1. 1.1 merge (unblocks all), then 2.1, 2.5-2.7 (small correctness fixes).
2. 4.1 + 4.2: engine quantities and CAD evidence rings (backend already built).
3. 3.1 desktop host command + 3.3 real-DXF hardening + 3.4 stale-sheet guard (makes CAD shippable).
4. 4.10 named items, then 4.3-4.9 tools and editing, then 4.11 exports.
5. 3.10-3.12 other formats and 4.13-4.16 once decisions 3-6 are made.
