# X-Ray recovery integration — October 16, 2026

This campaign records the recovered source-model work and the desktop CAD-view
integration on the verified recovery line. The old repository was a behavioral
reference; its implementation files were not copied into this checkout.

## Checklist

- [x] Port the source-linked, display-only presentation model and CLI option —
  [step 01](steps/01-python-presentation-model.md).
- [x] Add the interactive Three.js source-component viewer while retaining the
  existing building viewer — [step 02](steps/02-interactive-source-viewer.md).
- [x] Port the guarded Needle proposal router —
  [step 03](steps/03-needle-proposal-router.md).
- [x] Connect CAD `read_view` through the Rust host and Tauri desktop bridge —
  [step 04](steps/04-desktop-cad-read-view.md).

## Lineage and commits

- Branch: `codex/xray-recovery-integration-20261016`.
- Verified recovery and Claude hookup: `9a1f0a5c`.
- History-only integration of the Needle bridge line: `a11c42a8`.
- Source model/CLI: `081e6947`.
- Needle router: `1316e7bc`.
- Viewer plus desktop CAD read-view: `cf05ff91`.
- Host formatting follow-up: `20fdf521`.

The targeted ports were applied on the verified tree; the old branch's 263
commits were not merged over it. The reviewed `-s ours` ancestry merge keeps the
old history reachable without replacing the verified files.

## What the feature shows

For `engine/fixtures/cad/demo-house.dxf`, the source-linked view reads 13 actual
CAD block placements: five `DOOR_900MM` and eight `WIN_1200MM`. The interactive
view can orbit, switch plan/isometric orientation, toggle wireframe, fit, export
a PNG, search and select source-linked parts. A selected part retains its CAD
identity and evidence.

The view intentionally displays only source-derived placements. Any height
without source height data is labelled as a display assumption. It does not
invent walls or roof geometry, and its display geometry never changes takeoff
quantities. The prior “Existing building visualisation” remains selectable; it
does not currently produce live geometry for this DXF, as shown in the retained
viewer screenshot. Choose “Source-linked components” for this CAD view.

## Verification snapshot

- `npm run typecheck` — passed.
- `npm run test:src` — passed, six batches, 2,298 tests total.
- `$env:PYTHONPATH='engine/python'; python -m pytest -q engine/python/xray engine/server`
  — 361 passed, 1 skipped, 243 subtests passed.
- `cargo test --manifest-path engine/host/Cargo.toml -- --test-threads=1` —
  39 passed, 1 ignored; the separate status-handshake integration binary passed
  4 tests.
- `cargo test --manifest-path src-tauri/Cargo.toml --lib` — 55 passed.
- `cargo fmt --manifest-path engine/host/Cargo.toml -- --check`,
  `cargo fmt --manifest-path src-tauri/Cargo.toml -- --check`, and
  `git diff --check` — passed after formatting the host change.
- The local app at `http://localhost:8080/` rendered and had no browser console
  errors in the current preview tab. The source-model capture and the retained
  viewer state are linked in step 02.

## Remaining verification limit

The DANS1 build worker was not available from this host: the current host is
`DANIELS`, and the remote SSH attempt was denied by the configured authentication
method. This checkout also has no qualified `engine/bin/xray-engine.exe`.
Therefore no production web build or packaged Tauri runtime is claimed here.
The native host and Tauri source paths are covered by their Rust tests, but the
desktop sidecar still needs the project's qualified package and DANS1 build
process for packaged-runtime acceptance.
