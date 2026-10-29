# C-14 re-proof: undo and redo history

Run date: 2026-10-30 (local).
Code under test: `f4a90fc08fa7d78052f66d6b6cb4503afb72d346` on `feature/exchange-i13-preview`.
Result: PASS at desktop 1280x800 and tablet 834x1112; zero browser errors.

## Harness and evidence

The browser harness is copied unchanged from `proof/growth/2026-10-29-wave13-reprove-C-14/browser/undo-history.mjs` (SHA-256 `f42b9fb558427a321f62cdc704764937568e25d76e0a4111945ad965e9e7e337`). It drew a line with real pointer events, reloaded, then used Control+Z and Control+Y. The fixture is synthetic and read from its original proof directory.

Command: `node proof/growth/2026-10-30-codex1-reprove-C-14/browser/undo-history.mjs http://127.0.0.1:8136/`.
JSON: `browser/undo-history.json`. It records the full code commit, both viewports, eight screenshot hashes, and the revision and line counts.

## Results and hand checks

At both viewports the added line runs from (-1500,1200) to (1500,1200). The edit reaches revision 2 and survives reload. Control+Z reaches revision 3 with one line and redo available; Control+Y reaches revision 4 with two lines and undo available. All eight captures in `runs/` were opened and read.

## Proposed register wording

C-14 remains verified on code commit `f4a90fc08fa7d78052f66d6b6cb4503afb72d346`. An added line survives reload; keyboard undo removes it and redo restores it at both viewports.

Pin: Code commit `f4a90fc08fa7d78052f66d6b6cb4503afb72d346`. Code: `src/studio/architect/history.ts`; `src/studio/architect/ArchitectWorkspace.tsx`; `src/studio/architect/history.test.ts`. Re-proof: `proof/growth/2026-10-30-codex1-reprove-C-14/README.md`.

Limit: this is a headless development-browser proof on synthetic geometry. It makes no production, native, or hardware claim.
