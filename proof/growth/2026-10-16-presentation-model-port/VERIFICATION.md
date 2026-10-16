# Presentation model port

This slice recreates the source-linked presentation model contract on the
verified recovery tree. The implementation uses the existing solid builder and
keeps display geometry separate from takeoff quantities. The older repository
was used as a behavioral reference; its implementation files were not copied.

## Lineage

- Branch: `codex/xray-recovery-integration-20261016`
- Verified recovery + Claude merge: `9a1f0a5ce258e0de24087985db269951a5249fa3`
- Target-repository ours merge: `a11c42a8a7bc2d9542fc650cb969f7c503e87fc1`
- The ours merge has parents `9a1f0a5ce258e0de24087985db269951a5249fa3` and
  `55c85369d8e9234758c38c96ef50903673c1073c`.

## What was added

- `xray.presentation_model` validates source identity, finite placements,
  display heights, and stable symbol ids before producing viewer-shaped JSON.
- Source hashes, path, units, layers, attributes, and insertion paths remain
  attached to each model object.
- Supplied per-type heights are marked `given`; fallback heights stay marked
  `needs-human` and `assumed`.
- Empty symbol sets produce an empty model. The model does not invent a sample
  building or feed its geometry into takeoff quantities.
- `xray run --model` writes `<drawing>.model.json` separately and atomically.
  `--model-height` sets a bounded fallback height and requires `--model`.
  Failed model generation removes stale model output while preserving the
  completed takeoff and reporting a concise note.

## Verification

- Python: `python -m pytest engine/python/xray engine/server` — 343 passed,
  1 skipped.
- TypeScript: `npm run typecheck` — passed.
- JavaScript suite: `npm test` — 382 passed, 0 failed.
- Web compilation: `npm run build:dev` — passed. Vite reported non-blocking
  chunk-size and dynamic-import warnings.
- A real temporary DXF was processed through the CLI; the generated model's
  document hash matched the takeoff hash, its source symbol and count were
  retained, and its round-trip count check passed.

The first web-check attempt found that this checkout's existing `node_modules`
was incomplete. After `npm ci --ignore-scripts --no-audit --no-fund`, typecheck
and the full JavaScript suite passed. `proof/master-plan.json` was restored
after the suite's generated checksum refresh; it is not part of this feature.

Logs in this folder record the dependency install, successful checks, and build
output. The initial missing-package failure is summarized above.

## Remaining integration

This is the Python model and CLI slice. The desktop host still needs to request
the model output, and the Three.js viewer/schema, guarded Needle router, and
Rust/Tauri host changes remain separate ports.
