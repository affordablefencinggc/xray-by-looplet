# I-05 LandXML 1.2 exchange - partial implementation proof

## Delivery boundary

Row: **I-05 LandXML import/export**.
Branch: `feature/exchange-i05-landxml-codex1-1031`.
Code commits: `c2a184cabb5df98f87c667a12531cc3cb5115a7c` and `811c74cbf2ebc4ca5d9b67a37e09cacc5620cb2b`.
The code is committed. Source files changed: `src/studio/architect/ArchitectCadExchange.tsx`, `src/studio/architect/architect.css`, `src/studio/architect/landXmlExchange.ts`, `src/studio/architect/landXmlExchange.test.ts`, `src/studio/architect/model.ts`, `src/studio/exportLog.ts` and `src/studio/exportLog.test.ts`. The current register wording remains gap; this proof proposes partial coverage for the chief to assess. No register or row state was edited.

This implements a deliberately limited LandXML 1.2 exchange subset:

- Straight horizontal alignments and TIN surfaces can be imported into the project and exported.
- Declared linear units are converted to project millimetres on import. Export uses metric metres and LandXML Northing/Easting coordinate order.
- A confirmation review names imported counts, says existing LandXML data is retained, and reports omitted vertical profiles. A vertical profile does not block importing its supported horizontal alignment.
- Existing project civil data is saved with the design. LandXML exports are recorded in the export log as `architect-landxml`.
- The parser rejects DTD/entity declarations, oversized or malformed files, invalid/non-finite coordinates, invalid point references, duplicate IDs and degenerate TIN faces. It reads every `Faces` collection for a TIN.
- Alignment continuity uses a 1e-6 mm join tolerance; length mismatch is checked to 0.01 mm. Unit conversion includes US survey feet as 1200/3937 metres.

The UI states the scope before import. This is not complete LandXML interchange: vertical profiles, curved alignments, grid surfaces, non-civil project sections and coordinate-system reprojection are not implemented. The imported coordinate values are converted by unit only; no geospatial datum or coordinate transformation is applied. These boundaries should remain in the row wording.

## Test-first history

Test-first evidence in this package includes a deliberate break that restored the 1 mm join tolerance: the 0.5 mm gap test failed with `Missing expected exception` (see `tests/break-fix-red.log`). The first browser layout run recorded a 15.9 px summary, 43 px import control and 30 px export control, then failed the 44 px tablet touch-target check (see `tests/browser-mobile-first-red.log`). The final suite adds regression tests for unsupported profiles, later TIN Faces groups, vertical 3D faces, 0.5 mm joins, sub-millimetre segments, length mismatch, direction precision and non-finite exponent precision; the final focused run passes 40/40.

The first browser layout check also went red: the LandXML section summary measured 15.9 px, import 43 px and export 30 px. The final CSS gives each control a 44 px minimum height. The current browser report confirms 44 px for all three at tablet and phone sizes.

## I-05 proof

- Focused source suites: `node --experimental-strip-types --test src/studio/architect/landXmlExchange.test.ts src/studio/exportLog.test.ts` - 40 passed, 0 failed.
- Full manifest-listed source coverage: the unchanged manifest lists 564 suites. The isolated 40-file batches ran 5,789 tests: 5,788 passed, 1 skipped, 0 failed. The new LandXML suite is run separately above.
- The official `node scripts/run-src-tests.mjs` preflight exits 1 because chief-owned `scripts/src-test-files.json` does not list `src/studio/architect/landXmlExchange.test.ts`. That manifest was not edited. See `tests/source-runner-final.log`; list the new suite when the chief next updates the manifest.
- `npx tsc --noEmit`: passed.
- `npm run build`: passed. The build's migration step skipped because `DATABASE_URL` was unset.
- Planning suites: 70 passed, 0 failed.

Global source-batch, TypeScript and build results describe the working tree at run time, which also contained separate uncommitted I-08 edits to `src/studio/architect/ArchitectSheets.scope.test.ts`, `src/studio/architect/ArchitectSheets.tsx`, `src/studio/architect/issuedDrawingPdf.ts`, `src/studio/architect/sheetExport.test.ts` and untracked `src/studio/architect/sheetImageExport.ts`. None of those paths is included in this I-05 proof commit. The focused I-05 suites, browser journey and XML readback are recorded for the I-05 behavior.

