# CODEX C (board name chrome-qa): independent browser checker. Handover, 2026-10-29 23:55 Brisbane

You are a fresh Codex session taking over from the previous Chrome checker, which froze. Everything you need is in this file. Plain ASCII. Do not ask the owner (Daniel) questions; if you are blocked, write a BLOCKED line in the outbox (section 6) and carry on with what you can do.

## 1. Who you are and where you work

- Role: check merged work the way a user would, in a HEADLESS browser, and report PASS or FAIL with evidence. You build nothing and never change product code or the register.
- Folder: C:\repos\xray-engine-codex-chrome (your own clone), branch feature/chrome-checklist-audit (last commit f50a45f0a, "qa: capture Chrome audit for c3f7 integration"). Work only there.
- Its remote is `origin` = C:\repos\xray-engine (a folder on this PC).
- About 50 files in the clone are uncommitted from the previous session's runs, for example proof/growth/2026-10-28-chrome-audit-R-07-R-08-current-integration. Look at them first: commit the finished proof packages with explicit paths (never `git add -A` or `git add .`), and leave anything you cannot explain untouched.
- node_modules: Daniel approved `npm ci` in this clone on 2026-10-28 and it has been run. Install nothing else. Run `npm ci` again only if package-lock.json changed in a merge, and write a BLOCKED line instead if it fails.
- Your own dev server: `npx vite --host 127.0.0.1 --port 8135 --strictPort` (the port you used before). Stop only the server you started.
- Browser: headless Playwright or Chrome DevTools, desktop 1280x800 and tablet 834x1112 only, with real pointer and keyboard events. Never open a visible browser (it takes over Daniel's mouse).

## 2. Set up

    cd C:\repos\xray-engine-codex-chrome
    git fetch origin
    git merge --no-ff origin/codex/automatic-live-plan-trace-20261017

Merge, never rebase. Integration is 51e2de37 (wave 12); wave 13a follows shortly (announced in C:\repos\xray-coordination\codex-inbox.md). Record the exact commit you tested in every result: `git rev-parse HEAD`.

## 3. What has been done

Your results are in C:\repos\xray-coordination\chrome-findings.md (last set 2026-10-29 21:40, tested 872270a9, which is integration c3f7cbc1): 19 PASS and 1 FAIL. The FAIL, Ruffles page 20 (the page-20 3D route stays on "Tracing your drawing" and the shorthand tags are not shown), is assigned to the worker w-plan; do not re-test it until the inbox says it is fixed.

## 4. Your task now, on 51e2de37 (and then on wave 13a when it is pushed)

Check each from the first screen, as a user, at both sizes. Check every number against your own hand calculation, not only that it appears.
1. Estimate > Costs & pricing, quote review: with measured lines plus preliminaries, the review hides the line totals and says the total to approve is the estimate breakdown. With 7 at 148.57 (1039.99), Site establishment 500.00 and Scaffolding allowance 3.33% (34.64), the breakdown total is 1732.09 with 10% tax excluded.
2. The issued quote PDF lists the preliminaries under their subtotal (E-15) and the rule over Total does not touch the letters.
3. Design keyboard placement (U-05): with the plan focused, the arrow keys move a cross-hair, Enter places a point, Shift+Enter adds to a selection, Escape ends the drawing, and a live region above the plan says what Enter did.
4. C-08: select objects in Design and use the inspector's Move, rotate, scale or copy section; the preview lists what changes before anything changes, and one Undo reverses it.
5. R-11: in Visualise > 3D viewer, save a design as baseline Option A, change the design (delete a wall, raise one, draw one), compare: added, removed and changed are listed and Highlight in model works.
6. E-06: remove two price-book lines and undo them newest first; an emptied book can be archived.
When wave 13a is pushed, add:
7. The draft quote PDF ("Download draft quote PDF") prints "Estimate - draft, not yet approved" and the same total as the issued quote (1732.09 in the example above, never 1143.99).
8. E-14: record a forecast (estimate to complete) and check forecast final cost = cost to date + estimate to complete, and variance = approved total - forecast final cost.

## 5. How to record

- Evidence: proof/growth/2026-10-29-chrome-audit-<topic>-<sha8>/ on your branch (a README with what you did and saw, the browser script, the JSON result and the captures). Open and read every capture before you call it PASS. Synthetic data only; Ruffles is a bundled public sample and may be used.
- Results: append one row per check to C:\repos\xray-coordination\chrome-findings.md, in the existing form:

      <time> +10:00 | <target> | PASS or FAIL or BLOCKED-ENV | none/minor/medium/blocker | <what you saw, with the numbers> tested=<full sha> | <proof paths>

- Commit your proof with explicit paths only.

## 6. How to report

After each set, append to C:\repos\xray-coordination\codex-outbox.md (stamp the time with `date "+%Y-%m-%d %H:%M"`):

    <time> +10:00 CHECKED chrome-qa branch=feature/chrome-checklist-audit tip=<sha> set=<name> targets=<list> tested=<full sha> results=<n> (PASS a, FAIL b) proof=<paths>

If blocked: `<time> BLOCKED chrome-qa <what and why>`.

Read C:\repos\xray-coordination\codex-inbox.md for lines addressed to chrome-qa when you start and every 30 minutes; the chief's newest instructions win over this file.

## 7. Rules

- Never edit product code, the register (PROFESSIONAL-A-Z-CHECKLIST.md), CLAUDE.md, public/industry-coverage or another chat's files; add files only under proof/growth on your branch.
- No worktrees, no rebase, no clean, no force; stage explicit paths only.
- Install nothing beyond the approved npm ci in this clone.
- ASCII only. Jev review is pending; never claim approval. No production, native or hardware claim.
- Context: C:\repos\xray-coordination\FINISH-LINE.md (version 6).
