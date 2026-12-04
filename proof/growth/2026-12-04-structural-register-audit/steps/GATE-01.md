# GATE-01 Planning suites and strict proof expiry

The following checks ran directly in a private clone checked out at `c841e8dfdc68ac1f2c88c2a9be5aa05c92a8fd74` using Node 24.19.0.

| Command | Exit | Observed |
| --- | ---: | --- |
| `node --test --test-reporter=tap planning/professional-coverage/*.test.mjs planning/industry-work/coordination.test.mjs` | 0 | 42 tests, 42 passed, 0 failed, 0 skipped |
| `node --test --test-reporter=tap scripts/register-status.test.mjs scripts/proof-expiry.test.mjs` | 0 | 16 tests, 16 passed, 0 failed, 0 skipped |
| `node scripts/proof-expiry.mjs` | 0 | 25 verified package rows, 25 current, 0 expired, 0 unpinned |
| `node scripts/proof-expiry.mjs --register --strict-register` | 0 | 77 other ticked rows, 77 current, 0 expired, 0 without a code commit, 0 without files, 0 with an unknown commit |
| `node scripts/register-status.mjs --check-export` | 1 | 375 register and 375 CSV rows. The same prior three acceptance differences remain in C-13, D-14 and T-10. No S-row difference. |

The package report also counted 33 partial rows with pins, 2 fresh and 31 stale. These advisory counts describe existing unticked evidence. The strict checks cover the 102 rows already marked verified. The eight proposed structural rows are assessed as gaps on this commit and contribute zero to those 102.

The [standardized register paragraphs](../REGISTER-TEXT.md) supply the required wording and complete citations. At the code commit, S-05 and S-09 had package READMEs without the prescribed final Pin line. S-06/S-07/S-08/S-10/S-11/S-12 had named row steps and no package README. The S-07 and S-10 row steps and S-10 wave-zero notes also used non-ASCII symbols. The [H1 packet correction](H1-01.md) resolves these issues. The standing planning suite checks paths named by the authoritative register. The separate packet verifier checks proposed handoff format.

The authoritative register, coverage outputs and suite manifest had no changes between `c7a37e11e` and the combined code commit. Product builds, browser tests and the eight rows' engineering validation are separate checks. This governance step used no UI or screenshots.
