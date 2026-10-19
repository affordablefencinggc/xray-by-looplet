# Desktop multi-file plan import checkpoint

Date: 2026-10-19

## Scope

Restored the native Tauri host route for the multi-plan import flow. The desktop picker returns the same validated batch payload used by the web import path, with original file names, MIME types, bytes and PDF page counts preserved. The web path remains multi-select. Import cancellation returns without inserting a partial batch. Desktop payload validation retains `source: "desktop"`, preserves takeoff data where present, and requests CAD views for DXF documents after inspection.

This slice uses synthetic fixtures only; no customer source documents were opened or added to evidence.

## Owned source paths

- `src-tauri/src/lib.rs`
- `src/studio/engine.ts`
- `src/studio/engine.batch.test.ts`

The engine file also contains web batch-import support from the D-01 lane. The multi-file store and UI wiring are recorded in the integrated checkpoint status below.

## Validation evidence

- `node --experimental-strip-types --test src/studio/engine.batch.test.ts` — 7 tests passed, 0 failed, including synthetic desktop adaptation, cancellation, and count/byte preflight cases.
- `npm run typecheck` — passed (exit 0).
- `npx eslint src/studio/engine.ts src/studio/engine.batch.test.ts` — passed with no diagnostics.
- `cargo fmt --manifest-path src-tauri/Cargo.toml -- --check` — passed.
- `git diff --check -- src-tauri/src/lib.rs src/studio/engine.ts` — passed.
- `node --experimental-strip-types --test src/studio/documents.test.ts` — 34 tests passed, 0 failed (cross-lane atomic store contract verification supplied by the integrator lane).

## Native Rust verification limit

Both `cargo test --manifest-path src-tauri/Cargo.toml --lib native_batch` and `cargo check --manifest-path src-tauri/Cargo.toml --lib` stop in the Tauri build script before Rust compilation because the configured resource path `..\\engine\\bin` is absent. `cargo fmt --check` confirms the Rust source parses for formatting, but Rust compilation and Rust unit tests remain unverified until that resource path is available. No resource directory was created as a workaround.

## Integrated checkpoint status

The integrator connected the adapter to the multi-file UI and the batch store path in `src/studio/Studio.tsx`, `src/studio/store.ts`, `src/studio/documents.ts`, and `src/studio/documentContract.ts`. The standard source-test manifest includes the desktop adapter test. Source bytes are persisted together in one IndexedDB transaction; the project metadata uses the app's separate job persistence, so a crash or metadata-write failure is not covered by one cross-store durable transaction. This boundary remains unverified.

The isolated browser smoke checked the empty app shell and A–Z route only. It did not import a batch through the browser or desktop picker. Keep D-01 not-assessed and unchecked until the full import journey is exercised. No customer drawings were used.

