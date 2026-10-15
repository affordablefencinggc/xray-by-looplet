# X-Ray by Looplet — App Finish Ledger

Generated: 2026-10-11
Source of truth: `XRAY-TOPDOWN-MINDMAP-TODO.md` (85/85 [[x]]), zone ledgers (`XR-ENG-IFC-01`, `XR-INT-CI-01`, `XR-INT-CRM-02`), `ERRORS-MIGRATIONS-WORKER-AUDIT.md`, live test/browser runs.
Rule: every task gets an ID. Machine-proof goes in the Proof column. No task is closed without evidence.

---

## A. Zone build-out (from mindmap — re-verified against HEAD ee4372e)

| ID | Task | Status | Proof |
|---|---|---|---|
| Z1-01 | Web Studio UI (React 19, TanStack Start/Router, Tailwind v4, routes) | [x] done | mindmap [[x]]; `src/routes/*`, `src/studio/*` |
| Z1-02 | Studio canvas/interaction stack (IsoCanvas, snapping, faces, elevation, shortcuts, wireframeGl) | [x] done | mindmap [[x]]; unit tests green (see T-01) |
| Z2-01 | 3D graphics/canvas zone (wireframe GL renderer, geometry) | [x] done | mindmap [[x]]; `src/studio/wireframeGl.ts`, `geometry.ts` |
| Z3-01 | Tauri desktop shell (src-tauri, tauri:dev / tauri:build) | [x] done | mindmap [[x]]; CI matrix builds Linux+Win artifacts |
| Z3-02 | Engine host / sidecar (build-sidecar.mjs/py) | [x] done | mindmap [[x]] |
| Z4-01 | Python takeoff engine (engine/python/xray, adapters incl. IfcAdapter) | [x] done | `XR-ENG-IFC-01-ledger.md` SC-01..SC-04 all [[done]] |
| Z5-01 | FastMCP server tools (engine_info, run_takeoff, quote_draft, run_takeoff_calibrated, marked_pdf, wireframe_scene) | [x] done | sweeper snapshot lists all 6 tools |
| Z6-01 | Looplet CRM bridge (one-click push to Quote Composer) | [x] done | `XR-INT-CRM-02-ledger.md` SC-01..SC-02 all [[done]] |
| Z6-02 | Distribution: CI web + desktop release artifacts | [x] done | `XR-INT-CI-01-ledger.md` SC-01..SC-03 all [[done]] |

## B. Repo hygiene / verification gates

| ID | Task | Status | Proof |
|---|---|---|---|
| H-01 | Clean git tree, no conflict markers | [x] done | `git status --porcelain` empty on main |
| H-02 | Dependency install (node_modules was missing) | [x] done | `npm install` exit 0 |
| T-01 | `npm run typecheck` passes | [x] done | exit 0. Was 20 errors (TS7016/TS7006) because `node_modules/@electric-sql/pglite` and `better-auth` were missing their entry `.d.ts`/`.d.mts` (corrupt local install; upstream tarballs verified to contain them). Fixed by deleting both dirs + `npm install` — no source change, lockfile unchanged for those packages |
| T-02 | Full unit suite `npm test` passes | [x] done | exit 0: **195/195** scripts + **79/79** studio/lib = 274 tests, 0 fail, 0 skipped. NOTE: `npm test` previously ran **0** script tests on Windows (single-quoted glob not expanded by cmd.exe → false green); `package.json` now uses escaped double quotes, valid in cmd and sh |
| T-03 | Sweeper sweep clean (imports, TODO reconcile) | [x] done | `npm run sweeper` exit 0: conflict markers none, relative imports 100%, TODO 85/85 (100%), dev server online. Fixed parser reporting 0/0 on CRLF checkouts (`scripts/sweeper.mjs` split on `/\r?\n/`) |
| T-04 | Brand check passes | [x] done (note) | smoke `brandWarnings` has one **BRAND NOTE** (no custom `public/og.jpg`, placeholder card), no BRAND WARNING. X-Ray is a utility-class app so placeholder is acceptable; custom card is optional polish |

## C. Known-issue register (from ERRORS-MIGRATIONS-WORKER-AUDIT.md + environment)

