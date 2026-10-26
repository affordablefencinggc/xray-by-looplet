# Codex work brief for X-Ray by Looplet (written 2026-10-25)

You are Codex, working unattended on a product repo. This folder is your whole assignment: three complete topics, a way to work that cannot disturb the
other chats using the repo, and a way to hand finished work over without anyone being asked a question.

- Topic 1: `TOPIC-1-drawing-and-takeoff-editing.md` - the drawing editor and the takeoff editor (14 register rows).
- Topic 2: `TOPIC-2-electrical.md` - electrical, end to end (14 rows, N-01 to N-14).
- Topic 3: `TOPIC-3-3d-review.md` - reviewing the 3D model (14 rows, R-01 to R-14, plus two screen defects).

Suggested order if you run one session: Topic 2, then Topic 3, then Topic 1 (Topic 1 changes saved-file schemas and is the largest). If Daniel runs three
Codex sessions, one per topic, each uses its own clone (see Setup) and the board keeps them apart.

## 0. Who decides what

- Daniel (the owner) does not want questions. He runs these chats with permissions accepted and expects the work to continue. When you are unsure, take the
  conservative default, write the choice and the reason into your delivery note under "Decisions taken", and carry on with the next piece. Never stop to ask.
- The "chief" is the Claude chat `xray-engine-ad`. It merges your deliveries, pushes, and answers through `C:\repos\xray-coordination\codex-inbox.md`.
  You report through `C:\repos\xray-coordination\codex-outbox.md`. Both files live outside the repository on purpose, so every clone sees them.
- Other chats edit this repo at the same time (a features and proof chat, a Chrome evidence chat, VPM chats on other repos). The board tells you what is claimed.

## 1. Read first (in this order, about 20 minutes)

1. `CLAUDE.md` - the countdown, launch scope, per-row shape, standing rules, and "Working rules for chats" (these were set by Daniel on 2026-10-24).
2. `AGENTS.project.md` - Daniel's project instructions. Ignore `AGENTS.md`: it is a different product's sandbox contract (App Builder), not this repo's rules.
3. `NEXT-CHAT-HANDOVER.md` - the gates and the Q-01 consequence (create the proof record first, then tick the row, then regenerate). Where it says "Never ... merge ... pull",
   the 2026-10-24 rules in `CLAUDE.md` win: work on feature branches and merge with `git merge --no-ff`.
4. `PROFESSIONAL-A-Z-CHECKLIST.md` - the 375-row register. Find your rows by id (they are single lines). `AZ-WAVE3-LEDGER.md` is the ledger.
5. `.agents/skills/ledger/SKILL.md`, `.agents/skills/xray-engine/SKILL.md`, `.agents/skills/fast-cdp-testing/SKILL.md` - repo skills for proof standards and browser testing.
6. One finished row as a template: `proof/growth/2026-10-22-c12-free-dimensions/` (browser harness, `steps/C-12.md`, `verify.mjs`, `verification.log`), and for browser journeys
   with a red run, `proof/growth/2026-10-25-trace-visibility/browser/trace-visibility.mjs`.

## 2. Hard rules (each was set by Daniel or by the repo's own gates)

1. No git worktrees at all (`git worktree add|move|lock|repair` is banned). To work in parallel, use your own `git clone` in a sibling folder.
2. Never `git add -A`, `git add .`, `git reset --hard`, `git clean`, `git rebase` or a force push. Stage explicit paths only.
3. Never switch the branch of `C:\repos\xray-engine` (the shared folder) and never edit files in it. Other chats work there. You work only in your own clone.
4. Feature branches only: `feature/<area>-<short-name>`, branched from the integration branch `codex/automatic-live-plan-trace-20261017`. Never commit to the integration branch.
5. Claim files on the board before editing them, and release when you deliver. If a path is claimed by another chat, do not edit it; do another piece and note the wait in the outbox.
6. Never touch a path you did not change yourself in someone else's folder; never restore, revert or stage another chat's work.
7. Public proof uses synthetic fixtures only: no customer plans, addresses, customer-derived models or private imagery. Keep new proof text ASCII (no smart quotes, no long dashes, no arrows).
8. Browser evidence only at desktop 1280x800 and tablet 834x1112, with real pointer events (never `tap`). Inspect every capture yourself before you claim it. Phones are out of scope.
9. No production, native or hardware claim without that evidence. Jev review is pending: write "pending", never "approved". Do not claim broad completion.
10. A row is "verified" only when its acceptance sentence is demonstrated end to end by executed proof. Otherwise it is "partial" with the remaining boundary named in plain words,
    or it stays "gap". Honest partial rows are a good outcome. A wrong tick is the worst outcome.
