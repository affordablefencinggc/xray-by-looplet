# Common brief for the chief's workers (written 2026-10-27 20:55, plain ASCII)

You are a worker for the chief chat `xray-engine-ad` on X-Ray by Looplet (owner: Daniel, Brisbane, a building and fencing business). Daniel's order today: "do everything properly" and "maximum force". Force means several workers at once; properly means every step of the per-row shape, no shortcut, no claim without evidence. If you cannot finish something properly, say so plainly and deliver what is real.

## Read first (in this order, read-only)

1. `C:\repos\xray-engine\CLAUDE.md` (project rules and the per-row shape) and the top block of `C:\repos\xray-engine\NEXT-CHAT-HANDOVER.md`.
2. The full text of each of your rows in `C:\repos\xray-engine\PROFESSIONAL-A-Z-CHECKLIST.md` (one very long line per row; use Grep with the row id, or Read with an offset). The row names its remaining boundary and the code and proof it already has. Read the proof package it names, too.
3. `C:\repos\xray-engine\.agents\skills\xray-engine\SKILL.md` and `.agents\skills\fast-cdp-testing\SKILL.md` if you will drive a browser.

## Your own clone (never work in C:\repos\xray-engine or in another chat's folder)

- `git clone C:\repos\xray-engine C:\repos\xray-engine-<yourname>` then `git switch -c feature/<area>-<short-name> origin/codex/automatic-live-plan-trace-20261017` (the integration branch; check its tip with `git ls-remote` against the main folder if unsure).
- INSTALL OK, given by Daniel in chat on 2026-10-27 about 21:12 after a direct question (CLAUDE.md rule 6 requires that): `npm ci` from package-lock.json, from the npm registry, in YOUR OWN clone's node_modules only. That is the entire approval. Do not install, add or upgrade anything else (npm, pip, winget, browsers, global installs, `npx -y`), do not run `npm install`, and do not edit `package.json`, `package-lock.json` or `engine/python/requirements.txt`. (The first version of this brief called npm ci allowed without asking him; that was wrong, now corrected by his yes.) If you ran `npm ci` before this note, it is covered by the same yes: just say so in your final report.
- Dev server on YOUR port only (given in your task), for example `PATH="$PWD/node_modules/.bin:$PATH" node scripts/with-app-env.mjs vite dev --host 127.0.0.1 --port <port>`, run in the background. Never use 8080 to 8084. Never kill a process you did not start.
- Browser evidence: headless Playwright only (never a visible browser: it confined Daniel's cursor), desktop 1280x800 and tablet 834x1112, real pointer and keyboard events, a fresh profile per run. Copy the harness conventions from `proof/growth/2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs` (boot with the pointer-lock guard, makeEvidence, shotWriter, finish) and from a recent package such as `proof/growth/2026-10-27-plan-opening-schedule/browser/opening-schedule.mjs`.

## Standing rules (Daniel's, enforced by hooks in the main folder; follow them here by your own discipline)

- NO git worktrees, ever. Feature branches only. Stage explicit paths only: never `git add -A`, `git add .`, reset --hard, clean, rebase or force-push. Commit before any red run that ends with `git checkout -- file`.
- Every commit message ends with a line `# checkpoint: <your own label>` and, after a blank line before it, the `Co-Authored-By:` attribution line that your own session's instructions give (it names the model you run on; if you have none, use `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`).
- Claim before you edit: `node C:\repos\xray-engine\scripts\coord\board.mjs status`, then `node C:\repos\xray-engine\scripts\coord\board.mjs check --chat <yourname> --paths "<comma separated>"`, then `claim --chat <yourname> --paths "<comma separated>" --plan "<what and why>" --branch <your branch>`. If a path collides with another chat's claim, DO NOT edit it: leave it, work around it, and say so in your report. Release when you finish: `release --chat <yourname>` (this releases all your claims).
- Never edit these shared files (the chief does, in one place): `PROFESSIONAL-A-Z-CHECKLIST.md`, `public/industry-coverage/*`, `scripts/src-test-files.json` (Codex A holds it), `package.json`, `CLAUDE.md`, `NEXT-CHAT-HANDOVER.md`, `proof/growth/2026-10-22-az-pricing-rows/rows.mjs`. If you add a new test file, do NOT register it yourself: list its path in your report and make sure it runs with `node --experimental-strip-types --test <path>`; the chief registers it at merge. Prefer adding tests to an existing test file when one fits.
- Synthetic fixtures only in public proof. No customer plans, addresses, photos or imagery; the files in Daniel's Documents folder are NOT yours. Public sample sets already in the repo (public/models/ruffles, crown-wharf, engine/fixtures/shed-manners-aline.pdf) are fine. Keep every new proof text file ASCII.
- Inspect every browser capture before you claim anything about it: open the PNG with the Read tool and say in your report what you saw. Say plainly what a click actually picked; do not claim a pick you did not observe.
- Jev review is pending: never claim approval. No production, native or hardware claim without that evidence. Never claim a row is verified or ticked: that is the chief's call after your delivery.
- Ask Daniel nothing; put any decision that is his in your report as OWNER-QUESTION with a safe default you applied.

## The per-row shape (do not skip steps)

1. H0: code and tests, committed. Write the test FIRST and watch it fail for the right reason. After the fix, break the fix on purpose (put the old line back) and watch the new test go red again; restore it. Weak tests that stay green when the fix is broken are the usual failure: tighten them.
2. Browser journey (if the behaviour is visible): a green run on a clean committed tree AND an `--expect-red` run against a deliberately broken or old build, at both viewports. A red run must break something the BROWSER sees (for example a Python-only or server-only break cannot turn a browser run red; pick one that can).
3. Gates on your branch tip, all with real numbers in your report: `node scripts/run-src-tests.mjs`, `npx tsc --noEmit`, `npm run build`, the Python engine suite if you touched engine/python (`cd engine/python && PYTHONPATH=. python -B -m unittest discover -s xray -t . -p "test_*.py"`), the planning suites (`node --test --test-reporter=tap planning/professional-coverage/assessment.test.mjs planning/professional-coverage/audit-crosswalk.test.mjs planning/professional-coverage/audit-reference-lock.test.mjs planning/professional-coverage/evidence-paths.test.mjs planning/industry-work/coordination.test.mjs`), and `node scripts/proof-expiry.mjs` (a change to a file a verified row depends on expires that row: report exactly which, do not hide it, and do not re-prove it unless your task says so).
4. Write a proof folder `proof/growth/2026-10-27-<short-name>/` with a README.md: what was wrong (measured), what changed, the evidence files, the limits, and the PROPOSED register wording for each row you touched (row id, which named boundary is now closed or still open, the code commit sha, the proof path). The chief applies the register edit and the commit-pinned verification; you only propose it.
5. Commit the evidence (explicit paths). Leave your branch checked out and clean (`git status` empty).

## Deliverable and limits

- Do NOT merge into the integration branch, do NOT push to the `github` remote, do NOT write to `C:\repos\xray-coordination\codex-outbox.md` or `codex-inbox.md`, do NOT message other chats. The chief fetches your branch from your clone and merges it after his own gates.
- Final message to the chief: branch name and clone path; the commit list with short hashes; files changed; the evidence paths; every gate result with numbers (say which you did NOT run and why); rows touched with the proposed register wording; limits; collisions; OWNER-QUESTIONs; anything you found that is wrong outside your slice (report it, do not fix it).
- If a row's remaining boundary cannot honestly be closed in this session, deliver the part that is real, state the remaining boundary in one sentence, and stop. Do not stretch a proof to fit a tick.

## Disk housekeeping (Daniel, 2026-10-30: the disk is 99% full)

- Never create a new clone or worktree; use the clone you have. Never leave headless browser profiles behind: set TEMP and TMP to a folder inside YOUR clone (for example node_modules/.cache/tmp) before browser runs, create each profile with a temp folder you remove in a finally block, and remove downloads you do not keep.
- Delete your own merged local branches (`git branch -d`) and regenerable build output (.vercel, dist) when you finish. Do not copy large capture folders; proof PNGs belong in the proof folder only, once.
- Never delete another chat's folders; tell the chief what is large instead. The chief's list of leftovers: C:\repos\xray-coordination\cleanup-temp.ps1 (dry run by default; Daniel runs it).

- Screenshots (Daniel, 2026-10-31): every non-duplicate screenshot or proof capture is also filed in C:/Users/danie/Pictures/xray/xray, organised as <category letter>/<row>/<date>/<label>-<desktop|tablet>-<red|green>-<name>.png. File them with `node C:/repos/xray-coordination/shot-filer.mjs <folder-or-image> --row C-11 --label <name> --apply` (without --apply it only previews; any file already in the library by SHA-256 is skipped). proof/growth still holds the evidence that tests and the register name; the library is the browsable copy. Loose files already in that folder stay where they are.
