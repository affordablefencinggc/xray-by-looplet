# I-09: typed tabular exports

Code commit: c6f26bfe2a41b232723e5cec924eba11367e45e1
Branch: feature/exchange-i09-independent-exports

## Boundary closed

This change declares export column types and writes takeoff summary, takeoff evidence, priced worksheet, material register and quote handover data as typed XLSX as well as CSV where supported. XLSX cells were read independently from the downloaded OOXML package: text cells stayed strings, numeric cells stayed numeric, and no formula cells were created. Formula-like user text remained a literal string in XLSX and was neutralized in CSV.

Changed source and test files in the code commit:
- src/studio/MaterialRegisterPanel.tsx
- src/studio/TakeoffItemsPanel.tsx
- src/studio/TakeoffItemsView.test.ts
- src/studio/TakeoffItemsView.tsx
- src/studio/construction/materialRegister.test.ts
- src/studio/construction/materialRegister.ts
- src/studio/construction/takeoffTransfer.ts
- src/studio/exportLog.test.ts
- src/studio/exportLog.ts
- src/studio/i09TabularExports.test.ts
- src/studio/industries/quantity-surveying/QSCostPlanPackagePanel.test.ts
- src/studio/industries/quantity-surveying/QuantityReportView.test.ts
- src/studio/pricing/PriceBookPanel.tsx
- src/studio/pricing/priceBooks.test.ts
- src/studio/pricing/priceBooks.ts
- src/studio/pricing/quoteHandover.test.ts
- src/studio/pricing/quoteHandover.ts
- src/studio/tabularXlsx.ts
- src/studio/takeoffClassification.test.ts
- src/studio/takeoffItems.test.ts
- src/studio/takeoffItems.ts
- src/studio/takeoffMarkerDuplicates.test.ts

## Executed gates

The logs below were produced on code commit c6f26bfe:
- H0 expected-red: proof/growth/2026-10-30-exchange-i09-independent-exports/h0/expected-red.log. The pre-change takeoff transfer tests went red on formula-escape roundtrip and duplicate-column validation. The final source suite is green.
- Source tests: 5517 total, 5516 pass, 0 fail, 1 skipped. Log: h2/source-tests.log.
- TypeScript: npx tsc --noEmit, exit 0. Log: h2/typecheck.log.
- Production build: npm run build, exit 0. The migration step skipped because DATABASE_URL was not set; the build output records that. Log: h2/build.log.
- Planning tests: 70/70 pass, exit 0. Log: h2/planning.log.

## Browser evidence

Headless Chromium used isolated synthetic projects, locator clicks and real keyboard input. The full H1 run used port 8136:
- Desktop 1280x800: 11/11 green checks, 0 browser errors, document width 1280.
- Tablet 834x1112: 11/11 green checks, 0 browser errors, document width 834.
- Phone 390x844 supplemental run: 11/11 green checks, 0 browser errors, document width 390.
- Each viewport also ran the deliberate expected-red assertion that wrongly expects a numeric XLSX quantity cell to be a string. It failed as intended: the independent reader saw type n and value 0; no browser errors.
- H1 direct captures and download artifacts are under h1/runs/. H1 results and scripts are browser-proof.json, browser-run.log, phone-proof.json, phone-run.log, browser/i09-browser-proof.mjs and browser/i09-phone-proof.mjs.
- The 8 MVA captures are under h1/mva/. I opened each. The desktop page is visible, while nested phone/tablet frames show the app's read-only session modal because the desktop page holds that synthetic project's session. I did not take over the session. Separate isolated phone and tablet runs above show the actual layouts at their viewport sizes.

## Hand checks

- Material fixture: 2.5 m stock at 4 kg/m is 10 kg. One package has supplied outer dimensions 2 m x 1 m x 0.5 m, so listed package volume is 1 m3.
- Priced worksheet fixture: 2.5 m x AUD 12.75/m = AUD 31.875, rounded half-up to AUD 31.88.
- Formula-like descriptions were checked after independent CSV/XLSX readback; spreadsheet formulas were absent.
- The quote handover ZIP was reopened and its PDF, CSV, XLSX and JSON contents were inspected. It is a draft package; no message was sent.

## Expiry and reproofs

The expiry logs were run against c6f26bfe. They remain stale until the chief pins the fresh evidence:
- node scripts/proof-expiry.mjs: 18 verified pricing rows, 9 current and 9 expired; 40 partial rows with pins, 2 fresh and 38 stale.
- node scripts/proof-expiry.mjs --register: 51 ticked rows outside the pricing package, 44 current and 7 expired.
- All 16 rows affected by the changed files were rerun: E-01, E-02, E-03, E-04, E-05, E-07, E-10, E-11, E-12, E-13, T-03, T-06, T-09, T-10, T-11, T-13. The original T-06 harness still has a parser expectation failure at both sizes; see its unchanged-run package. A separate RFC4180-aware parser run passes. Do not represent the unchanged harness as green.

