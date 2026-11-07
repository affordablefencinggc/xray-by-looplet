# Q-02 Smoke tests per delivered change: analysis, one run on the tip, and a proposal for the missing step (wk-r14, 2026-11-07)

Row: **Q-02 Smoke tests per delivered change** (register line 379; partial). Acceptance sentence: "Actual screen renders with no uncaught runtime failures."
Branch `feature/proof-q02-smoke-1107` in my own clone `C:/repos/xray-engine-w-services`, from integration tip `43c5ee614`, then merged (fast-forward, nothing of mine in between) with the chief's wave 97 tip `b281600165736e2e8656dc4bad900f0afbc1391e`.
PROOF AND ANALYSIS ONLY: no script, source, workflow, register, package.json or src-test-files.json change.

## 1. The remaining boundary, in the words of the title

The acceptance sentence ("actual screen renders with no uncaught runtime failures") is met for every screen the gate can reach, and a current run is green (section 3). What is NOT met is the title: "smoke tests PER DELIVERED CHANGE".
A standing gate over every screen exists and is good (634 screens, both sizes, five states, six dialogs); what does not exist is anything that makes it run for each change that is delivered. Today it is a command someone has to remember.

## 2. Is there a delivered-change hook? No: executed output in `tests/where-the-smoke-runs.txt`

- Git hooks: `core.hooksPath` is unset, there is no `.githooks` or `.husky`, `.git/hooks` holds only samples.
- The harness guardrail hook (`scripts/guardrails/hook.mjs`, a Claude Code hook): 0 mentions of the smoke; it covers `git add`, worktrees, installs, force-push, process kills and the checkpoint label, not a gate.
- The gates lists the chief and the chats follow (`CLAUDE.md` "Gates:", `NEXT-CHAT-HANDOVER.md` GATES): no mention of `smoke:screens`. FINISH-LINE-v4 (2026-10-28, `C:/repos/xray-coordination/FINISH-LINE-v4-2026-10-28.md`) item 13 says the screen smoke gate "becomes a required merge gate, default: yes", but nothing wires or reminds it.
- npm: `smoke:screens` (runs the crawler against an already running server). The wrapper `scripts/smoke-screens-run.mjs` (starts and stops its own server) is called only from `.github/workflows/ci.yml` line 200.
- CI: that step is the only automatic caller, and it has never run: all 129 workflow runs ever made on the private GitHub copy ended `startup_failure` in 0 seconds with no jobs, the repository lists 0 workflows (read-only GETs in wave 90, `proof/growth/2026-11-06-q02-smoke-gate/github/actions-readout.txt`), and in any case ci.yml triggers on pushes to `main` and `recovery/**` and on pull requests to `main`, not on the integration branch `codex/automatic-live-plan-trace-20261017` the work is merged on.

A live example of why this matters: between the tip I smoked (`43c5ee614`) and the tip I merged (`b28160016`), 4 app files changed within hours (`SourceModelViewer.tsx`, `planCameraPose.ts` (new), `architect/alterationSchedules.ts`, `architect/transforms.ts`; same file, section 6 of `tests/where-the-smoke-runs.txt`). Nobody's process would have run a smoke between them.

## 3. What the 2026-10-26 to 11-07 changes to the smoke scripts added, and why proof-expiry says "stale"

All of them are from one day, 2026-10-28 (w-quality), three commits; nothing has changed in `smoke-all-screens.mjs`, `smoke-screens-lib.mjs`, `smoke-screens-run.mjs` or `smoke-screens-lib.test.mjs` since (0 commits after that day):
- `af83f3ce6`: the gate walks states that put data on the screens (a saved design with its register synced and a drawing set issued; a priced worksheet with an issued quote; a plan traced into a 3D model; each a fresh profile, a state that cannot be set up fails the run) and the header and bottom dialogs with their own tabs (Project, MCP, Commands, Settings, Live assistant, Diagnostics); the new wrapper `smoke-screens-run.mjs` (own server, stops it); the `ci.yml` step and a contract test (`desktop-build-contract.test.mjs`) that fails if the step is removed.
- `97fab00ee`: a drawer that stays open after Escape is closed, so later dialogs are captured without it.
- `f3ad23d8b`: an application that is gone after its state was set up is a reported failure, not a crash of the gate.
The register text already carries all of this (the 2026-10-28 update and my 2026-11-06 update naming code commit `f3ad23d8b`). `proof-expiry --register` says "stale" for Q-02 only in its section for PARTIAL rows with a pinned proof: that pin is the old 2026-10-22 package's `verify.mjs` (H0 `75db2492`), which predates the three commits. It does not mean the row's text is behind. A fresh pin-verify of a new Q-02 package would clear the word; it does not move the boundary.