| ID | Issue | Status | Fix evidence |
|---|---|---|---|
| K-01 | `scripts/grok-pwa-plugin.test.mjs`: 4 assertion failures (stale titles vs `X-Ray by Looplet` branding) | [x] done | tests isolated from repo branding via `ISOLATED_CWD`; suite passes in the 195/195 direct run |
| K-02 | `scripts/with-app-env.test.mjs`: EPERM symlink on Windows temp dirs | [x] done | `junction` symlink type in `with-app-env.test.mjs` **and** the sibling `check-auth-invariant.test.mjs` (the latter was missed and still failed: 194/195 until fixed). Also `with-app-env.mjs` now spawns `.exe` paths without cmd.exe so paths with spaces work |
| K-03 | `check:auth` requires live dev server on 8080 | [x] done | `npm run check:auth` exit 0: "dev and build agree: sign-in off" (dev server up) |
| K-04 | Playwright CDN 404 (driver download) historically; browsers now cached in `%LOCALAPPDATA%\ms-playwright` | [x] done (cached) | chromium-1248 present |
| K-05 | Legacy Supabase anon keys still referenced by prod bundle (client refresh required) | [ ] deferred | outside repo scope; tracked in Looplet-main |

## D. Controlled browser testing protocol (loop: run → report → fix → repeat)

Harness: `scripts/browser-smoke.mjs` (Playwright headless Chromium, loopback-only guard `browser-guard.mjs`, verdict JSON + screenshots, baseline compare via `browser-smoke-verdict.mjs`). Output root must be `/workspace` → `C:\workspace\` on Windows.

| ID | Task | Status | Proof |
|---|---|---|---|
| BR-01 | Start Vite dev server on 127.0.0.1:8080 (`npm run dev`) | [x] done | HTTP 200 on :8080, left running |
| BR-02 | Round 1: desktop 1280×800 + mobile 390×844 smoke → verdict JSON + PNGs | [x] done | `C:\workspace\screenshots\app-builder-preview*.png/.json` |
| BR-03 | Round 1 report: status, title, canvas present, console/page errors, overflow, body-text hash | [x] done | both viewports: 200, title "X-Ray by Looplet", 0 console errors, 0 page errors, no horizontal overflow. Visual inspection found a **mobile layout defect** (empty-state icon + label overlapped the stat cards) |
| BR-04 | Auth invariant probe vs dev server (`check-auth-invariant`) | [x] done | `authWarnings: []` |
| BR-05 | Fix every console/page error or rendering failure found in Round 1 | [x] done | `src/studio/Studio.tsx` Overview empty state: `flex-1` → `flex-[1_0_auto]` so the section can no longer shrink below its content (`min-h-[360px]` had removed the automatic content minimum, and `justify-center` pushed overflow upward over the stats) |
| BR-06 | Round 2: re-run identical smoke (fix verification) | [x] done | mobile screenshot re-inspected: stats and empty state stacked cleanly, pane scrolls; still 0 errors |
| BR-07 | Repeat rounds until exit 0 / exit 2-resolved (no console errors) | [x] done | final dev and built-output rounds both exit 0 |
| BR-08 | Establish green baseline verdict for future regression compares | [x] done | `C:\workspace\screenshots\app-builder-preview.json`; built output smoked with `--baseline` → `divergesFromBaseline: false` |

## E. Release cut (post-green)

| ID | Task | Status | Proof |
|---|---|---|---|
| R-01 | `npm run build` (vite build + migrate + dist copy) | [x] done | exit 0 on the final source. Served with `vite preview` on 127.0.0.1:8081 (`npm run preview:restart` is sandbox-only — needs `/proc`) and smoked against the dev baseline: no divergence, 0 console/page errors, then preview stopped |
| R-02 | CI workflow green on push (web + Linux/Windows Tauri artifacts) | [ ] deferred | runs on push to origin/main |

## F. Measuring & takeoff correctness (Bluebeam/Revit gap audit, step 1)

Audit finding: engine quantities/checks/tiers are not surfaced in the UI; manual markups had stale values on rescale, one global scale, invented prices in the CRM export. Step 1 = make existing numbers trustworthy.

| ID | Task | Status | Proof |
|---|---|---|---|
| M-01 | Rescaling re-derives existing markup values from their points (calibrate after measuring) | [x] done | `src/studio/scale.ts` `rescaleSheetMarkups`; unit-tested; browser: 337.15 → 16.86 after setting 0.05 on a real PDF |
| M-02 | Scale is per sheet (`scaleBySheet`); `scaleM` mirrors the active sheet; legacy saved projects migrate | [x] done | browser: sheet 2 reads "(not set)" / 1 while sheet 1 keeps 0.05 and returns to 0.05 |
| M-03 | Offer the engine's verified page scale (never the paper-size guess) as an explicit button | [x] done | browser: "Use drawing scale 1:100" → 0.0353 m/pt; 40% of an 842.9 pt page = 11.89 m (expected 11.9) |
| M-04 | Quote export: no invented prices, honest provenance, one line per sheet+kind, real per-sheet scale | [x] done | `crmBridge.ts`; unit_price 0 + `needs_price`; was hard-coded $45/lm, $65/m², $120/ea and "xray_vector_chains" |
| M-05 | Cost pane totals by sheet, flags unset scale, no dollar totals | [x] done | browser cost pane: per-sheet rows, "not set" flag, no `# X-Ray by Looplet — App Finish Ledger

