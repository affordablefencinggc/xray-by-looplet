# X-Ray by Looplet: remaining build process

Read this first in every session. Detail lives in `PROFESSIONAL-A-Z-CHECKLIST.md` (the 375-row register), `NEXT-CHAT-HANDOVER.md` (gates, standing rules, blockers) and `AZ-WAVE3-LEDGER.md`.

## Countdown

Refresh with `node scripts/build-countdown.mjs --write` after every row tick (it rewrites the block below from the register and git history). Without `--write` it only prints.

<!-- countdown:start -->
Measured 11 Nov 2026, 1:33 am Brisbane at 79a02aaba.

**273 of 375 rows to go** (102 verified, 27.2% complete).

| Pool | Rows | Countdown at the measured rate |
|---|---|---|
| Proof work (not-assessed + partial) | 107 | 29d 23h, about 2026-12-10 |
| Build work (gap + planned + failed) | 147 | 41d 4h, about 2026-12-21 (lower bound: these need features, not proof) |
| In progress | 0 | counted in the total below |
| Dependency-blocked | 19 | clock stopped until an account service or credential is chosen |
| **Everything** | **273** | **76d 11h, about 2027-01-26** (lower bound) |

Rate: 25 rows verified in the last 7 days = 3.57 rows/day, calendar time.

Rows left per category: A 14/14, B 9/14, C 6/14, D 1/15, E 1/15, F 6/14, G 14/14, H 4/14, I 10/14, J 13/14, K 14/14, L 14/14, M 14/14, N 14/14, O 14/14, P 13/14, Q 11/14, R 4/14, S 14/14, T 2/15, U 12/14, V 14/14, W 14/14, X 7/14, Y 14/14, Z 12/14, SO 5/5, PH 3/3.
<!-- countdown:end -->

The rate is calendar time measured from verified-row ticks in git over the last 7 days. The proof pool's countdown is realistic because recent rows were proof-only work on existing features. The build pool's countdown is a lower bound: gap rows need real features, and 13 whole categories (G, H, J, K, L, M, N, O, S, W, Y, SO, PH) need engineering engines that do not exist yet.

## Launch scope (Daniel, 2026-10-22)

"residential. commercial. architecture. engineering, electrical". Mapped to categories B C D E I P Q R T U X Z (core drawing, sheets, takeoff, pricing, saving, imports, review, release) plus F (construction), S (structural), H (HVAC, plumbing, fire) and N (electrical): 208 rows left, about 112 days at 1.86 rows/day. Left out for now: A G J K L M O V W Y SO PH (148 rows). Live clock: `planning/whats-left.html`.

## Order of work

1. **The document rows are assessed (25 Oct 2026).** No row is not-assessed any more. 13 of the 15 document rows are verified (D-15 among them); D-11 (no OCR) and D-12 (no drawn callout symbol or exported hyperlink) are partial. Do not restart the old D-15 plan.
2. **Codex (handover of 2026-11-09, supersedes the older brief below where they differ): read `codex-work/CODEX-HANDOVER-2026-11-09.md`; Codex reports ONLY in `C:\repos\xray-coordination\CODEX-COMMS.md`.** It takes six lanes of separate work, 158 rows that never overlap the Claude lanes: electrical engines N-02 to N-06 and N-08 to N-13, HVAC H-03 to H-05 and H-12, structural S, procurement P, set-out SO and PH-02/03, and the later engines G Y L O J K M W. `node scripts/who-lists.mjs <path>` says which ticked rows list a file before anyone edits it. Older brief: Codex has three whole topics in `codex-work/` (read `codex-work/README.md`): the drawing and takeoff editor (C-01/02/05 to 08/10 to 13, T-06/14/15, U-10), electrical (N-01 to N-14) and 3D review (R-01 to R-14, plus the Visualise first screen). Codex works in its own clones, delivers branches through `C:\repos\xray-coordination\codex-outbox.md`, and the chief chat merges them. Before picking a row in those lists, run `node scripts/coord/board.mjs status` and read the outbox; do not start the same rows in another chat.
3. **The 106 partial rows.** Close the named remaining boundary of each (usually inspected desktop and tablet captures, or proof across the whole app instead of one surface). Concentrated in C, T, D, I, R, X and Z; the C, N, R and T ones are in Codex's topics.
4. **Delivery waves for gap rows**, in the register's dependency order: project lifecycle (B, D, V), sheet sets and safe removal (D, T), rate books and worksheet mapping (E), bounded Firecrawl search with review before applying a rate (P, X), staff handoff then team storage (A, B, V), discipline scenarios (G to O, S, W, Y), then working-day and disaster-recovery runs before the release rows (Q, Z).
5. **Dependency-blocked rows (19)** wait for a decision: an account service (all of A, much of V and Z) or a live search credential.
6. **Known blockers:** B-05 offline restart (the app-shell service worker exists, public/xray-sw.js; still open: no OS airplane-mode run, development server only, no production build or installed app, and a restart is proved only for what the page loaded), U-03 multi-monitor and tablet gaps, B-11 forced mid-write termination, B-09/B-12/B-13 clean machine, Q-11 reproduced build, Q-13 installed-app verification (failed).

