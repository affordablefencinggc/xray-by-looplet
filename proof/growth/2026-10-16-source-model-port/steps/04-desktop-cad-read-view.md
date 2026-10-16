# Step 04 — CAD `read_view` through host and desktop

## Requirement

Let the desktop app render and inspect the actual active DXF, while keeping
source-sheet drawing, deterministic takeoff and display model separate and
source-bound.

## Source change

- Main implementation: `cf05ff91` — `feat(studio): connect CAD source model to desktop viewer`.
- Host rustfmt follow-up: `20fdf521` — `style(host): format CAD read-view bridge`.
- Python: `engine/python/xray/cad_view.py` returns the hash-bound model beside
  the CAD sheet and takeoff; `engine/python/xray/cli.py` adds the bounded
  `read-view --request-stdin --result` sidecar command.
- Rust host: `engine/host/src/lib.rs` uses the selected engine through a fixed
  command, validates input and result identity, enforces size/deadline limits,
  and cleans its private scratch result.
- Tauri: `src-tauri/src/bundled_engine.rs` selects the hash-attested engine;
  `src-tauri/src/lib.rs` adds a cancellable single-flight CAD-view command.
- Frontend: `src/studio/cadView.ts` binds the result to the file hash and keeps
  the web and desktop paths on the same validated schema.

## Executed checks

- `$env:PYTHONPATH='engine/python'; python -m pytest -q engine/python/xray engine/server`
  — 361 passed, 1 skipped, 243 subtests passed, including CLI and CAD-view
  boundary tests.
- `cargo test --manifest-path engine/host/Cargo.toml -- --test-threads=1` —
  39 passed, 1 ignored; source-binding and cleanup cases passed. The separate
  `status_handshake` integration binary passed 4 tests.
- `cargo test --manifest-path src-tauri/Cargo.toml --lib` — 55 passed,
  including CAD-view single-flight and cancellation coverage.
- `cargo fmt --manifest-path engine/host/Cargo.toml -- --check` and
  `cargo fmt --manifest-path src-tauri/Cargo.toml -- --check` — passed.

## Visible evidence

The source-model screenshot in [step 02](02-interactive-source-viewer.md)
shows the frontend receiving and rendering source-bound CAD components. This
host/IPC step has no separate desktop screenshot because the qualified desktop
engine package is not present in this checkout.

## Limits

The host and Tauri code paths are tested, but packaged desktop runtime acceptance
is still pending. This host is `DANIELS`, the DANS1 worker is not mounted here,
and the SSH authentication attempt was denied. `engine/bin/xray-engine.exe` is
also absent, so no qualified sidecar or full Tauri package was built. Do not
claim a packaged desktop build until the qualified package is staged and the
project's DANS1 build process succeeds.
