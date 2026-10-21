# X-Ray by Looplet: remaining build process

Read this first in every session. Detail lives in `PROFESSIONAL-A-Z-CHECKLIST.md` (the 375-row register), `NEXT-CHAT-HANDOVER.md` (gates, standing rules, blockers) and `AZ-WAVE3-LEDGER.md`.

## Countdown

Refresh with `node scripts/build-countdown.mjs --write` after every row tick (it rewrites the block below from the register and git history). Without `--write` it only prints.

<!-- countdown:start -->
Measured 22 Oct 2026, 1:00 am Brisbane at 174ab0c7.

**356 of 375 rows to go** (19 verified, 5.1% complete).

| Pool | Rows | Countdown at the measured rate |
|---|---|---|
| Proof work (not-assessed + partial) | 102 | 54d 22h, about 2026-12-15 |
| Build work (gap + planned + failed) | 235 | 126d 13h, about 2027-02-25 (lower bound: these need features, not proof) |
| In progress | 0 | counted in the total below |
| Dependency-blocked | 19 | clock stopped until an account service or credential is chosen |
| **Everything** | **356** | **191d 17h, about 2027-05-01** (lower bound) |

Rate: 13 rows verified in the last 7 days = 1.86 rows/day, calendar time.

Rows left per category: A 14/14, B 10/14, C 11/14, D 12/15, E 14/15, F 14/14, G 14/14, H 14/14, I 14/14, J 14/14, K 14/14, L 14/14, M 14/14, N 14/14, O 14/14, P 14/14, Q 11/14, R 14/14, S 14/14, T 11/15, U 14/14, V 14/14, W 14/14, X 13/14, Y 14/14, Z 14/14, SO 5/5, PH 3/3.
<!-- countdown:end -->

The rate is calendar time measured from verified-row ticks in git over the last 7 days. The proof pool's countdown is realistic because recent rows were proof-only work on existing features. The build pool's countdown is a lower bound: gap rows need real features, and 13 whole categories (G, H, J, K, L, M, N, O, S, W, Y, SO, PH) need engineering engines that do not exist yet.

## Launch scope (Daniel, 2026-10-22)

"residential. commercial. architecture. engineering, electrical". Mapped to categories B C D E I P Q R T U X Z (core drawing, sheets, takeoff, pricing, saving, imports, review, release) plus F (construction), S (structural), H (HVAC, plumbing, fire) and N (electrical): 208 rows left, about 112 days at 1.86 rows/day. Left out for now: A G J K L M O V W Y SO PH (148 rows). Live clock: `planning/whats-left.html`.

## Order of work

1. **D-15 Visual and vector revision delta (in progress).** H0 done: `8be7b0c2` fixed key-order false changes in `src/studio/architect/revisionDelta.ts` and added `revisionDeltaIssues.test.ts`. Next is H1: a browser harness under `proof/growth/2026-10-22-d15-revision-delta/` at desktop 1280x800 and tablet 834x1112, then `steps/D-15.md`, the row tick, `validation.json` and the crosswalk test to 20, `generate.mjs`, and the proof commit. Then H2: `verify.mjs` pinning both commits.
2. **The other 11 not-assessed document rows:** D-01, D-03 to D-08, D-10 to D-13. Each needs a fresh row-specific review first; it may land as verified, partial or gap.
3. **The 90 partial rows.** Close the named remaining boundary of each (usually inspected desktop and tablet captures, or proof across the whole app instead of one surface). Concentrated in C, T, D, I, R, X and Z.
4. **Delivery waves for gap rows**, in the register's dependency order: project lifecycle (B, D, V), sheet sets and safe removal (D, T), rate books and worksheet mapping (E), bounded Firecrawl search with review before applying a rate (P, X), staff handoff then team storage (A, B, V), discipline scenarios (G to O, S, W, Y), then working-day and disaster-recovery runs before the release rows (Q, Z).
5. **Dependency-blocked rows (19)** wait for a decision: an account service (all of A, much of V and Z) or a live search credential.
6. **Known blockers:** B-05 offline restart (no service worker), U-03 multi-monitor and tablet gaps, B-11 forced mid-write termination, B-09/B-12/B-13 clean machine, Q-11 reproduced build, Q-13 installed-app verification (failed).

## Per-row shape (do not skip steps)

- **H0** code and test commit. Register every new suite in `scripts/src-test-files.json`; `node scripts/run-src-tests.mjs` refuses an incomplete manifest. Break the fix on purpose and watch the new test go red.
- **H1** proof and tick commit. Create the proof record first, then edit the row, then run `node planning/professional-coverage/generate.mjs`, then commit the proof package (checked rows must name tracked paths that exist).
- **H2** commit-pinned `verify.mjs` plus `verification.log`, then push.
- Gates: `node scripts/run-src-tests.mjs`, `npx tsc --noEmit`, `npm run build`, and the planning suites listed in `NEXT-CHAT-HANDOVER.md`.

## Standing rules

- Stage explicit paths only; never `git add -A`, `git add .`, reset --hard, clean, rebase or force-push.
- Synthetic fixtures only in public proof: no customer plans, addresses or imagery. Keep new proof text ASCII.
- Browser evidence at desktop 1280x800 and tablet 834x1112 only, with real pointer events; inspect every capture before claiming it.
- Jev review is pending: never claim approval. No production, native or hardware claim without that evidence.
- After a Vibe launch run `git restore -- .gitignore` (Vibe rewrites it; `.claude/` is tracked on purpose).