Generated: 2026-10-11
Source of truth: `XRAY-TOPDOWN-MINDMAP-TODO.md` (85/85 [[x]]), zone ledgers (`XR-ENG-IFC-01`, `XR-INT-CI-01`, `XR-INT-CRM-02`), `ERRORS-MIGRATIONS-WORKER-AUDIT.md`, live test/browser runs.
Rule: every task gets an ID. Machine-proof goes in the Proof column. No task is closed without evidence.

---

## A. Zone build-out (from mindmap — re-verified against HEAD ee4372e)

| ID | Task | Status | Proof |
|---|---|---|---|
| Z1-01 | Web Studio UI (React 19, TanStack Start/Router, Tailwind v4, routes) | [x] done | mindmap [[x]]; `src/routes/*`, `src/studio/*` |
| Z1-02 | Studio canvas/interaction stack (IsoCanvas, snapping, faces, elevation, shortcuts, wireframeGl) | [x] done | mindmap [[x]]; unit tests green (see T-01) |
| Z2-01 | 3D graphics/canvas zone (wireframe GL renderer, geometry) | [x] done | mindmap [[x]]; `src/studio/wireframeGl.ts`, `geometry.ts` |
| Z3-01 | Tauri desktop shell (src-tauri, tauri:dev / tauri:build) | [x] done | mindmap [[x]]; CI matrix builds Linux+Win artifacts |
| Z3-02 | Engine host / sidecar (build-sidecar.mjs/py) | [x] done | mindmap [[x]] |
| Z4-01 | Python takeoff engine (engine/python/xray, adapters incl. IfcAdapter) | [x] done | `XR-ENG-IFC-01-ledger.md` SC-01..SC-04 all [[done]] |
| Z5-01 | FastMCP server tools (engine_info, run_takeoff, quote_draft, run_takeoff_calibrated, marked_pdf, wireframe_scene) | [x] done | sweeper snapshot lists all 6 tools |
| Z6-01 | Looplet CRM bridge (one-click push to Quote Composer) | [x] done | `XR-INT-CRM-02-ledger.md` SC-01..SC-02 all [[done]] |
| Z6-02 | Distribution: CI web + desktop release artifacts | [x] done | `XR-INT-CI-01-ledger.md` SC-01..SC-03 all [[done]] |

## B. Repo hygiene / verification gates

| ID | Task | Status | Proof |
|---|---|---|---|
| H-01 | Clean git tree, no conflict markers | [x] done | `git status --porcelain` empty on main |
| H-02 | Dependency install (node_modules was missing) | [x] done | `npm install` exit 0 |
| T-01 | `npm run typecheck` passes | [x] done | exit 0. Was 20 errors (TS7016/TS7006) because `node_modules/@electric-sql/pglite` and `better-auth` were missing their entry `.d.ts`/`.d.mts` (corrupt local install; upstream tarballs verified to contain them). Fixed by deleting both dirs + `npm install` — no source change, lockfile unchanged for those packages |
| T-02 | Full unit suite `npm test` passes | [x] done | exit 0: **195/195** scripts + **79/79** studio/lib = 274 tests, 0 fail, 0 skipped. NOTE: `npm test` previously ran **0** script tests on Windows (single-quoted glob not expanded by cmd.exe → false green); `package.json` now uses escaped double quotes, valid in cmd and sh |
| T-03 | Sweeper sweep clean (imports, TODO reconcile) | [x] done | `npm run sweeper` exit 0: conflict markers none, relative imports 100%, TODO 85/85 (100%), dev server online. Fixed parser reporting 0/0 on CRLF checkouts (`scripts/sweeper.mjs` split on `/\r?\n/`) |
| T-04 | Brand check passes | [x] done (note) | smoke `brandWarnings` has one **BRAND NOTE** (no custom `public/og.jpg`, placeholder card), no BRAND WARNING. X-Ray is a utility-class app so placeholder is acceptable; custom card is optional polish |

