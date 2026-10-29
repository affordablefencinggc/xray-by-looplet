# C-03 re-proof: object snaps and tracking

Run date: 2026-10-30 (local).
Code under test: `f4a90fc08fa7d78052f66d6b6cb4503afb72d346` on `feature/exchange-i13-preview`.
Result: PASS at desktop 1280x800 and tablet 834x1112; zero browser errors.

## Harness and evidence

The browser harness is copied unchanged from `proof/growth/2026-10-29-wave13-reprove-C-03/browser/c03-object-snaps.mjs` (SHA-256 `2de245a4bd72d3233f266678f122a9ade6b69ee40df40440aca31e33ce03e061`). The run used headless Chrome with real mouse move, press, and release events. It ran eight placements per viewport, including midpoint, intersection, endpoint, and perpendicular snaps while the pointer was 3 px right and 2 px below the target. The synthetic fixture is unchanged.

Command: `node proof/growth/2026-10-30-codex1-reprove-C-03/browser/c03-object-snaps.mjs http://127.0.0.1:8136/`.
JSON: `browser/c03-object-snaps.json`. It pins the full code commit, fixture hash, both viewports, snapped coordinates, and ten screenshot hashes. The saved plan has six total lines, including four new lines.

## Hand checks

- Midpoint is (0,0).
- Intersection is (1500,0). From (1000,1000), its length is sqrt(500^2 + 1000^2) = 1118.03 mm; the status displays 1118.0 mm.
- Endpoint is (-3000,0).
- Perpendicular is (2500,0), 1000 mm from (2500,1000).

The desktop and tablet images show the same four snap targets and stored coordinates. All ten captures in `runs/` were opened and read.

## Proposed register wording

C-03 remains verified on code commit `f4a90fc08fa7d78052f66d6b6cb4503afb72d346`. The four pointer placements resolve to the expected midpoint, intersection, endpoint, and perpendicular coordinates at both viewports.

Pin: Code commit `f4a90fc08fa7d78052f66d6b6cb4503afb72d346`. Code: `src/studio/architect/precision.ts`; `src/studio/architect/ArchitectWorkspace.tsx`; `src/studio/architect/architect.test.ts`. Re-proof: `proof/growth/2026-10-30-codex1-reprove-C-03/README.md`.

Limit: this is a headless development-browser proof on synthetic geometry. It makes no production, native, or hardware claim.
