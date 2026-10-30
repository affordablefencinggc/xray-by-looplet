# D-03 re-proof (w-editor): the I-14 harness corrected for the Unicode PDF font, and the one re-run of D-03

Run date: 2026-10-30 (local).
Code under test: `db27320df802f82f52f891bbecbc422c7c2b500b` (the integration tip of wave 33) on `feature/editor-d03-harness` (clone C:/repos/xray-engine-w-editor). No source file changed on this branch: the tracked tree was clean for the green run and after the red run (the one source file broken for the red run was put back byte for byte).
Result: PASS at desktop 1280x800 and tablet 834x1112 (34 recorded checks, 12 captures); the red run fails at the corrected check at both sizes.

## Why this exists

D-03 lists `ArchitectSheets.tsx`, which the D-12 boundaries branch changed, so its proof expired. D-03's re-proof is the I-14 conversion-report harness (`proof/growth/2026-10-29-exchange-i14/`). On the current app that harness fails at its check "pdf-report-says-the-name-will-print-with-a-question-mark": it types the design name "K\u014dwhai studio" (with a macron) and expected the sheet PDF report to list the name as printing with a question mark, and the exported PDF to read "K?whai studio". Since the Unicode PDF font (wave 10) the sheet PDF draws the macron, so the report lists only the editable design as lost, and the PDF reads "K\u014dwhai studio". The harness's expectation was out of date; the app is right. This branch did not cause the failure (it also fails on the integration tip's predecessor).

## What was changed in the harness (a copy, the 2026-10-29 package is untouched)

`browser/i14-conversion-reports.mjs` is the 2026-10-29 harness copied here (`verify/` readers copied unchanged, `diff -rq` equal) with four edits, each marked in the file:
1. the check "pdf-report-says-the-name-will-print-with-a-question-mark" is now "pdf-report-lists-no-lost-character-for-a-name-the-font-draws": the PDF report's lost entries are exactly the editable design and there is no "characters" entry;
2. the check "pdf-file-prints-the-name-as-the-report-said" is now "pdf-file-prints-the-name-as-typed-with-its-macron": the PDF read back with PyMuPDF holds "K\u014dwhai studio" on one page and no "K?whai";
3. the notice after the PDF export is expected to read "Exported A-101.pdf. PDF export does not carry: the editable X-Ray design." (it no longer ends ", 1 text.");
4. the capture caption of 05-pdf-report.png says what it now shows.
Everything else (the IFC, DXF and DWG reports, each compared with the saved design and read back with web-ifc, ezdxf and PyMuPDF) is as it was.

## Red run: the new expectation fails if the report still lists the macron as lost

`conversionReport.ts` line 131 (`const unprintable = [...texts].filter((t) => printable(t) !== t.normalize("NFC"))`) was changed to also count any text with the macron, which is what the old report said. Command: `node proof/growth/2026-10-30-w-editor-d03-i14-unicode/browser/i14-conversion-reports.mjs --base=http://127.0.0.1:8127/ --expect-red --tag=macron-listed-lost`. Result: "I-14 red run failed as expected at every viewport", both sizes failing at "pdf-report-lists-no-lost-character-for-a-name-the-font-draws", the page then showing the broken report ("1 text: the PDF font has no glyph for some characters ..."). Evidence `browser/i14-conversion-reports-red-macron-listed-lost.json`, capture `runs-red-macron-listed-lost/<size>/red-at-the-failed-check.png` (opened: desktop shows the "1 text" line under Does not carry). The file was put back and `git status` shows no tracked change.

## Green run

Command: `node proof/growth/2026-10-30-w-editor-d03-i14-unicode/browser/i14-conversion-reports.mjs --base=http://127.0.0.1:8127/` (this clone's own vite dev server on port 8127, warmed first, headless Chromium, temp folder inside the clone). Console `browser/i14-conversion-reports.log`: "I-14 PASS: 34 checks, 12 captures". Evidence `browser/i14-conversion-reports.json` (commit `db27320df`, clean source tree, 0 browser errors, readers web-ifc, ezdxf 1.4.4, PyMuPDF 1.28.2).

Captures (12 in `runs/`), opened and read: desktop 02-report-ifc (IFC keeps 1 storey, 5 walls, 2 doors, 1 window, 1 slab, 1 roof; does not carry 2 room tags, 4 dimensions, 4 grid lines, hinge side and swing of 2 doors, 1 drawing sheet), desktop 05-pdf-report and tablet 05-pdf-report (PDF keeps 1 viewport and the title block; Does not carry: only "The editable X-Ray design"), desktop 06-after-pdf-export and tablet 06-after-pdf-export (the notice "Exported A-101.pdf. PDF export does not carry: the editable X-Ray design."), tablet 04-after-dxf-export (the DXF notice and its report). The tablet 05 sheet shows the title block reading "K\u014dwhai studio". The remaining captures (01 and 03 at both sizes, 02 and 04 at the other size) are the unchanged DXF and IFC steps; the checks they carry passed.

## Proposed register wording

D-03 remains verified on code commit `db27320df802f82f52f891bbecbc422c7c2b500b`. Authored drawing sheets (add, duplicate, archive, reorder, issue) behave as before; the I-14 conversion-report harness that D-03 uses was updated because the sheet PDF now draws a macron.

Pin: Code commit `db27320df802f82f52f891bbecbc422c7c2b500b`. Code: `src/studio/architect/authoredSheetSet.ts`; `src/studio/architect/ArchitectSheets.tsx`; `src/studio/architect/authoredSheetSet.test.ts`. Re-proof: `proof/growth/2026-10-30-w-editor-d03-i14-unicode/README.md`.

Limit: this is a headless development-browser proof on synthetic geometry. It makes no production, native, or hardware claim. Jev review is pending and nothing here claims approval.
