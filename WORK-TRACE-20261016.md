# Work trace: everything built in this engagement

Written 2026-10-16 from git, not from memory. Purpose: nothing gets lost, and anyone (you, the other agent,
a future session) can see what exists, where it lives, how it was proven, and what was left behind.

## 1. Where everything lives

| What | Path | Branch / HEAD | Notes |
| --- | --- | --- | --- |
| **My work (all of it)** | `...\az-web-bundle-r2\xray-recovery-claude-port` | `claude/dxf-view-hookup` @ `cccd6d7f` + the commit that adds this file | 16 commits on top of the shared base. Serves the dev app on **http://localhost:8091** |
| Shared line of record | `...\az-web-bundle-r2\xray-recovery` | `codex/takeover-wardoo-plan-trace` @ `f85fbb9a` | The other agent works here: **66 uncommitted files** (viewer, wardoo, source geometry, persistence, roofing). Not touched by me. No dev server running |
| Trial integration (proof only) | `...\az-web-bundle-r2\xray-integration-trial` | `integration/trial-20261016` @ `26623d6c` | Their uncommitted work as a snapshot, plus my 16 commits merged on top. Throw-away; see section 7 |
| Production line | `...\az-web-bundle-r2\xray-app` | `main` @ `be29918a` | Untouched |
| Old repo (NOT fully superseded) | `C:\repos\xray-engine` | `codex/xray-needle-engine-bridge` @ `55c8536` | Shallow clone of the same project: 3 of my commits plus 4 Needle-bridge commits whose work is **missing from recovery**; see sections 6 and 6b. Untracked `{}`, `.autopilot/`, `Riley AI Metallic Tech Badge.png` are **not mine** and are harmless (section 8) |

Earlier this session my checkout was on a **detached HEAD** with six commits on no branch. That is fixed:
`claude/dxf-view-hookup` now points at them.

## 2. Commits (oldest first)

Already in the shared base (`f85fbb9a`), from the first port out of the old repo:

- `dc4d4ec8` feat(engine): draw CAD sources as a vector PDF view with an exact scale and handle map
- `f85fbb9a` docs(audit): measuring and takeoff gap audit against Bluebeam/Revit (`XRAY-GAP-AUDIT-20261015.md`)

On `claude/dxf-view-hookup` (not yet in the shared line):

| Commit | What |
| --- | --- |
| `ae85a2cc` | CAD bridge: local route that draws a DXF as a vector PDF (engine, route, client) |
| `75041abe` | Draw DXF through the engine's PDF sheet with an exact seeded scale |
| `01c0fb60` | Refuse self-crossing areas; share document space between area, trace and run; finish needs 3 points |
| `e604cbed` | `XRAY-FINISH-TODO-20261016.md` |
| `414177e4` | Show the engine's quantities for a CAD drawing and ring their evidence on the sheet |
| `f7d701b8` | TODO update |
| `e9c94ea2` | Accept a re-rendered CAD sheet when its coordinates are identical |
| `2572fa8a` | Prove the converter survives what real drawings contain |
| `24bfe5a4` | Named takeoff items with assignments and totals by item and sheet |
| `696e9ec1` | Free-standing numbered count markers feeding takeoff count items |
| `4afa4048` | Snap to the drawing's own linework; ortho/polar angle lock |
| `79cc3d4d` | Harden snapping after independent review |
| `a993a6b5` | Undo/redo for every drawn item, group selection, Delete |
| `92103e90` | Undo reverses only what a step changed; honest selection |
| `7bf67d08` | Rectangle, circle, arc, angle tools; area perimeters |
| `cccd6d7f` | Harden shape tools after independent review |

Total against the base: 58 files, +7,993 / -168 lines.

## 3. Deliverables by area

### Python engine (`engine/python/xray`)
- `viewpdf.py`: DXF to one-page vector PDF with an exact scale, entity-handle map, **snap geometry** (dashes joined, arc ends kept, hatches excluded, hatch randomness seeded so a sheet draws identically every time).
- `cad_view.py` (new): stdin/stdout bridge returning the sheet, map, the engine's own takeoff, and snap geometry; sheds snap geometry rather than fail a response that is too large.
- `sources/dxf.py` (`open_cad_document`), `cli.py` (`--view`): already in the base.
- Tests: `test_viewpdf.py` (9), `test_viewpdf_robustness.py` (8), `test_cad_view.py` (14), `test_viewpdf_linework.py` (17). Whole engine suite: **310 passed, 1 skipped** on my branch; **317** on the integrated trial.

### CAD in the studio
`cadView.ts`, `cadViewMap.ts`, `useCadView.ts`, `CadSheetProvider.tsx`, `cadSheetGuard.ts`, `cadView.server.ts`, `api.cad-view.ts`, `DocumentPreview.tsx` (contexts, evidence layer), `engine.ts` (`attachCadView` at import), `CadViewScaleAction.tsx`, `takeoffResult.ts`, `CadQuantitiesList.tsx`, `CadEngineQuantities.tsx`, `evidenceHighlight.ts`.
A drawing is drawn through the engine; its scale is exact; the decision is recorded once per document; the engine's quantities appear with their evidence ringed on the sheet.

