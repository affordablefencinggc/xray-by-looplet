# D-07 re-proof (w-editor): title blocks and templates

Run date: 2026-10-30 (local).
Code under test: `b8b5a4f1e720d0628f918559c4960eb109fdf9aa` on `feature/editor-inspector-curves` (clone C:/repos/xray-engine-w-editor), based on the integration tip 7683fbe5d (wave 29). The run recorded a clean source tree and 0 browser errors.
Result: PASS at desktop 1280x800 and tablet 834x1112 (6 at desktop, 6 at tablet recorded checks).

## Why this re-run

This branch changed ArchitectInspector.tsx (a selected polyline or spline is headed Polyline or Spline in the studio's inspector, which now holds the curve editor; it said Design settings). That file is listed by D-07, so the row's proof expired; this is the one re-run of it, with the harness unchanged. This harness works on the drawing sheet and its fields in the Drawing sheets tab, which has its own inspector; no polyline or spline exists in its design and the studio's inspector is not on that tab, so it does not reach the changed code. What it shows is that the sheet, the title block and its PDFs are exactly as they were. The changed behaviour is proved in the browser by proof/growth/2026-10-30-inspector-curves/ (polyline and spline scenarios).

## Harness and evidence

The browser harness is copied unchanged from `proof/growth/2026-10-29-wave13-reprove-D-07/browser/d07-title-blocks.mjs` (SHA-256 `480d6bad0a527ff8899aab7b0bdf6b012d77ccdfd71dc63330b3f9ee2f811bb5`); it is byte for byte equal to that copy. It works on the drawing sheet in the real Sheets panel: the typed name, address and revision B update the title block ("A-101 / REV B / A3"); a 145 character name and a 278 character address are shortened with an ellipsis and end before the sheet number; the A3 PDF page is 1191 x 842 pt, carries "A-101 | REV B | A3" and the shortened name and address; on A1 (2384 x 1684 pt) the full text fits and the PDF reads "A-101 | REV B | A1"; the values persist after a reload.

Command: `node proof/growth/2026-10-30-w-editor-reprove-D-07/browser/d07-title-blocks.mjs http://127.0.0.1:8127/` (this clone's own vite dev server on port 8127, restarted after the last source edit, headless Chrome profile in a scratch temp folder, tracked tree clean). Console output: `browser/d07-title-blocks.log`.
JSON: `browser/d07-title-blocks.json`. It records the full code commit, a clean source tree, both viewports, the checks and the screenshots.

## Comparison with the last run

The evidence JSON equals the previous run's (`proof/growth/2026-10-29-wave13-reprove-D-07/browser/d07-title-blocks.json`) with times, host, node version, ports, commits, hashes, random ids, dates dropped: no difference. All 5 desktop captures differ from the previous run's in two pixels each, at the same place (the check mark of "Saved on this device": anti-aliasing of the glyph; I cropped it and looked). The 5 tablet captures differ in layout from the wave 13 run's: the page is scrolled about 20 px differently and a "GeoJSON reference lines" section now sits under the exchange buttons (another chat's work, merged after wave 13); the title block reads "A-101 / REV B / A3" in both.

All 10 captures are in `runs/`. I opened and read desktop 02-long-values-a3 (the name and address end in an ellipsis before "A-101 / REV B / A3"), tablet 03-long-values-a1 (A1: the sheet fills the panel, revision B, A-101) and tablet 05-after-reload (REV B kept after the reload), the last one next to the previous run's capture. The other captures differ from the previous run's only as described above.

## Proposed register wording

D-07 remains verified on code commit `b8b5a4f1e720d0628f918559c4960eb109fdf9aa`. The title block takes the typed name, address and revision, shortens a long name and address with an ellipsis before the sheet number, and the A3 and A1 PDFs carry it. The studio's inspector now heads a selected polyline or spline Polyline or Spline and holds its editor (it said Design settings and the editor was a section of the drawing column); the drawing sheet and its title block are unchanged.

Pin: Code commit `b8b5a4f1e720d0628f918559c4960eb109fdf9aa`. Code: `src/studio/architect/titleBlock.ts`; `src/studio/architect/ArchitectSheets.tsx`; `src/studio/architect/ArchitectInspector.tsx`; `src/studio/architect/titleBlock.test.ts`. Re-proof: `proof/growth/2026-10-30-w-editor-reprove-D-07/README.md`. New behaviour: `proof/growth/2026-10-30-inspector-curves/README.md`.

Limit: this is a headless development-browser proof on synthetic geometry. It makes no production, native, or hardware claim. Jev review is pending and nothing here claims approval.
