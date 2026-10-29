# C-04 re-proof: numeric and relative entry

Run date: 2026-10-30 (local).
Code under test: `f4a90fc08fa7d78052f66d6b6cb4503afb72d346` on `feature/exchange-i13-preview`.
Result: PASS at desktop 1280x800 and tablet 834x1112; zero console or page errors.

## Harness and evidence

The browser harness is copied unchanged from `proof/growth/2026-10-29-wave13-reprove-C-04/browser/c04-chrome-audit-r4.mjs` (SHA-256 `909b1eb7a467405f20fc0a65db43d6762c88a6c393d97968eef2f9f694f7a99b`). It ran six checks per viewport using real pointer movement, clicks, and keyboard entry. The synthetic fixture is unchanged.

Command: `node proof/growth/2026-10-30-codex1-reprove-C-04/browser/c04-chrome-audit-r4.mjs http://127.0.0.1:8136/`.
JSON: `browser/browser-results-r4.json`. The result records source commit `f4a90fc08fa7d78052f66d6b6cb4503afb72d346`, a clean tracked source tree, checks, and ten screenshot hashes.

## Hand checks

- `4500<30` from (0,0) stores (3897.114,2250); the computed length is 4499.999725 mm and angle is 30.000002 degrees.
- `@-800,600` has length 1000 mm and reaches (3097.114,2850).
- The negative-angle and absolute-coordinate entries match their expected coordinates.
- `abc`, `@0,0`, and `0` are rejected without adding a wall.
- An aimed 2500 mm entry from (1200,3400) snaps a 40 degree pointer aim to 30 degrees and reaches (3365.064,4650).
- Five walls remain after reload.

All ten captures in `runs/` were opened and read. The error alert is visible; the typed values, aimed length, and post-reload plan match the recorded checks.

## Proposed register wording

C-04 remains verified on code commit `f4a90fc08fa7d78052f66d6b6cb4503afb72d346`. Typed lengths, relative offsets, negative angles, absolute coordinates, invalid-entry refusal, pointer-aimed length, and reload persistence pass at both viewports.

Pin: Code commit `f4a90fc08fa7d78052f66d6b6cb4503afb72d346`. Code: `src/studio/architect/precision.ts`; `src/studio/architect/ArchitectWorkspace.tsx`; `src/studio/architect/typedEntry.test.ts`. Re-proof: `proof/growth/2026-10-30-codex1-reprove-C-04/README.md`.

Limit: this is a headless development-browser proof on synthetic geometry. It makes no production, native, or hardware claim.
