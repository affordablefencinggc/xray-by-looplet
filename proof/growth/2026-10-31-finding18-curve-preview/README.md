# Finding 18: curve objects in the CAD import preview

Code tested: a5cfc24b16ef46c18b15273cf18c345da6a68b5f, on feature/exchange-finding18-curve-preview from integration dfcd89015. Test-first commit fa6d195cc; fix a5cfc24b1. Source: src/studio/architect/importPreview.ts and importPreview.test.ts. No new suite or manifest edit.

The importer already retained marked polylines and supported cubic splines, but the preview omitted their object counts; reference previews also omitted their drawing. The preview now lists nonzero polyline and spline object counts, draws their segments within the existing spline tolerance, includes them in the extent and counts them in the current-design replacement description. Tests use actual exportDxf/importDxf round trips, including an edited DXF that discards the embedded design. One polyline counts as one object regardless of segment count.

Executed evidence:

- tests/first-red.log: 9 pass, 2 fail, omitted curve count; tests/deliberate-red.log repeats the failure with the old implementation. Restored focused suite: 11/11.
- browser/green.json: desktop 13 direct checks plus 2 look-only frame checks; tablet 13 direct checks, all pass. Both unchanged and edited DXF previews show 1 polyline and 1 spline. Cancel preserves the design bytes; confirmed edited import and reload retain both curves. Zero recorded browser errors or horizontal page overflow.
- browser/expected-red.json: the old implementation fails design-curve-counts at both sizes. Source restored byte for byte; SHA-256 59dd9a0c7d79e9e3b27e90c6ccc9c421badd8c77d58088fc733e39a71eadf045.
- Official source gate: 5847 pass, 1 skip, 0 fail (5848 total). Exact npx tsc --noEmit and npm run build exit 0; build runs under a Windows Job Object hard CPU cap of 20 percent, database migration skipped because DATABASE_URL is unset. Planning 34/34. Raw commands, exit records and logs in tests/.
- Default expiry 20/20 current; register expiry 57/57 current. No ticked row expired. No register, coverage, test-manifest or dependency edit; no install.

All eight captures were individually opened and filed in the screenshot library; tests/summary.json lists paths and SHA-256 values. The red desktop/tablet captures omit the curve count labels. Green design and reference captures at desktop/tablet show both labels and both curves. Desktop reference confirmation needs scrolling near its bottom; the real confirm action succeeded. The phone and tablet simultaneous frames show the single-writer Read-Only Mode notice. No embedded-frame feature acceptance is claimed. Direct desktop and tablet feature journeys passed. Phone feature use is not claimed.

Proposed register update (chief only): I-13 stays partial; CAD DXF import preview now includes supported curve object counts and geometry for unchanged and edited X-Ray drawings. DWG translator and other format boundaries remain outside this proof. No production, native, hardware or engineering claim.

Step record: [finding18](steps/finding18.md).