## C. Known-issue register (from ERRORS-MIGRATIONS-WORKER-AUDIT.md + environment)

| ID | Issue | Status | Fix evidence |
|---|---|---|---|
| K-01 | `scripts/grok-pwa-plugin.test.mjs`: 4 assertion failures (stale titles vs `X-Ray by Looplet` branding) | [x] done | tests isolated from repo branding via `ISOLATED_CWD`; suite passes in the 195/195 direct run |
| K-02 | `scripts/with-app-env.test.mjs`: EPERM symlink on Windows temp dirs | [x] done | `junction` symlink type in `with-app-env.test.mjs` **and** the sibling `check-auth-invariant.test.mjs` (the latter was missed and still failed: 194/195 until fixed). Also `with-app-env.mjs` now spawns `.exe` paths without cmd.exe so paths with spaces work |
| K-03 | `check:auth` requires live dev server on 8080 | [x] done | `npm run check:auth` exit 0: "dev and build agree: sign-in off" (dev server up) |
| K-04 | Playwright CDN 404 (driver download) historically; browsers now cached in `%LOCALAPPDATA%\ms-playwright` | [x] done (cached) | chromium-1248 present |
| K-05 | Legacy Supabase anon keys still referenced by prod bundle (client refresh required) | [ ] deferred | outside repo scope; tracked in Looplet-main |

## D. Controlled browser testing protocol (loop: run → report → fix → repeat)

