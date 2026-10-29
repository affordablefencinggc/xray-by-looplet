# C-09 re-run on the B-02 branch (2026-10-29, w-lifecycle)

Row: **C-09 Connected precision geometry** (verified, ticked).

Why: `node scripts/proof-expiry.mjs --register` marked C-09 expired on `feature/lifecycle-save-status` because this branch changed a file the row lists (`src/studio/architect/persistence.ts`: the design writer now reports each write to the new module save status; B-02, `eb345d88`). A branch that expires a ticked row carries its re-run.

Result: **PASS** at desktop 1280x800 and tablet 834x1112, 0 browser errors.

## What was run

- Code commit `d03bef03` (branch `feature/lifecycle-save-status`, from integration `0c23bdb0`); the evidence records no source change in the tree. Own dev server on 127.0.0.1:8126 started through `scripts/with-app-env.mjs`; `@pdf-lib/fontkit` installed without saving, as the chief relayed. Installed Chrome, headless, fresh profile per run, real pointer and keyboard input.
- Harness: a copy of `proof/growth/2026-10-29-wave8-reprove-C-09`'s harness; change: none.
- Command: `node proof/growth/2026-10-29-b02-reprove-C-09/browser/c09-chrome-retest.mjs http://127.0.0.1:8126/ d03bef030`; exit 0. Evidence: browser/c09-connected-geometry.json; log browser/c09-chrome-retest.log.

## Results and hand checks

Both sizes: the connected precision fixture is restored after a reload with 8 lines and 1 arc, 12 rendered entities and 10 connections, nothing blocked, 0 errors; the fillet is drawn joined to both lines.

## Captures

All 4 captures opened and read: 01 the workspace with the restored geometry at both sizes, 02 the connected plan (desktop) and the fillet zoom (tablet).

## Proposed register text (append to the C-09 row; the chief re-pins)

Re-run 2026-10-29 on `feature/lifecycle-save-status` (w-lifecycle) after B-02 changed `src/studio/architect/persistence.ts`: PASS in headless Chrome at desktop 1280x800 and tablet 834x1112 with real pointer and keyboard events, zero browser errors, all 4 captures opened. Code commit `d03bef03`. Code: `src/studio/architect/precision.ts`; `src/studio/architect/precisionSession.fixture.ts`; `src/studio/architect/architect.test.ts`; `src/studio/architect/persistence.ts`; `src/studio/architect/ArchitectWorkspace.tsx`. Re-proof: `proof/growth/2026-10-29-b02-reprove-C-09/README.md`.

## Limits

Headless Chrome on a development server. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
