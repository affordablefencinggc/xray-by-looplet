# N-10 current-integration gates

The tested product code is pinned to b614b730c6094de2b12fa9868b89c87b63eecc19. The H1 proof checkpoint is c831ab415bf2f2dc1cf283c9e938bb52bf32f6a7; it adds evidence only.

## Gates

- N-10 focused source tests: 94 passed, 0 failed.
- Registered source test suite: 5,519 tests across 14 batches; 5,518 passed, 0 failed, and 1 was skipped by its test declaration.
- Planning tests: 70 passed, 0 failed across 9 files.
- Exact command npx tsc --noEmit: exit 0, no diagnostics.
- Full npm run build: exit 0. The local Windows Job Object hard cap was read back at 20 percent before the suspended build resumed. The job had zero active processes after exit.
- Default proof expiry: 18 verified rows current, 0 expired, 0 unpinned; 40 partial rows have pinned proofs, of which 2 are fresh and 38 stale.
- Report-only register expiry: 51 of 51 ticked rows current, 0 expired. No ticked row expired.
- H1 capture verifier: PASS for 20 reviewed attempted captures, exact dimensions and hashes (with the documented redacted MVA failure capture), 94 focused tests, and zero product-source changes.

The build log retains existing toolchain warnings: the child-process shell deprecation, ineffective dynamic imports, and bundle chunks above 500 kB. The database migration step skipped because DATABASE_URL was not set.

No dependency was installed. The approved @pdf-lib/fontkit package was already present in this clone. The proof-expiry report did not edit the chief-owned register, coverage outputs, or test manifest.

## Scope

This is a proof-only recheck. The N-10 row remains partial and unchecked because all records, routes, loss rates and splice counts are synthetic or user-entered. No production, native, hardware, live-network, safety, compliance, installation, standard, or qualified engineering sign-off claim is made. Jev review remains pending until Daniel says a model receipt counts.
