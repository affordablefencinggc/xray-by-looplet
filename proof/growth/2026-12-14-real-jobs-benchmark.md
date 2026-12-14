# 4 End-to-End Real-Job Timed Benchmarks (#43)

**Date:** 2026-12-14  
**Repository:** `C:\repos\xray-engine-codex-t1`  
**Branch / Commit:** `feature/architect-stair-direction-dec12` (`cfa3d457d`)  
**Runtime Environment:** Windows 11, Node `v24.19.0`, Python `3.12.10`, Playwright headless Edge against built preview `http://127.0.0.1:8080/`

---

## 1. Live Browser E2E Timed Matrix (`http://127.0.0.1:8080/`)

All 4 real-job end-to-end workflows executed sequentially in a single headless browser session (`1440×900`) against the production SPA preview, with **`0` console errors** and **`0` page errors**:

| Step / Real Job | Wall-Clock Time | Verified Model / Output Metrics | Status |
|---|---:|---|---|
| **Cold Start** (`data-hydration-status="ready"`) | **735 ms** | Initial bundle hydration & project store ready | **PASS** |
| **1. Two-Storey House** (`house-double-4bed`) | **3,074 ms** | `2` levels, `19` walls, `23` openings, `2` slabs, `1` roof, `1` stair, `14` rooms (`315.51 m²`), `valid: true`, `hardClashes: 0`, 3D view & Visualise > 3D viewer | **PASS** |
| **2. Renovation with Lifecycle Phases** | **536 ms** | Assigned `existing` (`Survey S01`), `demolished` (`Demo D01`), `new` (`Brief N01`) across walls; validated revision bump (`rev 5`) | **PASS** |
| **3. Commercial Fit-Out** (`office-fitout`) | **715 ms** | `14` walls, `17` openings, `11` rooms (`285.27 m²`), `valid: true`, Estimate transition | **PASS** |
| **4. Affordable Fencing + Looplet Quoting** (`fence-colorbond`) | **1,418 ms** | `30 m × 1800 mm` Colorbond fence template (`valid: true`), Estimate `TypedRateForm` `30 m @ AUD 185.00 ex-GST` → `1 priced line AUD 5550.00 · tax excluded` | **PASS** |
| **Total Browser E2E Session** | **6,478 ms** | `0` console errors, `0` page errors | **PASS** |

---

## 2. Domain Kernel & Verification Script Timed Matrix

### 2.1 Existing Repo Verification & Parity Scripts

| Script / Command | Wall-Clock Time | Verified Coverage & Result | Status |
|---|---:|---|---|
| `node scripts/verify-bom-goldens.mjs` | **72 ms** | `10` JSON fixtures, `11` worked fencing/concrete cases (`A-short-span` .. `I-order-boundary`), `0` forbidden pricing keys | **PASS** |
| `node --experimental-strip-types scripts/verify-bom-cross-language.mjs` | **1,053 ms** | TS ↔ Python (`xray.job_bom`) byte-for-byte parity across `colorbond`, `timber-paling`, `chain-wire`, `concrete-allowance` | **PASS** |
| `node scripts/verify-master-plan.mjs` | **65 ms** | `SC-00..SC-16` ledger, `44` queue items, `359` caterpillar schedule rows (`ok: true`) | **PASS** |
| `npm run test:architect` (`architect.test.ts` + `architectAi.server.test.ts`) | **1,553 ms** | `43 / 43` tests passed (`1,021.3 ms` test duration) | **PASS** |
| `node --experimental-strip-types --test src/studio/engineeringBenchmarks.test.ts` | **400 ms** | `Q-08`: `5 / 5` electrical/structural/clash reference benchmarks passed | **PASS** |

### 2.2 Four Real-Job Domain Benchmark Suites (`node --experimental-strip-types --test`)

| Real-Job Suite | Files Executed | Tests (Pass / Fail) | Wall-Clock Time | Engine Duration |
|---|---|---:|---:|---:|
| **Job 1: Two-Storey House & Interop** | `architect.test.ts`, `ebdenStreet27.test.ts`, `walkLevels.test.ts`, `transformsToLevel.test.ts`, `deepUndoStress.test.ts`, `curvedWall.test.ts`, `dxfConformance.test.ts`, `ifcReportCollective.test.ts` | **82 / 82** (0 fail) | **4,792 ms** | `4,728.3 ms` |
| **Job 2: Renovation with Lifecycle Phases** | `lifecycle.test.ts`, `lifecycleIntegration.test.ts`, `alterationLifecycleQuantities.test.ts`, `alterationQuantities.test.ts`, `alterationSchedules.test.ts`, `alterationMaterialSync.test.ts`, `alterationExport.test.ts`, `retainedOpeningLifecycle.test.ts` | **60 / 60** (0 fail) | **1,383 ms** | `1,324.8 ms` |
| **Job 3: Commercial Fit-Out & Multi-Discipline QS/MEP** | `officeWalk.test.ts`, `officeCoordinationLayout.test.ts`, `crownWharfBuilding.test.ts`, `QSCostPlanPackagePanel.test.ts`, `QuantityReportView.test.ts`, `hvacNetwork.test.ts`, `loadSchedule.test.ts`, `sprinklerSchedule.test.ts` | **91 / 91** (0 fail) | **2,597 ms** | `2,544.5 ms` |
| **Job 4: Affordable Fencing Job + Looplet Quoting** | `fencingBayLayout.test.ts`, `fencingRecipes.test.ts`, `fencingRecipePersistence.test.ts`, `fencingStock.test.ts`, `crmBridge.test.ts`, `quoteTemplates.test.ts`, `estimate200LineAudit.test.ts`, `quotePdf.test.ts`, `quoteReadiness.test.ts` | **63 / 63** (0 fail) | **2,188 ms** | `2,135.5 ms` |
| **Combined 4-Job Domain Total** | **33 test files** | **296 / 296** (0 fail) | **10,960 ms** | `10,733.1 ms` |

---

## 3. Existing Industry E2E Suites Inspected

- `scripts/e2e-industries/e2e-arch-building-roofing.mjs` (1,714 lines — Architect, Residential Builder, GC, Roof Plumber)
- `scripts/e2e-industries/e2e-structural-mep-fire.mjs` (1,189 lines — Structural, Electrical, Hydraulic, HVAC, Fire)
- `scripts/e2e-industries/e2e-civil-geospatial-landscape.mjs` (1,097 lines — Geospatial LiDAR, Civil, Corridor, Landscape)
- `scripts/e2e-industries/e2e-qs-cam-programme-fm.mjs` (1,087 lines — Quantity Surveying, Manufacturing/CAM, Programme, Carbon, FM)
- `scripts/verify-full-features.mjs` (68 lines — WTC1 / Render / Fencing BOM smoke)
