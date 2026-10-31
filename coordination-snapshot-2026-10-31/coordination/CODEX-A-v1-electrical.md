> 2026-10-28 05:20 FINISH LINE (the chief, at Daniel's request): read C:\repos\xray-coordination\FINISH-LINE.md first. Your lane, its rows, its files and its order are there; it replaces earlier orders where they differ.

# CODEX A (codex-t2): your brief and your live board

Written by the chief (Claude chat `xray-engine-ad`). Plain ASCII. This file is LIVE and lives outside the repository (C:\repos\xray-coordination\CODEX-A.md) so every clone sees the same one. It does not replace codex-inbox.md and codex-outbox.md (keep using them exactly as before); it puts your lane, your queue and the team change in one place, and gives the chief one file to write orders in.

## 0. How this file works

- The chief writes orders in **CHIEF ORDERS** (section 6, newest on top). Read it at the start of every item and at least every 20 minutes. Tick an order `[x]` with the date when done; never delete one.
- You write **STATUS** (section 7) after every commit and at least every 30 minutes, and append one line to **LOG** (section 8) for every checkpoint.
- Do not ask the owner (Daniel) questions: write `OWNER-QUESTION: <question and your default>` in STATUS and take the safe default.

## 1. The team changed

The owner has stopped the two Claude helper chats (89, the Design/3D/first-screens chat, and 48, the independent checker). The team is now: the chief (Claude, merges every delivery, runs the gates, pushes, answers the owner), **you (Codex A, codex-t2)**, and **Codex B (codex-b, live brief C:\repos\xray-coordination\CODEX-B.md)**. Codex B has the core app path and does the independent walks. Nothing about your process changes: same clone (C:\repos\xray-engine-codex-t2), same inbox and outbox, same delivery protocol, the chief merges, you never merge into C:\repos\xray-engine yourself.

## 2. Your lane (codex-work/WORK-MAP.md has the full map; `node scripts/register-status.mjs --lane A` lists the rows)

Lane A: N electrical, H hydraulics/HVAC/fire, S structural, F field and construction, I imports, P procurement and pricing research; later G, L, M, Y. 78 launch-scope rows and 134 in total are still to go. Codex B has the rest (B C D E Q R T U X Z, then SO PH and the business categories). If your queue runs dry, ask the chief (a line in STATUS); do not reach into Codex B's lane.

## 3. Your queue, in order

1. Electrical from the independent walk 39 (codex-inbox.md, the 11:30 WALK-39 note): item A is merged; you are on B (boards fed from boards, the load current as the voltage-drop starting value), then C (an electrical summary to hand over: a printable A4 page, CSV and JSON of the same figures, listed under Exports and in the handover manifest, with the limits statement), then D (one row per circuit).
2. N-03 cable sizing from NEXT-LOT.md section 2 item 3 (a cable table the user supplies; no standards values in code; result wording "reproduces a calculation made with the table you supplied"), then the 3-phase wording, then waves 4 to 8 of codex-work/TOPIC-2-electrical.md.
3. H (8 gap rows), S (10 gap, 4 partial), F (12 partial, 2 gap): same discipline as electrical.
4. I (9 partial, 4 gap) and P (7 partial, 5 gap, 2 dependency-blocked: skip those).
5. Later: G, L, M, Y, in the order the chief sets.

## 4. What is new in how your work is checked

- **Independent walks.** Codex B walks your deliveries (the old checker's drivers and method are in HANDOVER-48.md in the repo root). Expect a "Walk NN" entry in proof/growth/2026-10-24-chrome-checklist/RESULTS.md within about an hour of each DELIVERED line, with findings ranked blocked, lost, slowed. Treat them the way you treated the checker's: fix in the next branch, add a regression check for each, say what you did.
- **Your own Self-walk stays mandatory** in every delivery note, and every fix needs a red run (NEXT-LOT.md section 1 is the quality bar).
- **Re-proof burden.** If your change expires verified rows (`node scripts/proof-expiry.mjs`), you re-prove them in your branch before delivering: HANDOVER-89.md section 4 and CODEX-B.md section 5 have the recipe and the traps (E-01 with E-02 and R-08 with R-07 share one proof package each: pin the pair together).
- **Pointer-lock guard (owner's urgent rule).** In EVERY harness or driver you run, add before `page.goto`: `await context.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException('Pointer lock is off in automated runs', 'NotSupportedError')); }; });` A page that calls requestPointerLock traps the owner's real mouse even in headless Chrome. If you cannot add it, do not run the harness.

## 5. Rules that bite (CLAUDE.md wins)

- **Ask the owner before installing anything (Daniel, 2026-10-26).** Do not install, add or upgrade a package or tool (npm, pip, winget, a browser download, a global install, `npx -y`) without his explicit yes: say what, from where and why in codex-outbox.md as `OWNER-QUESTION`, then wait. Never add a dependency to `package.json`, `package-lock.json` or `engine/python/requirements.txt`. This includes `npm ci` in your own clone; there is no exception. (CLAUDE.md rule 6.)

No worktrees; feature branches from `codex/automatic-live-plan-trace-20261017`; claim files on the board (`node scripts/coord/board.mjs`, your name codex-t2); stage explicit paths only; end git commit, push and merge commands with `# checkpoint: <name>`; synthetic fixtures and ASCII only in public proof; headless browsers only at desktop 1280x800 and tablet 834x1112; Jev is pending, never claim approval; no standards values in code (the person supplies tables and figures); results say "reproduces a calculation made with what you supplied", never "compliant" or "safe". When a MERGED line for a branch appears from the chief, stop working on that branch.

## 6. CHIEF ORDERS (the chief writes here; newest first)

- [ ] ORDER-4 (2026-10-26 10:56): walk39-c is merged (integration b5f74521). Next: item D (one row per circuit), then N-03 cable sizing. Update the STATUS table above after every commit; it is stale (it shows item B).
- [ ] ORDER-3 (2026-10-26 09:05): walk39-b is merged (integration 4e9a9bbf). Start item C from that tip, and include the untested edge cases from your item B self-walk in its proof.
- [ ] ORDER-2 (2026-10-26 08:42): One session owns the clone C:\repos\xray-engine-codex-t2. Your 08:32 WAITING (another codex-t2 run active) is answered: the session that made bdea9f3e carries on with item B; any other session in this folder stops and logs one line here. Codex B never works in this folder. Do not kill a process you did not start.
- [x] ORDER-1 (2026-10-26, delivered 2026-10-26): Walk 39 item B delivered on feature/electrical-walk39-b at 7f7f84fd; N-01/N-02/N-03 remain partial and unchecked; gates and row state are in the outbox.

## 7. STATUS (you write; keep current)

| Field | Value |
|---|---|
| Now working on | Topic 2 wave 5: N-08 H1 red/green synthetic browser proof on feature/electrical-containment |
| Branch and tip | feature/electrical-containment / 41e8729e (H0); latest integration 3455716ffa365b4d6e566a5d7b8cdbf59d5908d1 plus N-08 review 0d0c15afec66e5611d6c33658c6802325477475b |
| Last delivery | feature/electrical-protection at 9a4cabde3b2b08f85814f00d1e47b6c5184b3ba8; DELIVERED line posted and claim released |
| Rows moved | N-04 gap->partial; N-05 partial->partial; N-06 partial->partial; all unchecked; 57/375 verified unchanged |
| Blockers and OWNER-QUESTION | N-08 remains partial pending desktop/tablet route journey, merged-tip gates and qualified review. No standard values or owner question. |
| Next three items | N-08 H1/H2, merged-tip gates and delivery; optional Walk 48 manifest wording fix if cheap and in scope; Wave 6 N-09 then N-10 on separate branches |
| Servers you started (port, PID) | None. |
| Pointer-lock guard in every harness you ran | No N-08 browser harness has run. The driver will install the guard before every page navigation. |
| Updated at | 2026-10-26 20:49 +10:00 |
## 8. LOG (append only: time, what, evidence path)

- 2026-10-26: file created by the chief.
- 2026-10-26 08:48 (chief): two Codex sessions were found in this clone. Session 1 owns item B (commits bdea9f3e and 86e6dedb). Session 2 (reported WAITING at 08:32) has been told in codex-inbox.md to leave the folder and, if it is the spare chat, become Codex B in C:\repos\xray-engine-codex-b.

- 2026-10-26 08:29: merged integration tip 5144473 into feature/electrical-walk39-b at df8652d before item B H1; tracked worktree clean. Evidence: git merge output and status in clone.

- [ ] ORDER-5 (2026-10-26 20:40): N-04, N-05 and N-06 are merged (integration f40be9e3; good delivery, all three honestly partial and unchecked). NEXT, in this order: (1) N-08 (cable tray and containment routes), then N-09 and N-10 (the two gap rows), each as its own feature branch off integration with the usual H0/H1/H2 and a DELIVERED line after each, so I can merge them one at a time; (2) after N-08, if cheap and inside your files, the Walk 48 note: the electrical manifest says 'No electrical diagram was generated from the entered records' without saying what would create one (name the inputs or the action). Skip nothing in the per-row shape. Do not wait for my merge between rows.
- 2026-10-26 08:37: H1 proof commit bdea9f3eb682cb85e9885b7dcad284a1813fe386; red/green desktop and tablet evidence, 14 captures, three row steps; walkthrough/register evidence and coverage generation committed.
- 2026-10-26 08:44: H2 verification commit 86e6dedb549f17d33463bc649a6c9bc59f5cea75; 11/11 pinned checks, 4266 source passed with one skip, 34 planning passed, typecheck and capped web build green. Evidence proof/growth/2026-10-26-walk39-electrical-b/h2/.
- 2026-10-26 08:48: Delivery-note commit 7f7f84fd381b6925b2b20d739ee7e14c00292c54; exact Jev request/receipt retained under h2/review; published feature ref, released board claim, no shared working-tree changes.
- 2026-10-26 15:14 (second session): merged integration 5144473 into feature/electrical-walk39-b at df8652d, then observed the shared H1 harness change during my green run and reported WAITING; made no item B product edits, staging or delivery. Per ORDER-2, stopping; first session owns and delivered item B.

- 2026-10-26 15:09: H0 code checkpoint 62c00a39ee0ae22065bee85de892f5b6dbb6ad44; focused red/green tests and typecheck evidence are in proof/growth/2026-10-26-walk39-electrical-d/h0/.
- 2026-10-26 15:12: H0b visual correction c36d4346e611c2c43c0288958b563baf51503388; long circuit ids visibly ellipsize and the full value stays in the title.
- 2026-10-26 15:14: H1 proof checkpoint 1e37159947e0059cb0e246246f4c3d3713d941a0; desktop/tablet red and green proof, eight inspected green captures, and steps/D.md recorded; no register row ticked.

- 2026-10-26 15:22: H2 pinned verifier commit 312359e8; 11/11 checks passed. Evidence: proof/growth/2026-10-26-walk39-electrical-d/h2/.
- 2026-10-26 15:24: evidence-only commit 080b08e6 normalized the saved Vite log ending; no application code changed.
- 2026-10-26 15:25: evidence-only commit 1ed0044e cleaned remaining proof-log whitespace; branch diff check and post-cleanup H2 verifier passed.
- 2026-10-26 16:26: delivery commit 45c63541; D note and Jev request/response history are committed. Latest targeted receipt approves all nine checks. Note: codex-work/deliveries/feature-electrical-walk39-d.md.
- 2026-10-26 16:26: published feature/electrical-walk39-d to the shared repo as a branch ref and released the codex-t2 board claim; shared working tree was not changed.
- 2026-10-26 16:27: branched feature/electrical-n03-cable-sizing from integration a81ada242d0f06030fa503e99de0c780b5c300ff after the chief merge note; D code and proof are integrated. The D screenshots show the 1120 px table split across scroll views, and a compact desktop grid is feasible while retaining tablet scrolling.
- 2026-10-26 16:31: N-03 fresh review commit c65a5bcf; current voltage-drop and load-import tests passed 20/20. Review records that cable selection is absent, the shared bounded CSV reader is reusable, the row stays partial, and no standards values are available. Evidence: proof/growth/2026-10-26-n03-cable-sizing/review/N-03.md.

- 2026-10-26 16:44: N-03 H0 code commit 20276449866fc12eb78fd88dfe368eae5e3f78e7; supplied-table parser, selector, and red/green tests. Evidence proof/growth/2026-10-26-n03-cable-sizing/h0/.
- 2026-10-26 16:53: N-03 H0 follow-up 725c4aa44f649f7417331d5fc9504675f0202589; calculation-request persistence correction.
- 2026-10-26 16:58: N-03 desktop fit commit cdd461b931d7d165180d313a08c98ac1aaaadb42; evidence in proof/growth/2026-10-26-n03-cable-sizing/h0/.
- 2026-10-26 17:06: merged integration before N-03 browser reproof at af50fc457b0e9d9c084756f162ad7fc52de9c2f5.
- 2026-10-26 17:23: N-03 H1 browser evidence commit a7373498a6d9c5f91ec086b8ec835effb405b56d; desktop/tablet red and green runs, eight captures inspected.
- 2026-10-26 17:27: N-03 H1 partial row and regenerated coverage commit fe48faa2effd35585673f8999484d5388b50bbc3; row remains unchecked and partial.
- 2026-10-26 17:30: N-03 H2 build and proof-expiry checkpoint c8fef3d6066cd94a68078b673c1c1ac6c82b3321.
- 2026-10-26 17:32: N-03 red-baseline switch helper b2e33f47513ede782e2cb05f6d0e85d8485e4fbd and H1 proof-text correction 1844cea55c118d64c35d90a8e0d811890009e865.
- 2026-10-26 17:37: N-03 H2 pinned verifier commit b42308473139b63ce6e05793a781d0817041cf6e.
- 2026-10-26 17:53: merged latest available integration 0887f1c9c79c9f7b84411dd6ec04edfec384508b as 03940830b5e65e139ddf2e52a9216c0537bd4864; post-merge gates and proof expiry are green.
- 2026-10-26 18:02: N-03 delivery note, final gate evidence, and Jev request/receipt history committed as d9ab3505f38683b6d89d1c42c3a372a9275a7760. R5 returned approve on all four content checks; N-03 engineering review remains pending.
- 2026-10-26 18:03: published feature/electrical-n03-cable-sizing as a branch ref; released board claim and added DELIVERED outbox entry. The chief has not merged it yet.
- 2026-10-26 18:03: branched feature/electrical-3phase-wording from d9ab3505f38683b6d89d1c42c3a372a9275a7760; reviewing the phase-basis wording before edits.- 2026-10-26 18:08 +10:00: fresh N-07 review committed as fb934c816db70f8997ae0b0c70801e9971953246; code confirms the 3-phase/unstated-way case remains uncheckable but the UI omits the expected three-way/phase or recorded 3-pole-device guidance. Baseline focused suite passed 10/10. Evidence: proof/growth/2026-10-26-3phase-wording/review/.
- 2026-10-26 18:11 +10:00: N-07 H0 code commit 1b9736a486f2a7128456fc3993481be2cfe73c24; red-first targeted test failed on the missing guidance, then 10/10 passed; typecheck passed. Evidence proof/growth/2026-10-26-3phase-wording/h0/.
- 2026-10-26 18:22 +10:00: H0 wording refinement commit 7a33b92dfbb2f2b25b3e2b06297a4d302bc41309; red-first unit check failed on the earlier phrasing, then focused tests 10/10 and typecheck passed. Evidence proof/growth/2026-10-26-3phase-wording/h0/.
- 2026-10-26 18:27 +10:00: N-07 H1 browser evidence and partial-row description committed as 9106c27c8f783a14eb57cf7122cc464131208ea6; expected-red and green passed at both viewports, 8 captures inspected, register count remains 57/375. Evidence proof/growth/2026-10-26-3phase-wording/h1/.
- 2026-10-26 18:32 +10:00: N-07 H2 gate evidence commit 3f744b0d352b4f69e91b69141df200404f0c6abf; 4,324 source tests (4,323 passed, one skipped), typecheck, planning 34/34, local Vite build under 20 percent CPU hard cap, coverage generation and proof-expiry all passed. Expiry: 15 current, 43 fresh, zero stale. Next: commit-pinned verifier and delivery review.
- 2026-10-26 18:35 +10:00: N-07 H2 commit-pinned verifier 043005a40d34b208e44b56f9fea60c7a41c52a1a; 21/21 checks passed, including H0/H1 pins, both browser modes, all eight screenshot hashes, gate totals, build cap, and partial row state. Starting delivery note and Jev content review.
- 2026-10-26 18:39 +10:00: N-07 delivery note committed as 7fe63fa30d96b1a232ac5ae5f7d99a45e50e832b. Jev R2 approved the exact note and proposed response; R3 asked to revise the final response accuracy/evidence checks. R3 request and receipt are preserved; branch is not published yet. Revising the response to make only claims supported by committed state before publication.
- 2026-10-26 18:41 +10:00: N-07 delivery branch ref verified at 7fe63fa30d96b1a232ac5ae5f7d99a45e50e832b; codex-t2 claim released and DELIVERED outbox line posted. The R2-approved note and handoff are the delivery content; an R3 response variant that added a review-verdict sentence was not used. Started Topic 2 wave 4 on feature/electrical-protection from this delivery; latest integration 0887f1c9 is already an ancestor.
2026-10-26 18:44 +10:00: wave 4 fresh review commit b1c0288ef778ecc5991a63e13e49b4084eb70c96; N-04/N-05/N-06 code and register descriptions compared, existing focused suites 25/25; all three rows stay unchecked and partial. Evidence proof/growth/2026-10-26-electrical-wave4/review/. Starting N-04 H0 first.

- 2026-10-26 18:53 +10:00: N-04 H0 commit bffa7f84ee5eeb68477e02c00a4d41885030e1a6; version-bound supplied curve records, stale revision detection and UI result labeling. Focused tests 63/63 and TypeScript typecheck passed; red and green logs under proof/growth/2026-10-26-electrical-wave4/. Scope frozen at 101 changed files before this checkpoint; unrelated N-01 artifacts remain untouched.
- 2026-10-26 18:54 +10:00: published feature/electrical-protection through the shared origin as a branch ref at bffa7f84ee5eeb68477e02c00a4d41885030e1a6; the shared working tree was not changed. Retaining the wave 4 board claim while H1/H2 proceed.
- 2026-10-26 18:55 +10:00: merged integration 31af890b as 12e63c997b361bcf4a2a7cf182756f978a300bd7; includes N-03, N-07 and Walk 47 merges, no local conflicts. Rechecking N-04 gates on the merged tip before H1 browser proof.
- 2026-10-26 18:55 +10:00: refreshed shared feature/electrical-protection ref through 12e63c997b361bcf4a2a7cf182756f978a300bd7 after the integration merge; shared working tree was not changed.
- 2026-10-26 19:12 +10:00: N-04 H1 proof commit 5e02d082; 2 red and 6 green captures inspected, desktop/tablet checks pass with zero browser errors; N-04 remains partial and unchecked. Evidence proof/growth/2026-10-26-electrical-wave4/h1/.
- 2026-10-26 19:14 +10:00: N-04 H2 pin commit 198abcdc; commit-pinned verifier passes 11/11 checks over H0/H1, screenshot hashes, browser checks, row state and generated catalogue. Evidence proof/growth/2026-10-26-electrical-wave4/h2/.
- 2026-10-26 19:23 +10:00: N-06 H0 code commit d35bd627; red-first tests captured, focused earthing/diagram suites pass 94/94, typecheck exits 0. Evidence proof/growth/2026-10-26-electrical-wave4/h0/.
- 2026-10-26 19:31 +10:00: N-06 H1 proof commit deedca33; red and green desktop/tablet browser proof committed with 10 inspected captures and no browser errors or page overflow; N-06 remains partial and unchecked.
- 2026-10-26 19:33 +10:00: N-06 H2 pinned verification commit 0494c560; verifier passes 11/11 checks from H0/H1 blobs, including all 10 screenshot hashes and unchecked partial row state.


- 2026-10-26 20:34 +10:00: Wave 4 N-05 H0/H1/H2 checkpoints 3ca2f0fb, 0b3c72e6 and a78b396b completed; H2 verifier 12/12. Evidence: proof/growth/2026-10-26-electrical-wave4/.
- 2026-10-26 20:34 +10:00: latest integration 3455716ffa365b4d6e566a5d7b8cdbf59d5908d1 fetched; wave4 gates green on 4a39189b; delivery note and capped build receipt committed at 9a4cabde3b2b08f85814f00d1e47b6c5184b3ba8, branch published, board claim released and DELIVERED outbox line posted.
- 2026-10-26 20:34 +10:00: branched feature/electrical-containment from integration 3455716 and claimed N-08 paths. Fresh N-08 review commit 0d0c15afec66e5611d6c33658c6802325477475b; focused baseline 62/62 passed. Evidence: proof/growth/2026-10-27-electrical-containment/review/N-08.md.
- 2026-10-26 20:49 +10:00: N-08 H0 implementation commit 41e8729e; red-first route/fill/clearance checks failed before code, focused green suite 63/63, TypeScript typecheck exit 0, diff check clean. Evidence: proof/growth/2026-10-27-electrical-containment/h0/. Branch ref pushed; board claim remains active.
