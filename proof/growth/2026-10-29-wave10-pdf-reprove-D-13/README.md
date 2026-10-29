# D-13 re-proof on integration after wave 10, with an earlier issue's sheet re-exported and read back (2026-10-29, w-plan)

Row: **D-13 Batch printing and issue sets**

Why: the wave 10 re-proof (`proof/growth/2026-10-29-wave10-reprove-D-13`) passed, but its harness exports through Export issue PDF (`exportIssueSetPdf`), so `exportIssuedDrawingPdf` in `src/studio/architect/issuedDrawingPdf.ts`, whose sign-off line moved off the frame edge in `795f5b24`, did not run in the browser; only `issuedDrawingPdf.test.ts` checked it. The chief asked for a browser step that re-exports an earlier issue's sheet from the revision history and checks the sign-off sits inside the frame. This package adds it and runs on integration.

Result: **PASS** at desktop 1280x800 and tablet 834x1112, 0 browser errors.

## What was run

- Code commit `07a71cc8` (integration `codex/automatic-live-plan-trace-20261017` after wave 10; the D-13 code files are unchanged from `ea5de14b`). Clone `C:\repos\xray-engine-w-plan`, branch `feature/reprove-wave10-pdf` from 07a71cc8; it adds only this package and the E-03 one. Nothing installed (pdfjs-dist, pdf-lib and @napi-rs/canvas are already in node_modules). No product code changed; the evidence records `srcChanges` empty. Own vite dev server on 127.0.0.1:8139, started through `scripts/with-app-env.mjs` and warmed with two page loads; installed Chrome, headless, fresh profile per run; real pointer and keyboard input.
- Harness: `browser/d13-issue-sets.mjs`. Commit `4307fea8` copies it unchanged from proof/growth/2026-10-29-wave10-reprove-D-13/browser; commit `2253056d` adds step 6 and touches nothing else (steps 1 to 5 and their assertions are unchanged).
- Step 6, after the reload: the drawing revision is changed to B (click, type, Tab) and Rev B of A-101 alone is issued For construction with a typed sign-off (Checked by "QA synthetic checker", typed; Declared limitations, typed, 480 characters, longer than the line's room on an A3 sheet). That makes Rev A's A-101 an earlier, superseded issue. Then, from Drawing revisions & history: Inspect layout on Rev A, Historical sheet A-101, Export issued PDF; the same for Rev B. Each recreated sheet is read back with pdf.js (text runs with their position and width, and the drawn paths through the current transform, the way the D-08 harness measures lines) and pdf-lib (fonts). The sheet frame is found in the same PDF as the drawn rectangle larger than 90% of the page, and the scale bar by its label. The bottom 50 mm of each sheet is drawn to a PNG with pdf.js and @napi-rs/canvas.
- Command: `node proof/growth/2026-10-29-wave10-pdf-reprove-D-13/browser/d13-issue-sets.mjs http://127.0.0.1:8139/`; exit 0; log `browser/d13-issue-sets.log`; evidence `browser/d13-issue-sets.json` (check `earlier-issue-reexported`; the file holds the app's middle dot unescaped, as the earlier D-13 evidence did).
- The step was tried once on this same tree before it was committed (it passed at both sizes); those outputs were deleted and the recorded run above uses the committed harness. This harness does not delete its Chrome profiles; the process TEMP pointed at a scratch folder outside the repository, deleted afterwards.

## Results and hand checks

Steps 1 to 5, both sizes: identical to the wave 10 evidence apart from the issue time on the register page.

Step 6, both sizes, measured in the PDFs (mm from the sheet's bottom-left corner):

| | Rev A, A-101 (earlier, superseded) | Rev B, A-101 (typed sign-off) |
|---|---|---|
| File | `xray-A-101-rev-A-2026-10-29-superseded.pdf` | `xray-A-101-rev-B-2026-10-29-issued.pdf` |
| Page, frame | 420 x 297 (A3); frame 8 to 412 across, 8 to 289 up | the same |
| Stamp | SUPERSEDED \| Rev A \| issued 2026-10-29 \| Recreated from saved issue | HISTORICAL ISSUE \| Rev B \| issued 2026-10-29 \| Recreated from saved issue |
| Sign-off line | "No professional sign-off recorded for this issue" | "Checked by QA synthetic checker (typed, not verified) \| Limits: Synthetic geometry check only; ..." shortened to 263 characters ending "..." |
| Sign-off position | starts 12, baseline 10 (2.0 above the frame's bottom edge), ends 63.73 | starts 12, baseline 10 (2.0 above the frame's bottom edge), ends 296.81 |
| Scale bar label | "0 5 m / 1:50" starts 306 | the same; the sign-off ends 9.19 before it |
| Replacement line | "Superseded by Rev B on 2026-10-29", baseline 4, in the margin below the frame | none (not superseded) |
| Fonts | one LiberationSans and one LiberationSans-Bold embedded subset, no Helvetica | the same |

Hand check: the sign-off's room is the sheet width less 135 mm, 420 - 135 = 285 mm, from 12 mm, so it may end at 297 mm at most; it ends at 296.81 mm, before the scale bar at 306 mm. Its baseline is at 10 mm and the frame's bottom edge at 8 mm, so it clears the frame line by 2 mm; before `795f5b24` it was drawn at 8 mm, with its baseline on the frame line. The Rev B issue itself: the review read "Purpose: For construction. Design revision B" with the typed sign-off, and the issue PDF has 2 pages (A4 register naming the checker, then A-101 on A3).

## Captures

Per run in `runs/`: 7 browser captures (01 to 05 as in wave 10, then 06 and 08), the 2 PDF drawings (07 and 09) and the 4 PDFs. Opened from this run:
- tablet 06-earlier-issue-open: "SUPERSEDED REVISION Rev A ("For tender") was superseded by Rev B on 2026-10-29.", Historical sheet A-101 - A-101, Superseded, the SUPERSEDED watermark, Export issued PDF.
- desktop 08-rev-b-open: "HISTORICAL ISSUE Viewing issued drawing for Rev B ("For construction") issued on 2026-10-29.", Current issued sheet.
- tablet 07-rev-a-pdf-bottom: the sign-off sentence sits above the frame line, the red replacement line sits in the margin below it, and the scale bar sits to the right.
- tablet 09-rev-b-pdf-bottom: the typed sign-off sits above the frame line, shortened with "...", and stops before the "0" of the scale bar.
The desktop 06, 07 and 09 of the trial run were also opened; they show the same.

## Proposed register text (append to the row)

Code commit `07a71cc8`. Code: `src/studio/architect/issueSet.ts`; `src/studio/architect/issuedDrawingPdf.ts`; `src/studio/architect/issueHistory.ts`; `src/studio/architect/ArchitectSheets.tsx`. Re-proof: `proof/growth/2026-10-29-wave10-pdf-reprove-D-13/README.md`.

## Limits

As in the row. One sheet size (A3) and one scale (1:50); a sign-off at its longest is also covered by `issuedDrawingPdf.test.ts`. The PDFs are read by pdf.js and pdf-lib and drawn by pdf.js, not printed or opened in a desktop viewer. Headless Chrome on a development server. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
