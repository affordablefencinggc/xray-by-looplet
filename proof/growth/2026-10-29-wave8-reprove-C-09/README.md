# C-09 re-proof on wave 8 (2026-10-29, w-plan)

Row: **C-09 Connected precision geometry**

Why: the wave 8 tree changes files this row lists since its last pin `b8bb1d4e`: src/studio/architect/ArchitectWorkspace.tsx, src/studio/architect/architect.test.ts.

Result: **PASS** at desktop 1280x800 and tablet 834x1112, 0 browser errors.

## What was run

- Code commit `e73ecfd8` (the chief's merge/wave-1029i tip). Clone `C:\repos\xray-engine-w-plan`, branch `feature/reprove-wave8`, a merge of integration e36bd114 and e73ecfd8 whose whole tree is identical to e73ecfd8 (`git diff e73ecfd84 HEAD` is empty). `@pdf-lib/fontkit` 1.1.1 installed with `--no-save --ignore-scripts` (Daniel's approval, FINISH-LINE.md). No product code changed. Own vite dev server on 127.0.0.1:8139; installed Chrome, headless, fresh profile per run; real pointer and keyboard input.
- Harness: `browser/c09-chrome-retest.mjs`, copied unchanged from proof/growth/2026-10-29-reprove-C-09/browser.
- Command: `node proof/growth/2026-10-29-wave8-reprove-C-09/browser/c09-chrome-retest.mjs http://127.0.0.1:8139/ e73ecfd84`; exit 0; log `browser/c09-chrome-retest.log`; evidence `browser/c09-connected-geometry.json`.

## Results and hand checks

Both sizes: 8 lines and 1 fillet arc seeded; 12 rendered entities; after a reload the same 12 entities and 10 connected endpoints, e.g. base-left (-8000,0)-(-4000,0) meets corner-h at (-4000,0); corner-h ends at (-800,0) and corner-v starts at (0,800), joined by the 800 mm fillet arc; the project is not blocked and no recovery text shows; 0 errors.

Against the previous evidence: no difference (volatile fields aside).

## Captures

4 captures in `runs/`; opened: desktop 02-connected-plan and tablet 02-fillet-zoom (the corner lines joined by the fillet arc after the reload).

## Proposed register text (append to the row)

Code commit `e73ecfd8`. Code: `src/studio/architect/precision.ts`; `src/studio/architect/precisionSession.fixture.ts`; `src/studio/architect/architect.test.ts`; `src/studio/architect/persistence.ts`; `src/studio/architect/ArchitectWorkspace.tsx`. Re-proof: `proof/growth/2026-10-29-wave8-reprove-C-09/README.md`.

## Limits

As in the row. Headless Chrome on a development server. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
