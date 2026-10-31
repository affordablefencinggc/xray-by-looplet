# I-14: issued PDF compatibility and loss reports

Branch: feature/exchange-i14-issued-reports
I-14 code change commit: ae59e901dbc3c539588fbcc54efa8be733ff6b7a
Latest integration merged: 5edefd5629fecab7d56932142d31f73d3058c1f6
Final proof run pin: e174f07cd9824bdcf75398a44395b83fda9f9bc4
Row state: partial -> partial; unchecked.
The register, checklist, source-test manifest, package.json, and shared coverage files were not edited.

## Boundary

The existing proof at c34ff1db covers the on-screen design reports for DXF, DWG, IFC export, and vector sheet PDF. This change adds reports for issue-set PDFs and recreated historical sheet PDFs. It does not close I-14: IFC import and its report are absent; the native desktop DWG translator was not run, so no translated DWG was read back; losses remain limited to X-Ray model categories rather than every property a receiving application might expect.

## Changes

- src/studio/architect/issuedConversionReport.ts builds a counted issue-set report from the validated frozen IssueSetReview.projectSnapshot, its selected sheets and saved layout/callout data. It also reports from a saved historical IssueRecord and sheet id, including the frozen issue identity and the recreation limits.
- ArchitectSheets.tsx shows the issue-set report before export and disables export if the report cannot be computed. The export notice names losses. The read-only historical sheet view shows its report, and its export notice names the editable-design loss.
- Historical PDFs are recreated from saved issue geometry/layout. The report says they are not the original issued PDF and that original cross-sheet callout placements and PDF links are not retained by the snapshot.
- The report is generated for the demo app's own record and is not a professional or external-application validation.

src/studio/architect/conversionReport.ts remained untouched because it belongs to the editor lane. New source test: src/studio/architect/issuedConversionReport.test.ts; the chief must add it to scripts/src-test-files.json.

## H0 and PDF readback

The new test first failed while issuedConversionReport.ts was absent (tests/issue-report-red-before-fix.log). The correct implementation passed both focused tests and the full source suite. I then deliberately changed the report name from Issue-set PDF to PDF: the strict unit assertion failed with actual PDF, expected Issue-set PDF (tests/issue-report-red-final.log), and the browser contract failed at desktop, tablet, and phone (tests/browser-red-final.log). The source file was restored byte-for-byte to the committed version; git diff for it is empty.

browser/issued-reports.mjs ran against the committed source commit. It passed 13 checks at each viewport (39 checks total), with no browser errors:

- Desktop 1280x800
- Tablet 834x1112
- Phone 390x844

The flow uses real pointer and keyboard input to review, issue and recreate the PDFs. pdfjs-dist independently reads every exported PDF. The issue-set output is 3 pages: one register plus 2 selected vector sheets. Its report counts 2 viewports and 2 title blocks, and predicts one unsupported CJK character in the purpose text. The reader finds the character replaced by ?, as reported. The recreated historical sheet is 1 page, uses the frozen issue and sheet snapshot, and does not claim editable design or the original links/callouts.

The desktop capture was inspected with the multi-view-audit injection and its phone/tablet frames were opened. They showed the app's read-only project lock because the desktop view held the project lease; I did not take over the session. The same report and export journey passed in direct 834x1112 and 390x844 viewports. All 14 green captures and 3 expected-red captures were opened and read.

## Re-proofs after ArchitectSheets.tsx changed

Each harness below is an unchanged copy (SHA-256 checked on copy) of the latest re-proof harness. Each ran on code commit ae59e901dbc3c539588fbcc54efa8be733ff6b7a. All 50 captures were opened and read.

