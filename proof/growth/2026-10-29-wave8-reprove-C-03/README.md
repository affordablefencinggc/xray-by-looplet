# C-03 re-proof on wave 8 (2026-10-29, w-plan)

Row: **C-03 Object snaps and tracking**

Why: the wave 8 tree changes files this row lists since its last pin `b8bb1d4e`: src/studio/architect/ArchitectWorkspace.tsx, src/studio/architect/architect.test.ts.

Result: **PASS** at desktop 1280x800 and tablet 834x1112, 0 browser errors.

## What was run

- Code commit `e73ecfd8` (the chief's merge/wave-1029i tip). Clone `C:\repos\xray-engine-w-plan`, branch `feature/reprove-wave8`, a merge of integration e36bd114 and e73ecfd8 whose whole tree is identical to e73ecfd8 (`git diff e73ecfd84 HEAD` is empty). `@pdf-lib/fontkit` 1.1.1 installed with `--no-save --ignore-scripts` (Daniel's approval, FINISH-LINE.md). No product code changed. Own vite dev server on 127.0.0.1:8139; installed Chrome, headless, fresh profile per run; real pointer and keyboard input.
- Harness: `browser/c03-object-snaps.mjs`, copied unchanged from proof/growth/2026-10-29-reprove-C-03/browser.
- Command: `node proof/growth/2026-10-29-wave8-reprove-C-03/browser/c03-object-snaps.mjs http://127.0.0.1:8139/`; exit 0; log `browser/c03-object-snaps.log`; evidence `browser/c03-object-snaps.json`. A first attempt timed out on its 20-second first page load against the cold dev server (its first page took 49.7 s to compile); nothing had failed a check. The server was warmed and the harness re-run once, unchanged: the result below is that run.

## Results and hand checks

Each pick 3,2 px off its target. Both sizes: midpoint (0,0); intersection (1500,0) with L 1118.0 mm (sqrt(500^2 + 1000^2) = 1118.03 from (1000,1000)); endpoint (-3000,0); perpendicular (2500,0) with L 1000.0 mm. Stored lines exactly (0,0)-(0,1500), (1000,1000)-(1500,0), (-3000,0)-(-3000,1500), (2500,1000)-(2500,0).

Against the previous re-proof evidence (volatile fields aside) the stored figures are identical. Two differences, both from the C-07 selection change in ArchitectWorkspace.tsx: the status line now ends with "Selected: 1 reference line", and on the tablet the plan sits 6 px higher, so the screen points of each pick moved by 6 px; the picks still land 3,2 px off their targets.

## Captures

10 captures in `runs/`; opened: desktop 02-intersection (snap marker on (1500,0), status "intersection L 1118.0 mm Selected: 1 reference line"), tablet 04-perpendicular (status "perpendicular L 1000.0 mm").

## Proposed register text (append to the row)

Code commit `e73ecfd8`. Code: `src/studio/architect/precision.ts`; `src/studio/architect/ArchitectWorkspace.tsx`; `src/studio/architect/architect.test.ts`. Re-proof: `proof/growth/2026-10-29-wave8-reprove-C-03/README.md`.

## Limits

As in the row. Headless Chrome on a development server. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
