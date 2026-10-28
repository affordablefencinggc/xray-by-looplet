# D-02 re-proof, 2026-10-28 (w-reprove)

Row: **D-02 Sheet names and numbers** - Rename changes labels without
breaking evidence references.

Why: the ticked row named no code commit (`no-pin` in
`node scripts/proof-expiry.mjs --register`). Its 2026-10-19 proof was a
desktop-only fast-CDP scenario on an SVG. Daniel's decision of 2026-10-28:
re-run on current code and pin, or send back to partial.

Result: **PASS**.

## What was run

- Code commit `6bdf2f330` (integration tip), clone
  `C:\repos\xray-engine-w-reprove`, branch `feature/reprove-unpinned`; no
  product code changed (`srcChanges: ""` in the evidence file).
- Server: own vite dev server on 127.0.0.1:8137 (8127 was held by another
  chat's server).
- Harness: `browser/d02-rename.mjs`, NEW for this re-proof (the old proof had
  no reusable Playwright harness). Its setup is the D-05 harness's, and it
  reuses the synthetic three-page PDF
  `proof/growth/2026-10-22-d05-restore-removed-sheets/fixture/Synthetic-D05-Plan.pdf`
  (sha256 `775fc67c...96045`) unchanged.
- Command: `node proof/growth/2026-10-28-reprove-D-02/browser/d02-rename.mjs http://127.0.0.1:8137/`
  exit 0 at 2026-10-28 14:03; log `browser/d02-rename.log` ends "D-02
  acceptance passed at desktop-1280x800 and tablet-834x1112."
- Two earlier attempts at c4aec021 failed in the harness, not the app: (1)
  at 834x1112, Lock scale leaves the page scrolled to the calibration panel,
  so the run was drawn at stale plan coordinates (fixed: the plan is
  scrolled back and re-measured before the run is drawn; the same fix was
  needed in the D-05 harness); (2) my first assertion expected one
  calibration record, but the app keeps one per sheet (0, 1, 2); the check
  now asserts the LOCKED calibration is on sheet 0 only.
- Browser: installed Chrome headless, fresh profile per run, 1280x800 and
  834x1112. Input: real file chooser, Playwright mouse clicks on the plan,
  keyboard typing (Ctrl+A then type) into the Sheet name and Discipline
  fields.

## What the run proves

On original page 1 the harness makes, with the mouse: a locked 4 m scale, a
measured run (4.00 m: the run uses the calibration's two points, 4 m by
definition), a saved view "Check view" and a manual source annotation. It
reads the job id, document id and sha256, page count, the sheet-lifecycle
key, and the calibrations, runs, annotations and page-1 saved views as JSON.
It then renames Sheet 1 to "Ground floor plan" with discipline
"Architecture" in the Sheet register.

- The register row reads "Ground floor plan", heading "Architecture",
  "Original page 1 - Viewing - 1 saved views"; the sheet rail button reads
  "01 Ground floor plan" (visible at desktop; present but hidden at tablet,
  where the rail is not shown); the saved view card in Measure now reads
  "Ground floor plan - Original page 1" (tablet capture 03).
- Every reference is byte-identical before and after the rename and after a
  reload: job id, document id, document sha256, page count, lifecycle key,
  calibrations JSON, runs JSON, annotations JSON, page-1 saved views JSON;
  locked calibration on sheet 0, run on sheet 0, annotation on sheet 0.
- In Measure after the rename, page 1's scale is still locked and its saved
  view is listed.
- The exported sheet register (`runs/*/Synthetic-D05-Plan_pdf.sheet-register.json`)
  names original page 1 "Ground floor plan", Architecture.
- Zero browser console or page errors.

## Captures (all 8 opened and inspected)

`runs/<size>/01-before-rename.png` (Ungrouped, Sheet 1, Original page 1,
1 saved views), `02-renamed.png` (Architecture group, Ground floor plan,
"Sheet organisation saved.", rail 01 Ground floor plan at desktop),
`03-measure-after-rename.png` (scale LOCKED, Run 01 4.00 m on sheet 1, rail
label at desktop, saved view card label at tablet), `04-after-reload.png`
(name and discipline kept).

## Code the behaviour depends on

`src/studio/SheetManager.tsx` (rename form); `src/studio/sheetLifecycle.ts`;
`src/studio/useSheetLifecycle.ts`; `src/studio/Studio.tsx` (the sheet rail
label); `src/studio/sheetLifecycle.test.ts`.

## Proposed register text (append to the D-02 row)

Code commit `6bdf2f33`. Code: `src/studio/SheetManager.tsx`; `src/studio/sheetLifecycle.ts`; `src/studio/useSheetLifecycle.ts`; `src/studio/Studio.tsx`; `src/studio/sheetLifecycle.test.ts`. Re-proof: `proof/growth/2026-10-28-reprove-D-02/README.md`.

## Limits

PDF source, one rename. Studio.tsx is listed because the rail label is part
of the claim; it changes often, so this row will expire often. Headless
Chrome. No production, native, hardware or customer-data claim. Jev review
pending; not an approval.