11. Never encode a number from a standard, code or price list that the repo does not already hold under a licence. Take it from a table the user supplies, with a source and an edition
    recorded next to it (see Topic 2). Never write that a design is safe, permitted or compliant.
12. Background processes: you own what you start. Record owner, PID, creation time, command and purpose; stop each when its task ends and never leave one longer than 10 minutes unused.
    Stop only after re-checking PID plus creation time plus command. Never kill a process you did not start (not "all node", not the browser, not another chat's server).
13. Builds follow `AGENTS.project.md` (Build resource policy and Authorized local fallback): one full build at a time, label evidence with the real host.
14. Do not write secrets into the repo or the outbox. Do not call any paid API from tests.

## 3. Setup (once per topic; about 10 minutes)

Before running `npm ci`, ask Daniel for explicit approval and wait for his yes. This applies to every clone; there is no automatic dependency-install exception.

PowerShell, from `C:\repos`:

```
git clone C:\repos\xray-engine C:\repos\xray-engine-codex-t2
cd C:\repos\xray-engine-codex-t2
git checkout -b feature/electrical-wave0 origin/codex/automatic-live-plan-trace-20261017
npm ci
```

Use `xray-engine-codex-t1`, `-t2`, `-t3` for the three topics (or one folder if you run one session). `origin` is the shared folder, so `git fetch origin` always shows the integration branch.

Dev server for browser proof (pick your own port from 8101 to 8119, one per clone; 8080 and 8083 belong to other chats):

```
npx vite dev --host 127.0.0.1 --port 8101
```

Gates (run from your clone):

```
npx tsc --noEmit
node scripts/run-src-tests.mjs
node --test planning/professional-coverage/assessment.test.mjs planning/professional-coverage/audit-crosswalk.test.mjs planning/professional-coverage/audit-reference-lock.test.mjs planning/professional-coverage/evidence-paths.test.mjs planning/industry-work/coordination.test.mjs
node scripts/with-app-env.mjs vite build
node scripts/proof-expiry.mjs
```

`node scripts/run-src-tests.mjs` refuses an incomplete manifest: register every new test file in `scripts/src-test-files.json` (add lines only, never reorder).
Run `node scripts/proof-expiry.mjs` AFTER you commit code and BEFORE you deliver: it only sees committed code, and any verified or partial row whose pinned code you changed must be re-proved
(this caught two stale rows once already). A stale row blocks delivery.

## 4. Claim before you edit

```
node scripts/coord/board.mjs status
node scripts/coord/board.mjs claim --chat codex-t2 --paths src/studio/industries/electrical,proof/growth/2026-10-26-n-phases --plan "<what and why>" --branch feature/electrical-wave1
node scripts/coord/board.mjs release --chat codex-t2
```

Run `status` at the start of each wave and again before touching any shared file. Claim narrowly (folders or files you will really edit). Release at delivery.
A claim marked STALE (over 12 hours) is not permission to proceed: write the wait into the outbox and do another piece.

Shared hot files (claim, make the smallest possible change, commit, release; touch them ONLY in a tick commit unless noted):
`PROFESSIONAL-A-Z-CHECKLIST.md`, `planning/professional-coverage/validation.json`, `planning/professional-coverage/audit-crosswalk.test.mjs`, `public/industry-coverage/*` (generated),
`scripts/src-test-files.json` (adding suite lines is the only edit), `package.json`, `walkthrough.md`. Never edit `CLAUDE.md`, `AGENTS.md`, `AGENTS.project.md`, `NEXT-CHAT-HANDOVER.md`.

Chief-owned zones (do not edit; if you need a change, put it in the outbox): `engine/python/xray/plan_trace*.py`, `src/lib/planTrace*`, `src/studio/planTrace*.ts`,
`src/studio/sheetsLayout*`, `src/studio/SheetsResize.tsx`, `src/studio/workspacePanels.css`, `showcase/electrician/`.
(`src/studio/SourceModelViewer.tsx` is shared: claim it first. `src/studio/LiveWireframeViewer.tsx` and `src/studio/liveWireframe.css` are released to Topic 3, Wave 8 only: claim them first.)

## 5. The per-row loop (do not skip steps)

Every wave starts with a fresh, row-specific review of each row it touches (read the code, run it, compare with the register text). The register can be stale:
N-04 still says "no electrical engine exists" although `src/studio/industries/electrical/protectionCheck.ts` has been in the repo since 2026-10-22. A review may land a row as
verified, partial or gap; record the review as the first commit of the wave.

Per row, three commits (the repo's H0, H1, H2):

- H0, code and tests. New suites go in the manifest. Break the fix on purpose and watch the new test fail (keep the red log in the package's `h0/` folder), then restore it.
  Message ends `# checkpoint: <ROW>-h0`.
- H1, proof and tick. Create the proof package under `proof/growth/<date>-<slug>/` first: a Playwright harness with a green run and a `--expect-red` run against a build without the change,
  captures at both viewports, `steps/<ROW>.md` (requirement, exact commit, captures, executed checks, remaining limits). Then edit the register row, then run
  `node planning/professional-coverage/generate.mjs`, then commit the package. A checked row must name tracked paths that exist. Message ends `# checkpoint: <ROW>-h1`.
- H2, pin. A commit-pinned `verify.mjs` plus `verification.log` naming the H0 and H1 commits. Message ends `# checkpoint: <ROW>-h2`.

Tools that automate most of this: `proof/growth/2026-10-22-az-pricing-rows/tools/` (`stage-h0.mjs`, `stage-slice.mjs`, `refresh-proof.mjs`, `gen-steps.mjs`, `tick-row.mjs`, `pin-verify.mjs`).
They read a `rows.mjs` that describes the E-row lane. Copy the folder into your own package, write your own `rows.mjs`, and check the first run by hand; if a tool fails on a row
that is not an E row, fix your copy only. `tick-row.mjs` recomputes the counts from the files as they are now, which is what you want when other chats tick rows in between.

Checkpoint size: count `git status --short --untracked-files=all` before each commit. At 100 changed files stop adding scope, finish evidence and commit; never exceed 150.
Commit message style: `feat(<row>): ...`, `proof(<row>): ...`, `fix(<area>): ...`, with the `# checkpoint:` tag at the end of the subject line. Prefer small commits.

## 6. Delivery (how finished work reaches the integration branch without touching anyone's folder)

A wave is delivered when its rows are at their honest states and every gate is green. Deliver at least once per wave, and never later than every 100 changed files.

1. Merge the integration branch into your feature branch (a merge, never a rebase):
   `git fetch origin codex/automatic-live-plan-trace-20261017` then `git merge --no-ff FETCH_HEAD`. Resolve conflicts, then re-run all gates.
   Conflicts in `audit-crosswalk.test.mjs`, `validation.json` or `public/industry-coverage/*` are always the verified-row count: take the integration side, re-run
   `node scripts/build-countdown.mjs` to read the true count, re-apply your rows, and run `node planning/professional-coverage/generate.mjs`.
2. Run `node scripts/proof-expiry.mjs` on the merged tip. Re-prove anything stale.
3. Write `codex-work/deliveries/<branch-name-with-dashes>.md`: branch, tip sha, rows moved (id, before, after), gate counts, proof paths, shared files touched, "Decisions taken", known limits. Commit it.
4. Publish the branch to the shared repo's refs WITHOUT touching its working tree (this is allowed because the branch is not checked out there):
   `git push C:\repos\xray-engine feature/electrical-wave1:refs/heads/feature/electrical-wave1`
5. Release your board claims, then add one line to the outbox:
   `C:\repos\xray-coordination\codex-outbox.md` -> `2026-10-26 14:05 DELIVERED codex-t2 feature/electrical-wave1 <sha> rows N-07,N-02 (partial->partial, gap->partial) gates green`.
6. Start the next wave from a new branch off the integration branch tip (fetch again first). Do not wait for the merge.

The chief merges deliveries with `git merge --no-ff` at a quiet moment, re-runs the gates, pushes, and writes `MERGED <branch> <merge sha>` into the inbox. Until a delivery is merged, base
dependent waves on your own branch (branch from it, then merge integration into it when it moves).

If the inbox ever says `MERGE-ALLOWED`, you may merge a delivery yourself: in `C:\repos\xray-engine` run `node scripts/coord/board.mjs status` (must show no claims), `git status` (must be clean),
then `git merge --no-ff <branch>`, run the gates, and write `SELF-MERGED` into the outbox. Without that word in the inbox, never merge into the shared folder.

## 7. When something blocks you

- A gate fails: fix it, up to three honest attempts; after that record the failure verbatim in the delivery note and move to the next row. Never weaken a test or a gate to get a pass.
- A row needs something that is not available (an account service, a live credential, a licensed table, hardware): leave the row as it is, write `BLOCKED <row> <what is missing>` in the outbox, continue.
- The register text contradicts the code: trust the code, fix the register text in the review commit, say so in the delivery note.
- A claim collision: do another piece. Never edit claimed files.

## 8. Finish line

Each topic file ends with an exit checklist. When all three are done, or the three exit checklists have only blocked rows left, write `ALL-DONE` in the outbox with a one-paragraph summary of
what moved and what could not. Honest numbers beat large numbers: the register today stands at 55 verified of 375 rows (read the live figure with `node scripts/build-countdown.mjs`).