## 4. One run on the tip (both sizes, one headless browser, one server on 8121, stopped after)

- Full gate: `node scripts/smoke-screens-run.mjs --port 8121 --out <scratch>/out --sheets` on `43c5ee614` with a clean tree: **exit 0, 634 screens, 0 problems, 16 min 56 s wall** (`gate/gate-full-43c5ee614.log`, `gate/smoke-screens-full-43c5ee614.json`, `gate/run-header.txt`). Per viewport and state, all 0 problems: 1280x800 empty 61, drawing 67, design 61, priced 61, traced 67; the same counts at 834x1112. The wrapper started and stopped its own server; port 8121 had no listener afterwards (checked). The separate server I used for the framing diagnostics (section 2 of the other package) was stopped after an identity check of its PIDs, creation times and parent chain, and the port was free again.
  Load before the run: CPU 37 percent, 65 node and 97 chrome-family processes machine-wide (other chats and the owner's browsers), 50.7 of 127.8 GB free; I started nothing else while it ran.
- The same 634 screens as wave 90's run (`proof/growth/2026-11-06-q02-smoke-gate`), except that four Diagnostics screens carry counters in their names that moved (Logs 33 to 34, Errors 1 to 2 on the desktop priced screens). The body text of 603 screens is within 2 percent of wave 90's; 29 differ more, all text changes from other waves, none a problem (the BCF issues tab on 14 screens, 1,528 to 1,569 characters on the empty state at desktop; "About this build" on 10; the Visualise views on 5).
- Quick run on the merged tip `b28160016`: `--states traced` (the state that renders the 3D viewer my fix changed), both sizes: **exit 0, 134 screens, 0 problems, 3 min 46 s** (`gate/gate-traced-b28160016.log`, `gate/smoke-screens-traced-b28160016.json`). That time includes the server start and the plan trace; "one state at both sizes about 70 seconds" in my wave 90 note was for a lighter state, not this one.
- NOT done: the full 17-minute gate on `b28160016`. The two architect files that changed since the full run (`alterationSchedules.ts`, `transforms.ts`) are on screens the design and priced states walk, which the quick run did not cover. So the full-run result is for `43c5ee614` and the quick run is for the traced screens only; I say so rather than claim the merged tip is fully smoked.
- What I opened: 4 of the 84 contact sheets (`runs/full-1280x800-traced-sheet-04.png` the Design architectural-workspace tabs and the Visualise views; `runs/full-834x1112-priced-sheet-05.png` the Estimate price books, priced worksheet and Checks; `runs/full-1280x800-design-sheet-02.png` Takeoff quantities and Design workspace and source annotations; `runs/full-834x1112-empty-sheet-01.png` Drawings, Takeoff, Quantities) and one single capture (`runs/full-1280x800-empty-diagnostics-errors-2.png`); every screen showed content, none an error message, none sideways overflow I could see. The other 80 sheets and the 634 captures rest on the gate's own checks.

### Two observations from the run (neither is a failure of the gate as written)

1. At 1280x800, in every state, the app's own Diagnostics > Errors tab lists 2 entries "window / error: ResizeObserver loop completed with undelivered notifications" (opened in `runs/full-1280x800-empty-diagnostics-errors-2.png`); at 834x1112 it lists 0. It is the browser's well-known benign notification and the gate does not count it (it is not a Playwright page error), the same in wave 90 (2, 2, 2, 1, 2). But the gate visits that tab and prints the count: it could read the entries and fail on any it does not know to be harmless. A person opening Diagnostics at desktop sees two "errors" on a clean start.
2. The crawl reports `skippedGroups`: 6 (Design > "Architectural views", empty, design and priced states, both sizes): groups it found and then could not find again when it came back. The same 6 as wave 90. A skipped group does not fail the run; I did not investigate why they vanish.

## 5. Proposal: a gate stamp, so "per delivered change" is a check, not a memory (NOT built; one go needed)

The smallest thing that makes the gate per-change without GitHub: a stamp recording "the full or quick smoke was green at commit X", and a check that says whether a commit about to be pushed has app code newer than the stamp. All new files:

1. `scripts/smoke-gate-stamp-lib.mjs` (pure): which paths count as app code for the smoke (`src/`, `public/` except `public/industry-coverage/`, `index.html`, `vite.config.*`, `package.json`, `package-lock.json`, `tsconfig*.json`, `engine/`), whether a stamp is valid for a commit given the files changed since the stamped commit, and the refusal to stamp a result that is not ok, has no screens, or does not cover both sizes.
2. `scripts/smoke-gate-stamp.mjs` (CLI): `run [--quick]` calls the existing wrapper (own server, own port, temp out dir) and records the stamp when it exits 0; `record <smoke-screens.json>`; `check [--ref HEAD]` exits 0 and prints "smoke green at <sha> (full or quick, time); no app file changed since" or exits 1 and lists the app files changed since the stamp (or says there is no stamp and how to make one). The stamp lives in the clone's git dir (`git rev-parse --git-path`), so it is per clone, never committed, never in the way.
3. `scripts/smoke-gate-stamp.test.mjs` (new suite): path classification, validity with and without changed app files, refusal of failed, empty and one-size results; each broken once on purpose.
4. OPTIONAL, a separate commit the chief may leave out: in `scripts/guardrails/hook.mjs` (pre-tool), a `git push` that names the integration branch asks (does not deny) when `check` exits 1, with the one-line way to clear it; two cases in `scripts/guardrails/hook.test.mjs`. This binds Claude Code chats only (a Codex chat, a person's terminal or a plain `git push` bypass it), which is why it asks.
5. The chief's own lines, not mine to edit: a "Gates:" entry in `CLAUDE.md` (`node scripts/smoke-gate-stamp.mjs run --quick` before a push, `run` before a release wave), an npm script if wanted (`package.json`), the new suite in `scripts/src-test-files.json` or the `npm test` list.

Which rows list these files: none. The new files are listed by no row; `hook.mjs` and `hook.test.mjs` are listed by NO register row, ticked or not; the smoke scripts (Q-02, partial) are not touched. So nothing verified expires, and Q-02's own text would gain one clause (a local gate stamp checked before push; the pipeline still has never run) in the chief's register edit.
Cost to build: my estimate is about two hours, with the break-on-purpose and one demonstration (`run --quick`, then `check` green, then a one-line app change and `check` red). What it does not do: it does not prove the smoke ran on the exact tree pushed beyond "no app file differs since the stamped commit"; it does not fix GitHub Actions; and a 17-minute full run on a loaded machine is a cost the chief pays before a release wave, with the 4-minute traced quick run before ordinary pushes (those two run times are measured above; the two hours is an estimate).

Alternatives, smaller or different: (a) only add the line to the gates lists and rely on memory (no code; the point of the row is that memory is the gap); (b) fix GitHub Actions (owner question 54, needs someone to read the Actions page for the real startup_failure message), after which ci.yml's push filter still has to include the integration branch.

## 6. Owner questions (for the ROAD file; none answered here)

1. Does "per delivered change" mean per merge into the integration branch, per push, per commit, or per release? (This decides whether the stamp is checked before every push or before release waves only.)
2. May the chief's merge procedure include `smoke-gate-stamp.mjs run --quick` (about 4 minutes) before every push and `run` (about 17 minutes) before a release wave, as the local stand-in until Actions runs? (Refines owner question 54.)
3. Is the 17-minute full run acceptable machine load while the owner is working (the machine was slow today for other reasons), or should full runs happen overnight only?
4. Should the gate treat the app's own Diagnostics > Errors entries as failures (the ResizeObserver notification would need an allow-list entry), and should a skipped group fail the run?

## Limits

Development server in headless Chromium at 1280x800 and 834x1112; the gate only opens screens and presses nothing that changes data, so dialogs and wizards it does not open (12 of 15 workspace dialogs) are covered by their own rows; no production, native or hardware claim; Jev review is pending and this is not an approval. This is not a tick or a re-pin: Q-02 stays partial on "per delivered change".