| Row | Checks | Captures | Result and hand check | Re-proof |
|---|---:|---:|---|---|
| D-03 | 8 | 10 | PASS at both sizes; Add, Duplicate and reload leave 3 independent sheets; editing the copy to A1/1:100 leaves the source A3/1:50. | proof/growth/2026-10-30-codex1-reprove-D-03/README.md |
| D-07 | 12 | 10 | PASS at both sizes; long A3 title/address are shortened without overlap, A1 fits more text, edit survives reload. A3 420x297 mm converts to 1190.55x841.89 PDF points; A1 841x594 mm converts to 2383.94x1683.78 points, matching rounded PDF sizes 1191x842 and 2384x1684. | proof/growth/2026-10-30-codex1-reprove-D-07/README.md |
| D-08 | 8 | 6 | PASS at both sizes; 9000x6000 mm at 1:50 is 180x120 mm, at 1:100 90x60 mm, and at 1:200 45x30 mm. Independent PDF reading finds each scale only in its own viewport; the changed scale survives reload. | proof/growth/2026-10-30-codex1-reprove-D-08/README.md |
| D-13 | 10 | 10 | PASS at both sizes; the reviewed order is A-101 then S-002 despite reverse selection order; the PDF has one register plus 2 selected sheets; a stale review is disabled after editing; the issue survives reload. | proof/growth/2026-10-30-codex1-reprove-D-13/README.md |
| D-15 | 12 | 14 | PASS at both sizes; Rev A has 36 m authored wall plus a 2 m screen = 38 m. Rev B removes 2 m, lengthens a wall by 2 m and adds a 4 m partition = 42 m, or +4/38 = 10.526%, displayed as 10.5%. The draft area increment 1.78 plus the issue-to-issue 16.44 equals the total 18.22 m2. The added partition orders 4x2.7x1.05 = 11.34 m2 at $65/m2 ($737.10); the removed screen is 2x2.4x$40 ($192.00); net cost delta is $545.10. Individual area lines are rounded to 0.01 m2, so their shown deltas can differ from the total by 0.01. | proof/growth/2026-10-30-codex1-reprove-D-15/README.md |

The six C/T row re-proofs caused by I-13 were delivered in proof/growth/2026-10-30-exchange-i13-restore-preview/README.md, with individual packages 2026-10-30-codex1-reprove-C-03, C-04, C-09, C-14, T-07, and T-12. The chief re-pinned them at f4a90fc0 in integration wave 19. This I-14 branch adds the five D re-proofs above; those five still await the chief's register re-pin. Integration 5edefd56 changed takeoff and pricing sources but did not change ArchitectSheets.tsx, so the D proof runs remain pinned to the I-14 code change commit ae59e901.

## Gates

Logs are in tests/.

| Gate | Result |
|---|---|
| node scripts/run-src-tests.mjs | 5,502 tests; 5,501 pass, 1 skipped, 0 fail; the local manifest temporarily included the new report test and was restored byte-for-byte (source-tests-final.log, exit 0). |
| npx tsc --noEmit | Exit 0 on the merged proof pin (tsc-merged.log, exit 0). |
| npm run build | Exit 0 on the merged proof pin (build-merged.log, exit 0; database migration skipped because DATABASE_URL is unset). |
| Planning tests | 70/70 (planning-tests-merged.log, exit 0); npm run test:plan also exits 0 (planning-merged.log). |
| I-14 focused source tests | 2/2 green (issue-report-green.log). |
| Browser | 39/39 green checks across 1280x800, 834x1112, and 390x844; 14 green captures and 3 expected-red captures were opened and read. The deliberate wrong-title mutation fails the unit assertion and the browser contract in all 3 viewports; see issue-report-red-final.log and browser-red-final.log. |
| Expiry | proof-expiry-final.log exits 0. proof-expiry-register-final.log exits 0: 18 verified rows current; among 50 ticked rows, 45 current and the five D rows above await the chief's re-pin. The C/T re-pins are current. |

## Proposed register wording

State remains partial. Keep the existing DXF, DWG, IFC-export and vector-sheet-PDF coverage and add: the issue-set PDF reports its register, selected sheets, layouts, viewports, title blocks, placed callouts and detected unsupported text from the reviewed snapshot; a recreated historical sheet reports its saved issue identity/status and states that it is not the original PDF and does not restore original callout placements or links. Headless browser and independent PDF text readback cover only the app's synthetic issue/export paths. Still open: no IFC import/report; native translated DWG readback was not available; no claim that every receiving-app property loss is detected. Re-proof pins for D-03, D-07, D-08, D-13 and D-15 are listed above. The chief owns the register and checklist.

## Limits

- Synthetic demonstration design only; no customer plan or address.
- No production, native, desktop translator, or hardware claim.
- The direct viewport runs are headless browser viewports, not physical-device checks.
- No report is made for IFC import because no IFC importer exists in this web lane.
- Existing C/T register pins and the five new D re-proofs require the chief's register update; this branch does not edit it.
- Jev content-review receipt is recorded separately; it is not owner approval. The register remains unchecked and the chief owns its update.
