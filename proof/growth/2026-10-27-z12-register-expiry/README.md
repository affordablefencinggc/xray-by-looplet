# Z-12: proof expiry for every ticked register row, not only the pricing-rows package

No register row is ticked or edited by this work. It closes part of the named remaining boundary of Z-12 (the expiry check covered the pricing-rows package only) and, by closing it, shows how much of "57 verified" is not backed by a code pin.

## What changed

- `scripts/proof-expiry-lib.mjs`: `registerRows` reads each ticked register row's title, the LAST `Code commit` its text names (a re-proved row names several; the newest is the one its claim rests on) and the files in the `Code:` list after it. `evaluateRegisterExpiry` judges the rows the pricing-rows package does not judge: `current` when no listed file changed since that commit, `expired` when one did, and three unjudgeable states, each a finding in itself: `no-pin` (the row names no code commit), `no-deps` (a commit but no file list), `bad-pin` (a commit this repository does not have). `summariseRegister` counts them.
- `scripts/proof-expiry.mjs`: `--register` adds the register-wide report (text, or a `register` section in `--json`) and leaves the standing output and exit code untouched; `--strict-register` makes any register finding fail the command. Without either flag nothing changed, so `npm run proof:expiry` (the gate every merge runs) behaves exactly as before.
- `scripts/proof-expiry.test.mjs`: 6 new tests (9 in all, all green): the parser (last commit, last list, an unticked row not read), the rules on a fake register (expired, no-pin, no-deps, bad-pin, current, covered rows skipped, none judged twice), the real register (every ticked row is judged either by the pricing-rows pins or by its own text, none twice and none dropped), the command's JSON and exit code, and `--strict-register`. Nine deliberate breaks of the code were each caught by at least one test (first commit instead of last; unticked rows read; covered rows judged twice; a changed file not expiring; a missing commit not noticed; a no-deps row judged current; the register section dropped from the JSON; report mode changing the exit code; strict mode ignored). The last one survived the first set of tests and is why the strict-mode test exists.

## What it finds, on integration 532cc6a4 (2026-10-27)

`node scripts/proof-expiry.mjs --register`:

| | Rows |
|---|---|
| Ticked rows in the register | 57 |
| Judged by the pricing-rows pins (existing check) | 15, all current |
| Judged from their own register text | 42 |
| ... current (no listed file changed since the proof commit) | 1 (D-10) |
| ... EXPIRED: a file the row lists changed since its proof commit | 16 (C-04, C-09, E-03, H-06, H-07, H-08, H-10, H-11, H-13, Q-01, T-04, T-07, T-12, D-04, D-14, D-15) |
| ... name no code commit at all, so nothing can ever expire them | 25 (B-01, B-04, B-07, B-10, C-03, C-14, Q-03, Q-14, T-01, T-03, T-09, T-10, T-11, T-13, X-02, Z-13, D-01, D-02, D-03, D-05, D-06, D-07, D-08, D-09, D-13) |

Read this carefully. An "expired" row means a file its own register text lists has changed since its recorded proof commit; the behaviour may well be fine (for the plumbing rows the later commits are layout fixes to result tables), but the PROOF no longer describes the code, and Z-12's own policy is to re-prove such a row or put it back to partial. A "no-pin" row is a row whose acceptance proof was written before code pins existed or without naming a code commit: it is not shown to be wrong, it simply cannot be checked, which is what the Z-12 boundary said. Only 15 of the 57 verified rows are demonstrably backed by current code; the headline of 57 verified is therefore a ceiling, not a measurement. The command prints the commits that changed each expired row's files (`node scripts/proof-expiry.mjs --register`).

## What this does not do

- It does not edit the register and it does not change the standing gate: turning the 41 findings into a failing merge gate would stop every merge until each of those rows is re-proved or put back to partial, which is the owner's decision (`--strict-register` is ready for the day it is made).
- It reads the register's own text, so a row whose `Code:` list is incomplete cannot expire from a file it forgot to list, and a changed listed file expires a row even when the change does not touch the behaviour it proved (the existing check has the same two limits).
- Re-proving the 16 expired rows and writing code pins for the 25 unpinned ones is real proof work (a harness run per row, and for several the harness itself must still exist); it is not started.

## Proposed register wording for Z-12 (the chief applies it; the row stays partial)

Add to the row: the mechanism now also has a register-wide mode (`npm run proof:expiry -- --register`, code commit to be named at merge) that judges every ticked row from the code commit and file list its own text names; on 2026-10-27 it found, outside the pricing-rows package, 16 ticked rows whose listed code changed since their proof and 25 that name no code commit. Remaining boundary: those 41 rows are not yet re-proved or pinned, the register-wide mode is report-only, and the dependency lists are whatever each row's text lists.

Development use only. No production, native or hardware claim. Jev review is pending and no approval is claimed.
