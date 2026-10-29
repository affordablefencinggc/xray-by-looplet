# I-01 current-tip DXF independent-reader reproof

Date: 2026-10-30
Row: I-01 proof-only; state remains partial and unchecked.
Integration/code pin: b614b730c6094de2b12fa9868b89c87b63eecc19.
Feature branch: feature/exchange-i01-current-reread.
No product source, test manifest, register, coverage or package files changed in this branch.

## Boundary and result

The earlier I-01 independent-reader proof was pinned to 5efd0b7d. Later integration changed the CAD exchange UI and its import/report flows. This re-run uses the current integration tip and exercises the current export buttons. It does not change the remaining CAD-layer boundary.

The design is the synthetic "Courtyard studio / demonstration": one Ground level, five walls, two doors, one window, one slab, one roof, and the room names STUDIO and WORKSHOP. The downloaded DXF is read by ezdxf 1.4.4, independent of the application's dxf-parser:

- DXF version AC1027; $INSUNITS is 4, which ezdxf reports as millimetres.
- ezdxf audit: 0 errors.
- Every drawn entity is on LEVEL_Ground. The layer table also contains the default 0 and Defpoints layers. This is still one drawing layer per level, not author-defined CAD layers.
- Exported types: LINE 186, LWPOLYLINE 15, TEXT 20, ARC 2, CIRCLE 4. Hand sum: 186 + 15 + 20 + 2 + 4 = 227 entities.
- All 10 wall endpoints match the source design and lie inside ezdxf's drawing extents. The source endpoints are (0,0)-(9000,0), (9000,0)-(9000,6000), (9000,6000)-(0,6000), (0,6000)-(0,0), and (6000,0)-(6000,6000), all in mm. Hand lengths: 9 + 6 + 9 + 6 + 6 = 36 m total wall centreline.
- Hand check of the displayed plan dimensions: 9000 mm = 9 m; 6000 mm = 6 m. The reader's overall extents are [-1160,-7000] to [10000,1160] mm and include dimensions/annotations; the wall endpoints themselves bound 0..9000 by 0..6000 mm.
- The room labels STUDIO and WORKSHOP are present as text. The DXF's visible annotation and entity counts are not treated as wall counts.

The existing combined browser harness also reads IFC with web-ifc; that is supplementary evidence only. This delivery is for I-01, not I-03.

## Browser journey

The browser/i-exchange.mjs harness runs a fresh headless Chrome context at each size, loads only the synthetic demonstration, and uses real input events: pointer click on Export DXF; real Tab navigation and Enter to activate Export IFC. The independent reader reads the actual downloaded DXF file, with expectations taken from the stored design. Each viewport has 3 passing checks (DXF independent read, supplementary IFC independent read, no export error), no browser console/page errors, and the result records the full expected wall endpoints and the independent DXF summary.

Green runs: desktop 1280x800, tablet 834x1112, and supplemental phone 390x844. The required desktop/tablet captures are under runs/desktop-1280x800/ and runs/tablet-834x1112/; the phone captures are under runs/phone-390x844/. The phone layout wraps Export IFC to a second row while keeping the exchange controls visible. After export, the current UI notice lists losses: heights of 5 walls and 1 roof, 5 dashed lines, 4 dimensions, fill colours of 6 walls and slabs, and 1 drawing sheet.

A separate expected-red control intentionally changes only the test expectation from millimetres (4) to units value 3. The independent reader still reports 4; each run exits 1 at that assertion as expected. It does not alter application source. Logs and result JSONs are in browser/expected-red-*.log and browser/i-exchange-expected-red-*.json; red captures are under runs-red-wrong-units/.

The multi-view audit used the local multi-view-audit skill injection on the desktop view and captured the same page with its phone and tablet frames under mva/. The injected iframe reports "Project is currently open in another window (Read-Only Mode)" because the preview frame shares the page's project lease. The look-only rule was followed; no Take Over action was used. The direct isolated 834x1112 and 390x844 runs above show the actual export controls at those widths.

All 14 final PNG captures were opened and read; see capture-review.md. The JSON records file hashes and browser errors.

## Gates

All gates ran at code pin b614b730c6094de2b12fa9868b89c87b63eecc19; this branch changes evidence only.

- node scripts/run-src-tests.mjs: exit 0; 5519 tests, 5518 pass, 1 skipped, 0 failed.
- npx tsc --noEmit: exit 0.
- npm run build: exit 0. Existing chunk-size and ineffective-dynamic-import warnings remain warnings.
- node --test over the tracked planning suites: 70/70 pass.
- node scripts/proof-expiry.mjs: exit 0; 18 verified rows current, 0 expired, 0 unpinned.
- node scripts/proof-expiry.mjs --register: exit 0; 51 ticked rows outside the pricing package current, 0 expired.

The source gate, typecheck, build, planning and expiry logs and the exact planning file list are under gates/. Expiry found no ticked row newly expired by this proof-only branch.

## Proposed register wording

Keep I-01 partial and unchecked. At code commit b614b730c6094de2b12fa9868b89c87b63eecc19, the current DXF export was downloaded by a real pointer click and independently read by ezdxf 1.4.4 at desktop 1280x800 and tablet 834x1112; the supplemental IFC export was activated by real Tab and Enter keys. The 9 m by 6 m, five-wall synthetic plan has DXF units set to millimetres, zero audit errors, 227 supported entities on the declared LEVEL_Ground layer, correct wall endpoints and both room names as text. Supplemental phone run: 390x844. Still open: the export assigns one layer per level; author-defined CAD layers await the C-06 layer model. This proof does not claim desktop CAD application validation.

Limits: this reproof exercises DXF export only; it does not repeat the DXF import journey or validate the file in an installed CAD application. The combined harness reads IFC as a side check, not an I-03 delivery. No production, native-app or hardware claim.