Fresh pin lines (code file lists are the paths the expiry checker matched):
- E-01: Code commit c6f26bfe. Code: src/studio/pricing/PriceBookPanel.tsx, src/studio/pricing/priceBooks.ts. Re-proof: proof/growth/2026-10-30-codex1-reprove-E-01-E-02/README.md
- E-02: Code commit c6f26bfe. Code: src/studio/pricing/PriceBookPanel.tsx, src/studio/pricing/priceBooks.test.ts, src/studio/pricing/priceBooks.ts. Re-proof: proof/growth/2026-10-30-codex1-reprove-E-01-E-02/README.md
- E-03: Code commit c6f26bfe. Code: src/studio/pricing/PriceBookPanel.tsx, src/studio/pricing/priceBooks.ts. Re-proof: proof/growth/2026-10-30-codex1-reprove-E-03/README.md
- E-04: Code commit c6f26bfe. Code: src/studio/pricing/PriceBookPanel.tsx, src/studio/pricing/priceBooks.ts. Re-proof: proof/growth/2026-10-30-codex1-reprove-E-04/README.md
- E-05: Code commit c6f26bfe. Code: src/studio/pricing/PriceBookPanel.tsx. Re-proof: proof/growth/2026-10-30-codex1-reprove-E-05/README.md
- E-07: Code commit c6f26bfe. Code: src/studio/pricing/PriceBookPanel.tsx, src/studio/pricing/priceBooks.ts. Re-proof: proof/growth/2026-10-30-codex1-reprove-E-07/README.md
- E-10: Code commit c6f26bfe. Code: src/studio/pricing/PriceBookPanel.tsx, src/studio/pricing/priceBooks.ts. Re-proof: proof/growth/2026-10-30-codex1-reprove-E-10/README.md
- E-11: Code commit c6f26bfe. Code: src/studio/pricing/PriceBookPanel.tsx, src/studio/pricing/priceBooks.ts. Re-proof: proof/growth/2026-10-30-codex1-reprove-E-11/README.md
- E-12: Code commit c6f26bfe. Code: src/studio/pricing/PriceBookPanel.tsx, src/studio/pricing/priceBooks.ts. Re-proof: proof/growth/2026-10-30-codex1-reprove-E-12/README.md
- E-13: Code commit c6f26bfe. Code: src/studio/pricing/PriceBookPanel.tsx, src/studio/pricing/quoteHandover.ts. Re-proof: proof/growth/2026-10-30-codex1-reprove-E-13/README.md
- T-03: Code commit c6f26bfe. Code: src/studio/TakeoffItemsView.tsx, src/studio/takeoffItems.ts. Re-proof: proof/growth/2026-10-30-codex1-reprove-T-03/README.md
- T-06: Code commit c6f26bfe. Code: src/studio/TakeoffItemsPanel.tsx, src/studio/TakeoffItemsView.tsx, src/studio/takeoffItems.ts. Re-proof: proof/growth/2026-10-30-codex1-reprove-T-06/README.md; unchanged harness outcome: proof/growth/2026-10-30-codex1-reprove-T-06-unchanged/README.md
- T-09: Code commit c6f26bfe. Code: src/studio/takeoffItems.ts. Re-proof: proof/growth/2026-10-30-codex1-reprove-T-09/README.md
- T-10: Code commit c6f26bfe. Code: src/studio/TakeoffItemsPanel.tsx, src/studio/TakeoffItemsView.tsx. Re-proof: proof/growth/2026-10-30-codex1-reprove-T-10/README.md
- T-11: Code commit c6f26bfe. Code: src/studio/TakeoffItemsView.tsx, src/studio/takeoffItems.ts. Re-proof: proof/growth/2026-10-30-codex1-reprove-T-11/README.md
- T-13: Code commit c6f26bfe. Code: src/studio/TakeoffItemsPanel.tsx, src/studio/TakeoffItemsView.test.ts, src/studio/TakeoffItemsView.tsx, src/studio/takeoffItems.test.ts. Re-proof: proof/growth/2026-10-30-codex1-reprove-T-13/README.md

## Limits and proposed register wording

Only synthetic fixtures were used. No customer drawings, production, native, hardware or external spreadsheet application claims are made. This proves the listed browser and workbook boundaries only.

Proposed state: I-09 partial -> verified, for the tested export boundary. Proposed wording: "CSV and XLSX exports declare text, number and whole-number columns with units in headings. Formula-like text remains literal or is neutralized; numeric values, negatives and blanks retain their types. Independent CSV and OOXML readback covers takeoff summary/evidence, priced worksheet, material register and quote handover package at desktop, tablet and phone viewport sizes. Synthetic browser evidence only; no external spreadsheet application, native or production claim."
