# GATE-01 Milestone two planning, proof expiry and row checks

These commands ran on the private H1 collection `01f15c1ba936fa234dd22be0a2e9c72791065be7` with the same product sources and source suite manifest as `fd717fb507fea7c480a4ab88ce6b0cfd23072ec9`.

| Command | Exit | Measured outcome |
| --- | ---: | --- |
| `node --test --test-reporter=tap planning/professional-coverage/*.test.mjs planning/industry-work/coordination.test.mjs` | 0 | 42 tests, 42 passed, 0 failed, 0 skipped |
| `node --test --test-reporter=tap scripts/register-status.test.mjs scripts/proof-expiry.test.mjs` | 0 | 16 tests, 16 passed, 0 failed, 0 skipped |
| `node scripts/proof-expiry.mjs` | 0 | 25 verified package proofs, 25 current, 0 expired and 0 unpinned |
| `node scripts/proof-expiry.mjs --register --strict-register` | 0 | 77 other ticked rows, 77 current, 0 expired, 0 missing code commit, 0 missing dependencies, 0 unknown commit |
| `node scripts/register-status.mjs --check-export` | 1 | All 375 IDs compared. The three pre-existing acceptance differences are C-13, D-14 and T-10. |
| `node proof/growth/2026-12-04-s02-material-revisions/verify.mjs --integrated` | 0 | The actual Structural schema retained 10.000 lb/ft, 14.882 kg/m and 29.764 kg through project save/reopen; 172 independently calculated masses matched. |
| `python proof/growth/2026-12-04-s03-load-contributions/verify-contributions.py` | 0 | 60 combinations, 120 case sums, 120 factored contributions, 60 combined totals and 40 member weights matched exact arithmetic. |
| `node proof/growth/2026-12-04-s13-bar-drawing/verify.mjs` | 0 | The archived synthetic PDF matched its registered and project SHA-256, the component displayed the four different mark outcomes, and 96 generated comparisons matched. |

The package expiry report also found 33 older pinned partials, 2 fresh and 31 stale. These advisory counts do not determine the three partial assessments. The row replays used synthetic data; this governance step performed no live browser or installed-app checks.