Browser journey: `browser/landxml-proof.mjs`, headless Chromium, real file-picker, pointer and keyboard events.

| View | Checks | Result |
| --- | ---: | --- |
| Desktop 1280x800 | 15 | pass |
| Tablet 834x1112 | 18 | pass |
| Phone 390x844 | 18 | pass |

All three runs have zero console errors, uncaught page errors, failed requests and horizontal overflow. The keyboard path reaches the confirmation button; Enter confirms. The green fixture imports one 1.5 m straight alignment and one TIN, retains the alignment when its vertical profile is omitted, survives reload, and exports a downloadable LandXML file. The expected-red DTD/entity fixture is refused before confirmation and leaves the saved counts unchanged. Its error is visible in each `05-expected-red.png` capture.

Every direct capture was opened and read (15 screenshots total across the three direct viewports). The phone and tablet MVA overlay captures were also opened and read. The overlay's embedded app shows the existing workspace lock, "Project is currently open in another window (Read-Only Mode)", so it does not independently show the LandXML panel in the device frame. The feature journey itself passed at desktop, tablet and phone sizes. See `browser/landxml-mva.json` and `runs/multi-view/`.

Independent arithmetic and export readback:

- Input alignment start N=100 m, E=200 m and end N=100 m, E=201.5 m gives project X=200000 mm, Y=100000 mm at the start and a 1500 mm segment.
- TIN point N=100, E=200, Z=3 m becomes X=200000, Y=100000, Z=3000 mm. The other two fixture points independently read back as (210000,100000,4000) and (200000,110000,5000) mm.
- One US survey foot converts as `(1200/3937)*1000 = 304.8006096... mm`, not 304.8 mm.
- Python's standard-library XML reader independently parses each of the three browser downloads as LandXML 1.2, checks station 100 m and length 1.5 m, verifies Northing/Easting order, all TIN points and both one-based face index orders, confirms the three viewport exports are byte-identical, and confirms the unsupported profile is omitted as reported. See `tests/independent-xml-readback-final.log`.

The current user-facing boundary text and content are visible in the review/import captures and asserted by the browser report. Source files are listed in the two code commits; the additional focused test file is `src/studio/architect/landXmlExchange.test.ts`.

## Expiry re-proofs on this branch

After the code commits, `node scripts/proof-expiry.mjs` flagged R-02 and X-07; `node scripts/proof-expiry.mjs --register` also flagged C-05, C-06 and C-10. Each was re-run on code tip `811c74cbf2ebc4ca5d9b67a37e09cacc5620cb2b` using its existing browser harness copied unchanged. The fresh run results and pins are in:

- [C-05](../2026-10-31-c05-current-tip-i05/README.md) - 92/92 checks, 10 captures.
- [C-06](../2026-10-31-c06-current-tip-i05/README.md) - 128/128 checks, 16 captures.
- [C-10](../2026-10-31-c10-current-tip-i05/README.md) - 86/86 checks, 14 captures.
- [R-02](../2026-10-31-r02-current-tip-i05/README.md) - 106 checks, 38 captures.
- [X-07](../2026-10-31-x07-current-tip-i05/README.md) - 24 checks, 4 captures.

Every fresh capture from those five re-proofs was opened and read. Final expiry rerun: the default gate reports 18/20 verified rows current and 2 expired (R-02, X-07); `--register` reports 53/56 ticked rows current and 3 expired (C-05, C-06, C-10). The commands exit 1 while those old pins remain, even though fresh same-branch proofs for all five rows are supplied above. The chief must re-pin them; no register file or the other lane's active C-06 claim was touched.

## Proposed register wording

**Partial:** Imports and exports LandXML 1.2 straight horizontal alignments and TIN surfaces; converts declared linear units to project millimetres and writes metric metres in Northing/Easting order. The review reports omitted vertical profiles. Curved alignments, vertical profiles, grid surfaces, non-civil sections and coordinate-system transformations are outside this subset.

This is browser-development evidence with synthetic inputs. It makes no production, native, hardware, engineering or construction-safety claim. A Jev review receipt: `C:\repos\xray-coordination\jev-reviews\2026-10-31-codex1-i05-delivery-receipt-r2.json`. This is reviewer feedback and does not replace the chief's row decision.
