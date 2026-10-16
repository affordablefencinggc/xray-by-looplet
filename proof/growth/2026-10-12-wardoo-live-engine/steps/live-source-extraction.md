# Live PDF source-outline engine

## Requirement and implementation

Reuse the existing Python/PDFium extraction code, not a saved model. An optional `wireframe` output on the existing local source endpoint returns a bounded full-page path scene. Default assistant inspection behaviour is preserved. The browser hashes the actual document bytes and validates returned hash/byte count/page/schema/path commands before drawing M/L/C/Z outlines.

Worker ownership remains busy until process close. One switched-page request can wait up to two seconds for a closing worker. UI hydration/sheet transitions coalesce for 250ms before spawning work. Abort, source mismatch, unsupported input, bounds and unavailable-engine failures never fall back to an example building. Output is explicitly partial 2D presentation in page points, not calibrated quantities or identified building elements.

## Actual source and executed evidence

Read-only original: `C:\Users\danie\Documents\LOT 31 WARDOO STREET REV H.pdf`.

SHA-256: `79126aaa2a59dfb835d840e9cbfb97225b2d905046ed6505db27aaabc191f59a`; 1,675,672 bytes; 14 pages.

Direct extractor run: 42,759 source paths and 143,625 source segments across 14 pages. Floor sheet 6: 5,495 paths / 15,487 segments. Roof sheet 10: 737 paths / 2,383 segments. These are **drawing primitive counts, not building quantities**.

18 Python tests passed. Real Node-to-Python bridge integration: 2 passed, zero skipped with `XRAY_SOURCE_ENGINE_TESTS=1`; covers live source output, preserved assistant schema, cancellation/replacement and incorrect-source rejection. TypeScript check r4 exited 0. Exact commands/logs/exits and source patch are retained in `C:\Users\danie\Documents\Codex\2026-10-03\qu\work\az-web-bundle-r2\xray-recovery-evidence\wardoo-live-engine-20261012`.

Screenshot `C:\Users\danie\Documents\Codex\2026-10-03\qu\work\az-web-bundle-r2\xray-recovery-evidence\wardoo-live-engine-20261012\browser-r6\wardoo-floor-comparison.png` was visually inspected: generated linework and the original PDF floor page are both visible. Text, images, fills, shading and explicitly clipped objects are not reproduced in the linework. This comparison is not an independent measurement audit.