### Measuring
`polygon.ts` (self-crossing refusal), `linework.ts` / `pdfLinework.ts` / `lineworkSource.ts` / `LineworkProvider.tsx` / `LineworkStatus.tsx` (snapping, ortho, polar), `shapes.ts` (rectangle, circle, arc, angle), `sourceAreaMeasurement.ts` (perimeter), `store.ts`, `IsoCanvas.tsx`, `shortcuts.ts`, `Studio.tsx`.

### Takeoff
`takeoffItems.ts`, `TakeoffItemsView.tsx`, `TakeoffItemsPanel.tsx`; items for runs, traces, areas, perimeters, gates and markers; CSV export with spreadsheet-injection guard.

### Editing
One undo history across runs, gates, areas, traces and markers; delta-based so a later edit is never overwritten; group selection; Delete as one undoable step.

### Process and documents
`XRAY-GAP-AUDIT-20261015.md`, `XRAY-FINISH-TODO-20261016.md` (every remaining item with effort and acceptance), this file, and `scripts/browser-checks/` (section 5).

## 4. How it was proven

| Gate | Result on my branch | Result on the integrated trial |
| --- | --- | --- |
| `tsc --noEmit` | clean | clean |
| `npm test` (TS + script tests) | **2471 tests, 0 failures** | **2511, 0 failures** |
| Python engine tests | **310 passed**, 1 skipped | **317 passed**, 1 skipped |
| `npm run build` | passes | passes |
| ESLint on changed files | 0 errors (warnings only) | not run |

Three independent multi-agent reviews, each followed by fixes and regression tests:

| Review | Agents | Confirmed defects fixed |
| --- | --- | --- |
| Snapping + markers | 27 | dash joining bridged real openings, hatches captured as lines, hidden PDF layers snappable, off-axis ortho hits, 48-segment cap, arc joints, marker numbering, oversized responses, and more (commit `79cc3d4d`) |
| Undo + selection + keyboard | 15 | undo overwrote later edits, assignments lost, Delete on unseen selection, gate delete removed its run, non-Latin keyboards (`92103e90`) |
| Shape tools + perimeter | 13 | roof-plane perimeter, double-click orphan point, project switch kept a half-drawn shape, R/B key clash (`cccd6d7f`) |

## 5. Browser checks (now saved in the repo)

