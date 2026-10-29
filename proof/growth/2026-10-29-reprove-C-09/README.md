# C-09 re-proof, 2026-10-29 (w-reprove)

Row: **C-09 Offset, trim, extend and fillet**

Why: Expired (ArchitectWorkspace.tsx changed after 8f89bede).

Result: **PASS.**

## What was run

- Code commit `b8bb1d4e` (the chief's merge/wave-1029c tip, integration b38cd18c plus wave 3). Clone
  `C:\repos\xray-engine-w-reprove`, branch `feature/reprove-unpinned` at 0fab19ec, a merge of b8bb1d4e whose src,
  scripts and planning trees are identical to b8bb1d4e (`git diff --quiet b8bb1d4e HEAD -- src scripts planning`).
  No product code changed. Own vite dev server on 127.0.0.1:8137; installed Chrome, headless, fresh profile per run;
  desktop 1280x800 and tablet 834x1112; real pointer and keyboard input.
- Harness: `browser/c09-chrome-retest.mjs`, a copy of the Chrome checker's harness (proof/growth/2026-10-28-chrome-audit-C-09/browser), unchanged. It seeds `src/studio/architect/precisionSession.fixture.ts` and checks every connection after a reload.
- Command: `node proof/growth/2026-10-29-reprove-C-09/browser/c09-chrome-retest.mjs http://127.0.0.1:8137/`
  exit 0; log ends "C-09 PASS: connected geometry restored after reload at both viewports"; evidence `browser/c09-connected-geometry.json` ("result": "PASS", no errors).

## Results and hand checks

Both sizes: 8 lines and 1 fillet arc seeded; 12 rendered entities; after a reload the same 12 entities and 10 connected endpoints (connection distances within the harness tolerance), e.g. base-left (-8000,0)-(-4000,0) meets corner-h at (-4000,0); corner-h ends at (-800,0) and corner-v starts at (0,800), joined by the 800 mm fillet arc; the project is not blocked and no recovery text shows.

## Captures

4 captures; opened desktop 02-connected-plan and tablet 02-fillet-zoom (the chain with its rounded corner).

## Proposed register text (append to the C-09 row)

Code commit `b8bb1d4e`. Code: `src/studio/architect/precision.ts`; `src/studio/architect/precisionSession.fixture.ts`; `src/studio/architect/architect.test.ts`; `src/studio/architect/persistence.ts`; `src/studio/architect/ArchitectWorkspace.tsx`. Re-proof: `proof/growth/2026-10-29-reprove-C-09/README.md`.

## Limits

As in the row. Headless Chrome. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
