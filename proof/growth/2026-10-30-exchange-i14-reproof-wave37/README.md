# I-14 issued PDF reproof, wave 37

Branch: feature/exchange-i14-issued-reports
Code commit: 2ca7a7f1b453597380fcf238dbf86e4f252a7fce
Integration merged: fc71102a1 (wave 37)
Requested row state: retain partial. The current register row in public/industry-coverage/requirements.csv is state `partial`, checked `no`. This branch did not edit the register or checklist; the chief retains those actions.

## Change and remaining boundary

- Issue-set PDF reports are built from the reviewed frozen project snapshot, selected sheet order and saved callout data.
- Recreated historical-sheet reports use the saved issue snapshot and identify the issue, revision, status, typed sign-off and frozen callouts that the same export redraws.
- The issue-set report counts register, selected pages, viewports, title blocks, callouts when present, and detected unsupported text. The export notice reports the same detected losses.
- I-14 remains partial: this web lane has no IFC importer/report; the native desktop DWG translator was not run; loss coverage does not establish every property a receiving application may expect.
- Synthetic design only. No production, native translator or hardware claim.

Code: src/studio/architect/ArchitectSheets.tsx; src/studio/architect/issuedConversionReport.ts.
Tests: src/studio/architect/issuedCallouts.test.ts; src/studio/architect/issuedConversionReport.test.ts. The new report suite must be added by the chief to scripts/src-test-files.json; this branch did not edit that file.

## Test and browser evidence

The new callout-count assertion first failed because the report did not count the frozen callout (undefined, expected 1). Removing the callout count again made the focused suite fail. The fixed focused suite passes 9/9; see tests/issued-report-focused.log and tests/red-missing-historical-callout-count.log.

The independent PDF reader is pdfjs-dist. The browser run reads six exported PDFs: issue-set PDFs contain one register plus the selected sheet pages; recreated historical PDFs contain one sheet. The synthetic unsupported purpose character is reported and independently read as a replacement question mark.

Green browser: 39/39 checks at desktop 1280x800, tablet 834x1112 and phone 390x844; 0 uncaught browser errors. The deliberate wrong-report-name mutation fails the expected check at all three viewports. The original source was restored. See browser/issued-reports.json and browser/issued-reports-red-wrong-issue-report-name-wave37.json.

Captures: 14 green and 3 expected-red. All were opened and read. The multi-view audit is look-only; takeover was not used.
- Desktop: the issue report and export controls are visible without overlap at 1280x800. Capture: runs/desktop-1280x800/01-issue-set-report.png.
- Phone: the 390x844 device frame shows the read-only session lease because the desktop tab holds the project lease. The direct 390x844 flow passed. Capture: runs/desktop-1280x800/mva/issue-preview-phone.png.
- Tablet: the 820x1180 device frame shows the same read-only lease. The direct 834x1112 flow passed. Capture: runs/desktop-1280x800/mva/issue-preview-tablet.png.

## Five expired-row reproofs

Each reproof uses an unchanged copied browser harness and the code tip above. All 58 captures were opened and read; results have 0 browser errors. D-13 uses the newest wave-37 harness (SHA-256 checked against the w-editor D-13-C package).

| Row | Checks | Captures | Result | README |
|---|---:|---:|---|---|
| D-03 | 8 | 10 | PASS | proof/growth/2026-10-30-exchange-i14-reproof-D-03-wave37/README.md |
| D-07 | 12 | 10 | PASS | proof/growth/2026-10-30-exchange-i14-reproof-D-07-wave37/README.md |
| D-08 | 8 | 6 | PASS | proof/growth/2026-10-30-exchange-i14-reproof-D-08-wave37/README.md |
| D-13 | 12 | 18 | PASS | proof/growth/2026-10-30-exchange-i14-reproof-D-13-wave37/README.md |
| D-15 | 12 | 14 | PASS | proof/growth/2026-10-30-exchange-i14-reproof-D-15-wave37/README.md |

## Gates

- Registered source-test batches: 5,774 tests; 5,773 pass, 1 skipped, 0 fail (tests/source-tests-registered-final.log). The standard runner exits 1 because the chief-owned manifest omits issuedConversionReport.test.ts (tests/source-tests.log). The two focused suites pass 9/9.
- npx tsc --noEmit: exit 0 (tests/tsc-final.log).
- npm run build: exit 0 (tests/build-final.log); database migration skipped because DATABASE_URL is unset.
- Planning suites: 70/70 (tests/planning-tests-wave37.log).
- Expiry checks: both commands exit 0. 20 verified pricing rows are current. Of 56 ticked rows outside pricing, 51 are current and five D rows are expired by the code pin but freshly re-proved here; the chief must re-pin them. See tests/proof-expiry-wave37.log and tests/proof-expiry-register-wave37.log.

## Proposed register wording

Keep I-14 at state `partial`, checked `no`, as currently recorded in public/industry-coverage/requirements.csv. This branch makes no register change. The issue-set PDF report names its reviewed register, selected sheets, saved layouts and callouts, and detected unsupported text; a recreated historical sheet report names its saved issue and states that it is a recreation, including frozen callouts when present. The proof covers synthetic issue/export flows in this web lane only. IFC import, native translated DWG readback and comprehensive receiving-application property loss detection remain open.

Pin: Code commit 2ca7a7f1b453597380fcf238dbf86e4f252a7fce. Code: src/studio/architect/ArchitectSheets.tsx; src/studio/architect/issuedConversionReport.ts. Reproof packages and row-specific pins: the five README paths above.

