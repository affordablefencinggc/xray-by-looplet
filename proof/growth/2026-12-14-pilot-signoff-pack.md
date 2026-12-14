# X-Ray by Looplet — Pilot / Architect Sign-Off Pack (#50)

**Date:** 2026-12-14  
**Repository:** `C:\repos\xray-engine-codex-t1`  
**Branch:** `feature/architect-stair-direction-dec12`  
**Sprint Commits:**  
- **Sprint A:** `9ee50954b` (*IDB migration & quota meter, numeric guards, 200-line estimate audit, E2E & pre-release gate — #1–#7, #11–#12, #15, #46*)  
- **Sprint B:** `cfa3d457d` (*Present Mode street/lawn shaders, dynamic Box3 shadow cascade, Study drawer & presets, DEM IDB cache, 4-card hub, Command Palette, disabled-state Jump-to-Fix & multi-view ergonomics — #21–#25, #29, #34–#38*)  
- **Sprint C:** Verified on current Sprint C working tree prior to local Sprint C commit (*#26–#28, #30–#33, #39–#45, #47–#50 + #8–#10, #13–#14, #16–#20*)  

---

## 1. Alignment with In-App Build Contract (`AboutBuildSection.tsx`)

`src/studio/AboutBuildSection.tsx` renders `CAPABILITY_CONTRACT` (`src/studio/capabilityContract.ts`) and `thisCopySource()` (`src/studio/sourceIdentityLabel.ts`) dynamically, enforced by `src/studio/capabilityContract.test.ts` against `LATEST-VERIFIED-BUILD.md` and `PROFESSIONAL-A-Z-CHECKLIST.md`:

- **Latest Separately Packaged Verified Desktop Build ID:** `8e14ac427997` (`VERIFIED_BUILD_ID`, `AboutBuildSection.tsx` `[data-testid="about-build-id"]`).
- **This Copy Identity (`[data-testid="about-this-copy"]`):** Identifies the active running branch/build commit separately from `8e14ac427997` so pilot reviewers never confuse a local branch build with the separately packaged signed release executable.
- **Platform Status Matrix (matching `CAPABILITY_CONTRACT.platforms`):**
  - **Windows desktop (packaged executable):** Verified for `8e14ac427997` (40 production + Windows-native scenario runs, native graceful shutdown). For the current branch, desktop SPA (`npm run build:desktop`), sidecar dry-run (`npm run build:sidecar:dry`), and `10/10` `desktop-build-contract.test.mjs` checks pass; frozen PyInstaller sidecar & Authenticode signing await CI/signing certs (`proof/growth/2026-12-14-installer-readiness.md`).
  - **Web app (Production SPA preview on `http://127.0.0.1:8080/`):** Verified end-to-end across all declared Sprint A, B, and C journeys, 4 viewports (`1440×900`, `1280×800`, `820×1180`, `390×844`), and 20-cycle WebGL soak (`0` console/page errors).
  - **Installed application (normal shortcut):** Not verified (`AboutBuildSection.tsx` invariant preserved).
  - **macOS and Linux:** Not tested (`AboutBuildSection.tsx` invariant preserved).

---

## 2. Canonical Release Gate & Suite Verification Summary

All 6 mandatory pre-commit verification checks + Release Gate (`node scripts/verify-release-gate.mjs --restart-preview`) passed on the final Sprint C tree:

| Gate / Suite | Command | Result | Evidence / Receipt |
|---|---|---|---|
| **1. Python Unit Tests** | `$env:PYTHONPATH='engine/python'; python -B -m unittest -v xray.test_facade_study xray.test_study_landscape` | **21 / 21 PASS** | `proof/growth/release-gate-receipt.json` |
| **2. TypeScript Typecheck** | `Remove-Item Env:VITE_AUTH_ENABLED -ErrorAction SilentlyContinue; npx --no-install tsc --noEmit` | **PASS (0 errors)** | `proof/growth/release-gate-receipt.json` |
| **3. Banned Dependencies** | `node scripts/check-banned-dependencies.mjs` | **PASS** | `proof/growth/release-gate-receipt.json` |
| **4. Build Bootstrap Integrity** | `node scripts/check-build-bootstrap-integrity.mjs` | **PASS (7 config files)** | `proof/growth/release-gate-receipt.json` |
| **5. Pre-Push Security & Secret Scan** | `runPrePushSecurityCheck` + working-tree diff scan | **PASS (`0` findings)** | `proof/growth/release-gate-receipt.json` |
| **6. Registered Unit Suites** | `npm run test:src` (`scripts/src-test-files.json`) | **733 / 733 files, 19 batches, 7,302 / 7,302 PASS, 0 fail** (`0` unlisted, `0` missing) | `scripts/src-test-files.json` |
| **7. Assistant Hardening (#16–#19)** | `assistantPointer`, `permissions`, `humanReview`, `readAttachment`, `compactTranscript`, `contextTurn`, `providerRetry`, `toolReceipt`, `actionOutcome`, `finalToolClaims` | **103 / 103 PASS** | Direct `node --test` run |
| **8. Production Build** | `$env:VITE_AUTH_ENABLED='false'; npm run build` | **PASS** | `proof/growth/release-gate-receipt.json` |
| **9. Built Preview Smoke** | `browser-smoke.mjs http://127.0.0.1:8080/ screenshots/smoke.png` | **PASS (`0` console/page errors, `0` overflow)** | `screenshots/smoke.json` (receipt sha256 `c1bc1b30c89cd19cd9c3ca69150c025df0497fd46a95a687d57fb1a4efaf5145`) |
| **10. Real-Job Benchmarks (#43)** | 4-job live browser E2E + 33-file domain suite | **6,478 ms browser E2E (`0` errors) + 296 / 296 domain tests** | `proof/growth/2026-12-14-real-jobs-benchmark.md` |
| **11. Sprint C E2E + Soak + MVA** | `node scripts/verify-sprint-c-e2e.mjs --url http://127.0.0.1:8080/` | **PASS (all 5 checks)** | `proof/growth/2026-12-14-sprint-c/e2e-summary.json` |

---

## 3. Sprint A + B + C Hardening Highlights & Empirical Proof

- **Durability, Quota, Concurrency & Numeric Safety (Sprint A `#1–#7`, `#11–#12`, `#15`, `#46`):**
  - Mid-edit reload & tab-close durability (`0` lost edits, `persistenceRecoveryBlocked === false`), IndexedDB migration + live storage quota meter (`ProjectLibrary`, `WorkspaceDiagnostics`), multi-window exclusive lock & `"Switch editing here"` handoff (`3` disabled controls in read-only mode), `.xray-backup.json` full-project restore parity (curved walls, stairs, beams, columns, balustrades, service points, quote total byte-for-byte match), 50-step deep undo/redo stress test, hostile study JSON fuzz rejection, offline cold-start resilience (`9` blocked external/API requests with `0` errors), 200-line BigInt ex-GST/inclusive estimate + PDF audit, universal numeric input validation & revert (`numericInputGuard`), and centered/off-center opening persistence.
- **Visual Unification & Zero-Friction UX (Sprint B `#21–#25`, `#29`, `#34–#38`):**
  - Hillside Voronoi bitumen, tyre wear, gutter kerb, canopy shade & Kikuyu lawn shaders generalized to Present Mode (`Street effects` 4 sliders + Before/After divider), dynamic `THREE.Box3` planter/eave local shadow cascade, in-app Facade Study parameter drawer with static-preview JSON fallback + 3 deterministic `Authored · inferred` presets (`studyPresets.ts`), Check Your Block DEM IndexedDB cache + offline fallback, 4-card First-Run hub, canvas-scoped shortcuts + `Ctrl+K` Command Palette (`present-*`, templates, exports, views), `Escape`/abort resilience, and plain-English disabled-state reasons with 1-click `Fix:` jump links.
- **Render Quality, Site Context, Interop, Soak & Housekeeping (Sprint C `#8–#10`, `#13–#14`, `#16–#20`, `#26–#28`, `#30–#33`, `#39–#45`, `#47–#50`):**
  - **#26 Multi-angle orbit check:** `8/8` unique elevations verified on `starter-house-double-4bed` (`minFrameBytes=77,909`), `tall-glass-office-tower` (`minFrameBytes=140,166`), and `hillside-study` (`minFrameBytes=1,036,725`) with `0` console/page errors.
  - **#27 & #28 Path-Trace Accumulation, 4K Batch & Share:** `64×` progressive accumulation + immediate `Cancel`, `32×` Halton AA + solar-disk penumbra + GI + SSAO completion (`designed-model-pathtrace-32x.png`), Geometry-Lock diff overlay (`100%` edge alignment, `30,463/30,523` edges), 2-scene Batch 4K ZIP (`designed-model-scenes-4k.zip`), and read-only Share link.
  - **#30, #31 & #33 Site Context & Photo Match:** Inline Google Cloud Map Tiles API setup guidance (`site-google-key-guidance`), Photo Match 3-point horizon/corner alignment (`Tilt 4° · Bearing 1.2° · Roll -5.3°`), `65%` opacity persistence across save/reopen, and 1-click switcher across `3D Terrain Block` / `Google 3D Tiles` / `Photo Match` / `Coastal Backdrop` (`0` console errors, `0` stale attribution leaks).
  - **#47 WebGL Memory-Leak & FPS Soak:** 20 cycles toggling Present Mode, Landscape/Street effects, Study Viewer presets, and Design ↔ Visualise returned exact baseline WebGL memory (`geometries: 226 -> 226`, `delta=0`; `textures: 6 -> 6`, `delta=0`), average 2-frame pacing `43.3 ms` under SwiftShader, `0` console/page errors.
  - **#48 Housekeeping:** `33` sibling `C:\repos\xray-engine*` clones (`189.95 GB`) audited read-only (`0` deleted; `7` clean/empty candidates totaling `21.81 GB` listed for approval); `5` stale claims pruned from `C:\repos\xray-coordination\board.json` (`proof/growth/2026-12-14-housekeeping-audit.md`).

---

## 4. Desktop / Tablet / Phone Multi-View Audit Proof Bundle

Audited across **`1440×900`**, **`1280×800`**, **`820×1180` (Tablet)**, and **`390×844` (Phone)** + live `multi-view-audit/inject.js` hardware bezels:
- **Horizontal Overflow:** `0px` (`scrollWidth === clientWidth`) across every audited pane and viewport in Sprints A, B, and C.
- **Touch Targets (`<= 900px`):** `0` violations (`>= 44px` on all interactive controls).
- **CSS Typography & JSX Invariants:** `font-size >= 12px` across all CSS; zero `<details open>` in `src/studio/ModelVisibilityControls.tsx`; `Authored · inferred` facade studies remain isolated from measured takeoff/BOM/estimates.
- **Proof Directories & Key Screenshots:**
  - Sprint A: `proof/growth/2026-12-14-sprint-a/` (`e2e-summary.json`, `sprint-a-multiview-iphone.png`, `sprint-a-multiview-ipad.png`, viewport shots)
  - Sprint B: `proof/growth/2026-12-14-sprint-b/` (`e2e-summary.json`, `sprint-b-present-street.png`, `sprint-b-study-presets.png`, `sprint-b-first-run-hub.png`, `sprint-b-multiview-iphone.png`, `sprint-b-multiview-ipad.png`)
  - Sprint C: `proof/growth/2026-12-14-sprint-c/` (`e2e-summary.json`, `sprint-c-pathtrace-dock.png`, `sprint-c-site-photomatch.png`, `sprint-c-multiview-iphone.png`, `sprint-c-multiview-ipad.png`, plus `1440×900`, `1280×800`, `820×1180`, `390×844` captures of Present dock, Site view & Design)
  - Pilot Review Copy: `C:\Users\danie\.gemini\antigravity\brain\7ae6602f-612a-4d26-838e-30faa2e39d39\`

---

## 5. Honest Known Limits & Deferred Items

1. **`three-gpu-pathtracer` Offline Package Approval (#27):** `three-gpu-pathtracer` (MIT) is not installed (`package.json` / `node_modules`). The shipped Path-Trace Accumulation mode (`32×`/`64×` Halton AA, solar-disk penumbra, hemisphere GI, bilateral SSAO, Geometry-Lock diff) runs cleanly on pure `three` and explicitly states this notice in the UI.
2. **Windows Installer Signing & Frozen Sidecar (#49):** `X-Ray by Looplet_0.1.0_x64-setup.exe` and `xray-by-looplet.exe` are currently `NotSigned` (no EV/OV Authenticode cert or `signtool` on this workstation, so external Windows downloads will show SmartScreen), and `PyInstaller` is absent offline so frozen `xray-engine.exe` (`XRAY_BUNDLED_ENGINE_SHA256`) must be built in CI/packaging before external desktop distribution.
3. **Browser Walkthrough Video Format (#28):** Client walkthrough recording uses browser `MediaRecorder` and exports `.webm` (no client-side MP4 muxer is bundled).
4. **In-App Contract Limits (`AboutBuildSection.tsx`):** Assistant turns pause at the 8-tool cap; AI rendering is web-only; native two-window stale notice is not drivable via CDP; DWG exchange (`XRayCad.exe`) is Windows-desktop-only; installed shortcut & macOS/Linux remain unverified/untested.
5. **Non-Modal Site Dialog `Escape` Focus Edge:** `SiteBackdrop.tsx` (`<dialog onKeyDown={e => e.stopPropagation()}>`) relies on a `window` keydown listener for `Escape`; when focus sits on an element inside the dialog, users close via `Cancel` / `Discard changes` (`button[aria-label="Discard changes"]`), whereas `Escape` works whenever focus is outside the dialog.
6. **Sibling Clone Cleanup (#48):** Zero `C:\repos\xray-engine*` directories were deleted; the `7` clean/empty candidates (`21.81 GB`) await Daniel's explicit sign-off.