## Per-row shape (do not skip steps)

- **H0** code and test commit. Register every new suite in `scripts/src-test-files.json`; `node scripts/run-src-tests.mjs` refuses an incomplete manifest. Break the fix on purpose and watch the new test go red.
- **H1** proof and tick commit. Create the proof record first, then edit the row, then run `node planning/professional-coverage/generate.mjs`, then commit the proof package (checked rows must name tracked paths that exist).
- **H2** commit-pinned `verify.mjs` plus `verification.log`; commit locally and hand over to the chief / Daniel (NEVER push to GitHub without Daniel's explicit `push` + pre-push malware, config-integrity, and secret diff audit; see `C:/repos/xray-coordination/SECURITY-HANDOVER-2026-12-05.md`).
- Gates: `node scripts/check-banned-dependencies.mjs`, `node scripts/check-build-bootstrap-integrity.mjs`, `node scripts/run-src-tests.mjs`, `npm run typecheck`, `npm run build`, and the planning suites listed in `NEXT-CHAT-HANDOVER.md`.

## Standing rules

- Stage explicit paths only; never `git add -A`, `git add .`, reset --hard, clean, rebase or force-push.
- Synthetic fixtures only in public proof: no customer plans, addresses or imagery. Keep new proof text ASCII.
- Browser evidence at desktop 1280x800 and tablet 834x1112 only, with real pointer events; inspect every capture before claiming it.
- Screenshots (Daniel, 2026-10-31): every non-duplicate screenshot or proof capture is also filed in C:/Users/danie/Pictures/xray/xray, organised as <category letter>/<row>/<date>/<label>-<desktop|tablet>-<red|green>-<name>.png. File them with `node C:/repos/xray-coordination/shot-filer.mjs <folder-or-image> --row C-11 --label <name> --apply` (without --apply it only previews; any file already in the library by SHA-256 is skipped). proof/growth still holds the evidence that tests and the register name; the library is the browsable copy. Loose files already in that folder stay where they are.
- Jev review is pending: never claim approval. No production, native or hardware claim without that evidence.
- After a Vibe launch run `git restore -- .gitignore` (Vibe rewrites it; `.claude/` is tracked on purpose).

## Working rules for chats (Daniel, 2026-10-24)

These apply to every chat on this repo and are enforced where a tool can enforce them (`scripts/guardrails/hook.mjs`).

1. **No worktrees. At all.** `git worktree add|move|lock|repair`, the EnterWorktree tool and an agent started with isolation "worktree" are blocked. An existing worktree is removed with `git worktree remove` once it is clean and its branch is safe.
2. **Feature branches only.** Do each piece of work on `feature/<area>-<short-name>`, branched from the integration branch `codex/automatic-live-plan-trace-20261017`, and merge it back with `git merge --no-ff` once its gates pass. A folder has exactly one branch checked out, so never switch the branch of a folder another chat is using. To work in parallel, make your own `git clone` in a sibling folder (for example `C:\repos\xray-engine-<chat>`), never a worktree. Chats already working in `C:\repos\xray-engine` finish and commit their current work there, then start the next piece on a feature branch.
3. **Check the other chats before you edit.** At the start of a task and before touching a file, run `node scripts/coord/board.mjs status`, look at `git status` and `git log` for what others are changing, then claim your files: `node scripts/coord/board.mjs claim --chat <your name> --paths <files or folders> --plan "<what and why>" --branch <your branch>`. Release them when you commit: `node scripts/coord/board.mjs release --chat <your name>`. The board lives outside the repository (`..\xray-coordination\board.json`) so separate clones share it.
4. **If your files collide with another chat's, stop.** Do not edit them. Message that chat (SendMessage) and wait for its reply that it has finished. A claim marked STALE (over 12 hours old) is not a licence to proceed: message first.
5. **Never touch another chat's files.** Do not edit, restore, revert or stage a path you did not change yourself. Shared files (the register `PROFESSIONAL-A-Z-CHECKLIST.md`, `public/industry-coverage/`, `scripts/src-test-files.json`, `package.json`, this file) are claimed like any other: claim, make a small change, commit, release.
6. **Ask Daniel before downloading or installing anything (Daniel, 2026-10-26; tightened 2026-12-05).** Do not download, install, add or upgrade any package or tool (`npm/pnpm/yarn/bun install/ci/add/update`, bare `npx` without `--no-install`, `pip install/download`, `uv/uvx`, `cargo install/fetch/update`, `go install`, `deno cache`, `winget/choco/scoop/brew`, browser downloads, `curl|sh`, `irm|iex`) without his explicit yes: say what, from where and why, then wait. This includes `npm ci` in your own clone. Do not edit the dependency lists (`package.json`, `package-lock.json`, `engine/python/requirements.txt`, `Cargo.toml`, `Cargo.lock`) to add one either. For Claude chats the guardrail hook asks; Codex and Gemini chats follow this rule by its words (see `C:/repos/xray-coordination/SECURITY-HANDOVER-2026-12-05.md`).
