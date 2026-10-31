# I-05 LandXML: delivery on integration dfcd89015

Branch feature/exchange-i05-landxml-codex1-1031 in C:/repos/xray-engine-codex-1. Existing implementation commits c2a184cabb5df98f87c667a12531cc3cb5115a7c and 811c74cbf2ebc4ca5d9b67a37e09cacc5620cb2b; integration dfcd89015 merged without rebase at 4b234c12c3f5c65dc1f29544157405c3636a0a23. No implementation source changes were needed for this merge. Fresh journeys and gates establish the combined tree. Later commits contain proof only.

**Chief action:** register src/studio/architect/landXmlExchange.test.ts in scripts/src-test-files.json, re-gate, merge and apply the five fresh proof pins below. The worker did not edit the manifest, register or coverage.

Supported scope remains partial: LandXML 1.2 straight horizontal alignments and TIN surfaces; declared linear units convert to project millimetres, exports use metric metres in Northing/Easting order. Coordinates retain their numeric values; no datum/reprojection transformation is applied. Curved alignments, vertical profiles, grid surfaces and non-civil sections are outside this subset. Omitted vertical profiles are reported before confirmation and after import. The prior implementation and red history remain in ../2026-10-31-exchange-i05-landxml/README.md.

Fresh executed checks:

- Focused LandXML/export log suites: 40/40. Deliberately restoring the old 1 mm join tolerance fails the 0.5 mm gap test; restored bytes pass 40/40. This merge changes no implementation source, so no new source feature is claimed.
- Official node scripts/run-src-tests.mjs exits 1 before running suites because src/studio/architect/landXmlExchange.test.ts is not listed in the chief-owned manifest. Its listed 571 suites were executed separately in the same 40-file batches: 5845 pass, 1 skip, 0 fail (5846 total). The 40 focused tests include exportLog tests already in those batches, so those totals must not be added.
- Exact npx tsc --noEmit exit 0; build exit 0 with verified Windows Job Object hard CPU cap 20 percent; migration skipped because DATABASE_URL is unset. Planning 34/34.
- Direct browser green: desktop 15/15, tablet 18/18, phone 18/18, real pointer/file-picker and keyboard events, zero console/page/failed-request errors and page overflow. A deliberate importer-report break changes the review to Add 0 alignment(s); the browser catches it at desktop and tablet. The parser is restored byte for byte (tests/browser-restoration.json).
- The independent Python XML reader verifies all three actual downloads: 1.5 m alignment, station 100 m, N/E coordinates (100,200) to (100,201.5), TIN points and both face orders, unsupported profile omitted, and byte-identical viewport exports. Arithmetic: E 200 m -> X 200000 mm, N 100 m -> Y 100000 mm; 201.5-200=1.5 m -> 1500 mm. One US survey foot =1200/3937 m=304.8006096... mm, separately covered by source tests.

The simultaneous desktop+phone and desktop+tablet audit is look-only; the frame shows the single-writer read-only notice, not the feature panel. Direct journeys supply device feature evidence. Every fresh capture was individually opened and its hash found in the library. There are 19 I-05 captures and 90 adjacent captures, 109 total. Some reload screenshots crop the stored-count sentence below the footer; the executed DOM assertion verifies it. Screenshots show the civil data status rather than a plotted civil model.

Expiry: default 18/20 current, R-02 and X-07 expired; register 54/57 current, C-05 C-06 C-10 expired. Fresh unchanged harnesses and exact pin lines are supplied for all five (the scans still report old pins until the chief updates them):

- [C-05](../2026-10-31-i05-dfcd-reprove-C-05/README.md): 92/92 checks; 10 captures.
- [C-06](../2026-10-31-i05-dfcd-reprove-C-06/README.md): 182/182 checks; 24 captures.
- [C-10](../2026-10-31-i05-dfcd-reprove-C-10/README.md): 86/86 checks; 14 captures.
- [R-02](../2026-10-31-i05-dfcd-reprove-R-02/README.md): 106/106 checks; 38 captures.
- [X-07](../2026-10-31-i05-dfcd-reprove-X-07/README.md): 24/24 checks; 4 captures.

Two C-05 launch attempts encountered a refused server connection and are retained under browser/attempt-* in its package; the fresh final run passed. A proof checkpoint advanced HEAD after that run and paused the orchestration; resumed harnesses ran against identical source bytes. No code-combination defect is inferred from those startup attempts.

Proposed register wording (chief only): I-05 partial, supports the LandXML subset and explicit omissions above. Independent browser-download XML readback is established for synthetic fixtures; another CAD application's import is untested. No production, native, hardware, customer-data or engineering claim. Jev review pending in the register. No packages installed.

Named step: [I-05](steps/I-05.md). Executed receipts and counts: tests/summary.json. Raw logs: tests/. Old captures were retained in their original packages; this folder is a fresh run.

Supplement: [fresh Cancel, authored/civil retention and second-import proof](../2026-10-31-i05-retention-proof/README.md), 24 additional direct browser checks plus two look-only MVA checks, 10 additional opened captures, independent readback of both two-alignment/two-TIN exports. Total fresh campaign captures now 119; the 109 count above describes the base pass. Source unchanged.
