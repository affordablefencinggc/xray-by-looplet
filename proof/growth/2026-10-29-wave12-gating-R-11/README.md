# R-11 run at wave 12 gating (2026-10-29, chief)

Row: **R-11 Design options and comparisons** (partial; this run proves nothing new, it checks the delivered journey still passes on the merged tree).

Why: w-services delivered R-11 on integration 07a71cc8 plus three commits and asked for its harness to be run at gating, because wave 11 changed the Design workspace (keyboard placement in ArchitectWorkspace.tsx) after its proof runs.

Result: **PASS** at desktop 1280x800 and tablet 834x1112; failures [], browser errors [].

## What was run

- Code commit `05937e5d` (merge/wave-1029n code tip; the evidence records commit 3b7ffc2c, which adds only proof files, with no source changes). Chief's vite dev server on 127.0.0.1:8140.
- Harness: `browser/r11-design-option.mjs`, copied unchanged from `proof/growth/2026-10-29-review3d-R-11/browser`.
- Command: `node proof/growth/2026-10-29-wave12-gating-R-11/browser/r11-design-option.mjs http://127.0.0.1:8140/`; exit 0; log `browser/r11-green.log`; evidence `browser/r11-green.json`.

## Results

Both sizes: compared with Option A, 3 added (the new wall's brickwork, plasterboard and stud assembly, named Wall 6 under one stable id), 1 removed (Wall 2 brickwork), 2 changed, 12 unchanged; the baseline list and the Compare button do not overlap at desktop; Highlight in model selects Wall 6 with the roof off.

## Captures

Per size in `runs/`: 5 captures. Opened: desktop `03-compared-with-option-a.png` (the summary line and the three Added rows) and tablet `05-added-wall-highlighted-roof-off.png` (Wall 6 Brickwork in the evidence panel, roof off).

## Limits

The same as the R-11 package: the design is shown in 3D by the app's own function (no button), local revisions only, one option on the demonstration design. Headless Chrome on a development server. Jev review pending; not an approval.