`scripts/browser-checks/`: ten Playwright checks plus `prepare.py` (fixtures from the real engine) and a README. They previously existed only in a temporary scratch folder and would have been lost. All ten were re-run from the repo and pass: CAD view, engine quantities, area drawing, takeoff items, count markers (5 doors match the engine's 5), snapping (CAD, plain PDF, scan), undo/selection, shapes (126.00 m², 46.00 m), double-click, and the 390 px toolbar.

## 6. Left behind / not carried over

From the old repo's three commits:

| Old commit | Content | Status |
| --- | --- | --- |
| `6bb1531` Python | `viewpdf.py`, `cli --view`, `dxf.py`, fixtures, tests | **Carried over** (in the base as `dc4d4ec8`) and extended |
| `6bb1531` Rust | `engine/host/src/lib.rs`: `read_view` + base64 and `--view` for the desktop host | **NOT carried over.** The recovery desktop app (`src-tauri`) cannot show a CAD sheet yet. The plan is a new, typed, security-reviewed host command rather than copying the old path-based one |
| `55c8536` | `scale.ts`, `takeoffResult.ts`, `viewMap.ts`, `crmBridge.ts` rewrite, `api.takeoff.ts`, `SourceDrawingViewer.tsx` | **Superseded.** Equivalents exist in recovery: `printedScale.ts` + `applyCadViewScale`, `takeoffResult.ts`, `cadViewMap.ts`, `api.cad-view.ts`. The recovery `crmBridge.ts` is already the unpriced version (the old one removed a hard-coded $45/lm price) |
| `1446db4` | Windows test-gate glob fix, ledgers | Not needed: recovery's own gate runs all script tests on Windows (exit 0) |

### 6b. Correction: the old repo's four EARLIER commits (not mine) are mostly NOT in recovery

The old repo is a shallow clone of the same project: its history joins the recovery line at `ee4372e`, then has **7 commits of its own**: my three above plus four from the Needle bridge branch (`c4ada483`, `137e8db1`, `dd303b77`, `83aee603`, 2026-10-14). Compared file by file against the integrated result:

| Old-only file | State in the integrated result | Why it matters |
| --- | --- | --- |
| `engine/python/xray/presentation_model.py` + test, and `cli.py --model` | **MISSING** | Builds a source-linked 3D presentation model **from a drawing's own takeoff symbols** (heights given or marked as display assumptions; never feeds quantities). This is the closest existing answer to "Visualise should show *this* document" |
| `src/studio/sourceModel.ts` + test, `SourceModelViewer.tsx` | **MISSING** | Zod schema and a Three.js instanced viewer for that model |
| `engine/server/needle_router.py`, `requirements-needle.txt`, `test_needle_router.py`, `mcp_server.py` edits | **MISSING** | Guarded tool router for the MCP server: proposes one existing action, never executes it, telemetry forced off |
| `engine/host/src/lib.rs`, `src-tauri/src/lib.rs` edits | **MISSING** | Host plumbing for the model and `read_view` (see above) |
| `APP-FINISH-LEDGER.md` | missing | Old verification ledger; documentation only |
| `scale.ts`, `viewMap.ts`, `SourceDrawingViewer.tsx`, `projectPersistence.ts`, `assistant.ts`, `api.takeoff.ts` | missing, **superseded** | Recovery has its own: `printedScale.ts`/`applyCadViewScale`, `cadViewMap.ts`, `DocumentPreview`, `persistence.ts`, `assistant/`, `api.cad-view.ts` |
| `viewpdf.py`, `takeoffResult.ts`, `SourceBuildingViewer.tsx`, `sourceBuilding.ts`, `demo-house.dxf` | present but **different** | Recovery's versions are later and extended |

So the earlier line in this document and in my notes that "everything useful was ported" was wrong. The presentation model, its viewer and the Needle router still exist only on `codex/xray-needle-engine-bridge`. They must be ported on purpose, not dropped by the final reconcile.

Other:
- Investor images: **dropped at your request.** Files remain at `C:\workspace\screenshots\investor\` (outside every repo, uncommitted).
- Visualise showing the wrong building and `/floor-lab` not following the document: diagnosed (section 7), **not built by me**, because the other agent's uncommitted work already addresses it.
- Everything still to do is itemised in `XRAY-FINISH-TODO-20261016.md` (4.9 markup register, 4.5 volume/pitch, 4.6 cutouts, 4.11 exports, 4.12-4.16, desktop CAD command, hosted-build story, DWG, IFC, and more).

## 6a. Security check (done this session, because you asked)

Static, read-only scan of both repos plus the Python environment. **No malware found.** Evidence:
- No `pickle`/`marshal`/`exec`/`eval`/obfuscated decoding anywhere in the Python. The only `base64` uses decode request bodies (`cad_view.py`, `assistant_geometry.py`).
- Network code exists only in three standalone scripts (public building-code PDFs; one upload to your own Supabase function). I never ran them.
- Auto-run hooks: `conftest.py` is a 4-line path fix; no `sitecustomize`; the three `.pth` files in Python are the standard setuptools, Google namespace and pywin32 shims; no npm install hooks; lockfile resolves from the npm registry (plus one SheetJS CDN entry).
- Installed Python packages exactly match the pinned versions.
- Vendored JavaScript: the five OCR files match the registry copies byte for byte; `src/vendor/pdf*.mjs` are byte-identical to official `pdfjs-dist@4.10.38` (and nothing imports them; safe to delete).
- No exfiltration-style endpoints or raw IP addresses in source.
- Windows Defender custom scans of the repos and Python packages: no detections, signatures current.
This cannot prove absence of malware; it shows nothing suspicious in what actually runs.

## 7. The split between the two agents, and the way to rejoin

Facts:
- The other agent has **66 uncommitted files** in `xray-recovery`, including `SourceBuildingViewer.tsx`, `sourceBuilding.ts`, `designedBuildingScope.ts`, `LiveWireframeViewer.tsx`, `store.ts`, wardoo files and source-geometry changes. That work is the fix for "Visualise reverts to the same building" (per-drawing model choice, and a design is not shown for a different drawing).
- My branch changes 58 files; **only two overlap** with theirs: `src/studio/store.ts` and `scripts/src-test-files.json`.
- Proven on `integration/trial-20261016`: their snapshot + my 16 commits merged with **no text conflicts**; one semantic clash (a duplicate `selectedAreaId: null` key in `store.ts`, both sides added it), fixed by removing the duplicate; then 2511 TS tests, 317 Python tests, typecheck and build all pass.
- The dev server on 8091 serves **my** checkout, so `/floor-lab` and Visualise there show the old behaviour, not their fix.

Recommended order:
1. The other agent commits their 66 files on `codex/takeover-wardoo-plan-trace` (their work, their commit).
2. In my checkout I merge that commit into `claude/dxf-view-hookup`, resolve the two files (the one-line fix is already known), re-run every gate.
3. They fast-forward their branch to the result. After that there is one branch carrying both bodies of work.
4. From then on: one branch, one tree per agent, no detached HEADs, small commits, merge before starting a new feature. Ownership: **Claude** = measuring, takeoff, CAD/engine bridge; **Codex** = viewer/model/wardoo/persistence/roofing. Shared files (`store.ts`, `domain.ts`, `Studio.tsx`, `scripts/src-test-files.json`) get small commits and a merge before each new piece of work.

## 8. Not mine, safe to ignore

In the old repo: `{}` (an empty 0-byte file from a stray shell redirect), `.autopilot/sweeper-report.json` (a 1.4 KB report), `Riley AI Metallic Tech Badge.png` (a genuine 1696x927 PNG).
