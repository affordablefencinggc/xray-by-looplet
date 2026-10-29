# C-09 re-proof: connected precision geometry

Run date: 2026-10-30 (local).
Code under test: `f4a90fc08fa7d78052f66d6b6cb4503afb72d346` on `feature/exchange-i13-preview`.
Result: PASS at desktop 1280x800 and tablet 834x1112; zero browser errors.

## Harness and evidence

The browser harness is copied unchanged from `proof/growth/2026-10-29-wave13-reprove-C-09/browser/c09-chrome-retest.mjs` (SHA-256 `2672847b9e92e32f254486a92f39779114ce808816563b5b0a0da0c2a36b1c42`). It restored the unchanged synthetic connected-geometry fixture, fitted the plan, hovered the fillet, and checked the saved geometry after reload.

Command: `node proof/growth/2026-10-30-codex1-reprove-C-09/browser/c09-chrome-retest.mjs http://127.0.0.1:8136/ f4a90fc08fa7`.
JSON: `browser/c09-connected-geometry.json`. It records the full code commit, both viewports, geometry state, and four screenshot hashes.

## Results

At both viewports the restored design has 8 lines, 1 arc, 12 rendered entities, and 10 connections; nothing is blocked and the browser reports zero errors. The fillet remains joined to both lines after reload. All four captures in `runs/` were opened and read.

## Proposed register wording

C-09 remains verified on code commit `f4a90fc08fa7d78052f66d6b6cb4503afb72d346`. The synthetic connected precision fixture restores with 8 lines, 1 arc, and 10 connections at both viewports.

Pin: Code commit `f4a90fc08fa7d78052f66d6b6cb4503afb72d346`. Code: `src/studio/architect/precision.ts`; `src/studio/architect/precisionSession.fixture.ts`; `src/studio/architect/architect.test.ts`; `src/studio/architect/persistence.ts`; `src/studio/architect/ArchitectWorkspace.tsx`. Re-proof: `proof/growth/2026-10-30-codex1-reprove-C-09/README.md`.

Limit: this is a headless development-browser proof on synthetic geometry. It makes no production, native, or hardware claim.