Harness: `scripts/browser-smoke.mjs` (Playwright headless Chromium, loopback-only guard `browser-guard.mjs`, verdict JSON + screenshots, baseline compare via `browser-smoke-verdict.mjs`). Output root must be `/workspace` → `C:\workspace\` on Windows.

| ID | Task | Status | Proof |
|---|---|---|---|
| BR-01 | Start Vite dev server on 127.0.0.1:8080 (`npm run dev`) | [x] done | HTTP 200 on :8080, left running |
| BR-02 | Round 1: desktop 1280×800 + mobile 390×844 smoke → verdict JSON + PNGs | [x] done | `C:\workspace\screenshots\app-builder-preview*.png/.json` |
| BR-03 | Round 1 report: status, title, canvas present, console/page errors, overflow, body-text hash | [x] done | both viewports: 200, title "X-Ray by Looplet", 0 console errors, 0 page errors, no horizontal overflow. Visual inspection found a **mobile layout defect** (empty-state icon + label overlapped the stat cards) |
| BR-04 | Auth invariant probe vs dev server (`check-auth-invariant`) | [x] done | `authWarnings: []` |
| BR-05 | Fix every console/page error or rendering failure found in Round 1 | [x] done | `src/studio/Studio.tsx` Overview empty state: `flex-1` → `flex-[1_0_auto]` so the section can no longer shrink below its content (`min-h-[360px]` had removed the automatic content minimum, and `justify-center` pushed overflow upward over the stats) |
| BR-06 | Round 2: re-run identical smoke (fix verification) | [x] done | mobile screenshot re-inspected: stats and empty state stacked cleanly, pane scrolls; still 0 errors |
| BR-07 | Repeat rounds until exit 0 / exit 2-resolved (no console errors) | [x] done | final dev and built-output rounds both exit 0 |
| BR-08 | Establish green baseline verdict for future regression compares | [x] done | `C:\workspace\screenshots\app-builder-preview.json`; built output smoked with `--baseline` → `divergesFromBaseline: false` |

## E. Release cut (post-green)

| ID | Task | Status | Proof |
|---|---|---|---|
| R-01 | `npm run build` (vite build + migrate + dist copy) | [x] done | exit 0 on the final source. Served with `vite preview` on 127.0.0.1:8081 (`npm run preview:restart` is sandbox-only — needs `/proc`) and smoked against the dev baseline: no divergence, 0 console/page errors, then preview stopped |
| R-02 | CI workflow green on push (web + Linux/Windows Tauri artifacts) | [ ] deferred | runs on push to origin/main |

 |
| M-06 | Review flags name the specific sheets with measurements but no scale | [x] done | browser review flags list "Sheet 2 has measurements but no scale set" |
| M-07 | Gates after change | [x] done | typecheck 0; `npm test` 195 + 85 pass; eslint clean on changed files; build 0; dev smoke clean both viewports |
| M-08 | Surface engine quantities/checks/tiers in the UI | [x] done | new **Takeoff** pane (`TakeoffPane`, `src/studio/takeoffResult.ts`): quantities by trade with tier badge, formula, notes, waste allowances, order qty and stock-length purchase plan; checks (flags first); coverage. Browser-verified on all three fixtures: shed 13 qty / 9 checks, residential 7 / 28 (24 pages, 1,616 entities), electrical 13 / 6 |
| M-10 | Evidence shown on the sheet | [x] done | each figure's evidence ids (following cited checks one level) resolve to PDF-point boxes and ring on the source page; jumps to the evidence page; shed: 6/6 portal-frame boxes drawn, residential: jumps to page 5; quantities with no cited evidence say so (electrical) |
| M-11 | Engine quantities flow to exports | [x] done | quote lines (`xray_engine`, unpriced, `tier`, `review_required`, `order_quantity`); Cost pane tier column; Review pane "Engine review" + status count; Proof export carries `engine.quantities/checks/review` verbatim (shed: 13/9/5) |
| M-12 | Tests + gates for step 2 | [x] done | `takeoffResult.test.ts` (8) + engine-line quote test; `npm test` 195 + 94 pass; typecheck 0; build 0; dev smoke clean both viewports; e2e 0 console errors desktop + mobile, no overflow. Fixed a mobile grid-squeeze overlap found by the e2e |
| M-09 | Named takeoff items, undo/redo, more tools, CSV/XLSX + marked-PDF export | [ ] pending | audit steps 3–5 |

## G. CAD to PDF view (DXF can be shown, measured on and cited)

Rule: the PDF is a view/measuring surface only. Quantities keep coming from the native file (exact block counts, the drawing's own dimensions).

| ID | Task | Status | Proof |
|---|---|---|---|
| V-01 | Engine converts DXF/DWG to a one-page vector PDF with an exact scale | [x] done | `engine/python/xray/viewpdf.py` (ezdxf + pikepdf only, no new deps); `test_viewpdf.py` 9 tests: 12 m wall = 12.00 m on the page, 8 m = 8.00 m, deterministic bytes, unitless drawing states no scale |
| V-02 | Handle -> box map so CAD evidence can be ringed | [x] done | top-level entities boxed (INSERT children credited to their root); nested chain ids resolve via root; test asserts every entity boxed and inside the page |
| V-03 | CLI `--view` (opt-in, never fails the takeoff) | [x] done | `xray run x.dxf --view` writes `.view.pdf` + `.view.json`; takeoff JSON byte-identical with and without |
| V-04 | Shared CAD opener, adapter output unchanged | [x] done | `open_cad_document` extracted; spike DXF takeoff + model JSON byte-identical before/after refactor |
| V-05 | Web route returns the view; studio previews/measures the converted PDF | [x] done | `/api/takeoff` `view`; browser: DXF opens as a sheet, "Use drawing scale 1:20" (basis stated: header units, not corroborated), 12 m wall measures 11.98 m |
| V-06 | Evidence from DXF handles ringed on the sheet | [x] done | browser: DOOR_900 x3 -> 3 amber rings on the converted sheet; no console errors |
| V-07 | Desktop (Tauri) host returns the view | [x] done | `engine/host` `read_view` + RFC 4648 base64 (no new crate); `cargo test --offline` 6 pass; packaged PyInstaller sidecar built in a throwaway venv and run: view PDF + map byte-identical to the Python run, takeoff identical apart from the input path string |
| V-08 | Not covered | [ ] pending | IFC plan cuts (needs geometry slicing), image/scan wrap, SVG-to-PDF, DWG without the ODA converter, per-layer PDF layers, rotated/odd-origin sheets; real-world DXFs beyond a synthetic plan not yet exercised |

---
*Update this file every round. A task moves to [x] only with machine proof in the row.*
