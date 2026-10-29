# I-08 PDF, image and vector export: clipping, transparency and image export

Worker `w-exchange`, branch `feature/exchange-imports-exports`, own clone `C:\repos\xray-engine-w-assistant`. Proof only: no product code changed for this row (the code under test is integration plus this branch's I-14, Q-05 and I-13 commits, tip `679a3bd0`). The register was not edited: the wording at the end is a proposal for the chief. Synthetic design only (the demonstration design with one wall stretched to 40 m). Development browser only. Jev review is pending; nothing here is an approval.

## The named boundary

"The fonts are the standard-14 Helvetica face and are not embedded, clipping and transparency are asserted only because the sheet uses neither, and image export is not covered."

## What this run proves

Headless Chromium, fresh context per viewport, real pointer events (Backup, Restore with the file chooser, Confirm design change, Drawing sheets, the PDF report fold, Export vector PDF, the 3D view's PNG button), at 1280x800 and 834x1112, on the app's own dev server (port 8133). Journey `browser/i08-clip-and-image.mjs`, evidence `browser/i08-clip-and-image.json`; readers in `verify/`: PyMuPDF 1.28.2 and pikepdf 10.10.0 (not pdf-lib, which wrote the PDF), and PyMuPDF for the PNG (not the browser canvas that wrote it).

Green on `679a3bd0` with no uncommitted change to the source paths it exercises: **14 checks, 4 captures, PASS at both viewports**, zero browser errors.

- **Clipping is now exercised, not assumed.** The demonstration design is backed up with the Backup button; a copy whose first wall runs to (40000, 0) is restored with Restore and confirmed. At 1:50 on A3 the plan is far wider than the 396 x 235 mm viewport frame (12 mm from the top-left). The PDF report on Drawing sheets says "20 drawn elements: run past their viewport frame and are cut off at it" (I-14). In the exported PDF, rendered by PyMuPDF at 4x, the bands between the page border (8 mm) and the frame, left (8.6 to 11.4 mm) and right (408.6 to 411.4 mm), hold **0** dark pixels, and the frame holds 281,616: the wall that would run to the page edge stops at the frame. With the clip removed from `sheets.ts` (red run `no-clip`) the same bands hold 2,011 and 2,008 dark pixels.
- **Transparency**: pikepdf finds no soft mask and no constant alpha below 1 in any object of the file. The sheet still uses none; this is now read from the file rather than assumed.
- **Fonts**: PyMuPDF lists Helvetica, not embedded (type "n/a"), as before. Not changed here: embedding a Unicode font is w-editor's current work (Daniel's decision of 2026-10-29).
- **Image export**: the 3D view's PNG button (R-14) saves a PNG that PyMuPDF decodes: 472 x 462 at desktop and 583 x 381 at tablet, 172 and 224 distinct colours in the picture area, and the footer strip is the composer's paper colour (#f2ede3) across its whole width. Opened: the stretched building with the footer "Courtyard studio / demonstration / drawing revision A", "Ground (FFL 0.000 m) / 5 walls, 3 openings / roof shown" and the not-for-construction line.

Captures (`runs/<viewport>/`), each opened and read: `01` the PDF report naming the 20 cut-off elements; `02` the 3D view with the PNG button; and the downloaded files in `runs/<viewport>/files/` (the PDF, rendered and read: the drawing ends at the frame on both sides; the PNG, opened).

### Red runs (each fails at BOTH viewports)

| Tag | Break | What failed |
|---|---|---|
| `no-clip` | `sheets.ts`: the viewport clip rectangle removed (a local edit, restored at once; `sheets.ts` is not changed by this branch) | no-ink-outside-the-viewport-frame: 2,011 and 2,008 dark pixels in the bands |
| `no-clip-report` | `conversionReport.ts`: cut-off elements not counted | the-pdf-report-says-drawing-is-cut-off-at-the-frame: no entry |

Each keeps `runs-red-<tag>/<viewport>/red-at-the-failed-check.png` (all four opened) and `browser/i08-clip-and-image-red-<tag>.json`.

## Gates

No source file changed since `d86e0854`, where the gates ran for I-13 (`proof/growth/2026-10-29-exchange-i13/tests/`: 5,075 of 5,076 source tests, tsc 0, build 0, planning 34 of 34, no ticked row newly expired).

## Proposed register wording (I-08 stays partial)

Remaining: Partial. Clipping is now exercised: a design wider than its viewport at 1:50 is reported on Drawing sheets as cut off at the frame, and in the exported PDF rendered by MuPDF no ink lies between the page border and the frame while the drawing fills the frame (red when the clip is removed); pikepdf finds no soft mask or alpha below 1 in the file; the 3D view's PNG export decodes as a real picture with its labelled footer, at 1280x800 and 834x1112 (`proof/growth/2026-10-29-exchange-i08/README.md`). Still open: the sheet fonts are standard-14 Helvetica and not embedded (a Unicode font is being embedded in w-editor's lane), there is no sheet image (PNG or SVG) export, and transparency is checked as absent, not rendered, because the sheet uses none.

## Limits

- Transparency rendering is not proved because nothing in the sheet is transparent; the check is that the file declares none.
- The PNG check is of the 3D view only; the drawing sheet has no image export.
- The clip check samples two vertical bands; ink above the frame or below it (towards the title block) is not separately measured, and the rendered page was read by eye: the drawing ends at the frame on all sides.

## Commits

- The proof commit that adds this package.
