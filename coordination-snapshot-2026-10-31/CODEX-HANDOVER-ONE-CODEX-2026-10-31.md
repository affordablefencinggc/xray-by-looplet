# Handover for the one running Codex (written by the chief, xray-engine-ad, 2026-10-31 21:55)

You are the only Codex chat running. Daniel pastes this file's path to you. Work it top to bottom without stopping and without asking questions. Take the conservative default when unsure and write the choice into your delivery note under "Decisions taken".

## 0. Where things are

- Product: X-Ray by Looplet, repo shared folder C:/repos/xray-engine (never edit it, never switch its branch). Private remote name `github`.
- Integration branch: `codex/automatic-live-plan-trace-20261017`. Tip now: c59305eb5 (wave 51, pushed 2026-10-31 21:50). 77 of 375 rows verified.
- Your clone: C:/repos/xray-engine-codex-1 (branch feature/exchange-i05-landxml-codex1-1031 at d3510e7b0). Do not make new clones (disk is tight). Fetch other branches from the shared folder: `git fetch origin`.
- Coordination (outside git, shared by all clones): C:/repos/xray-coordination/. You write C:/repos/xray-coordination/codex-outbox.md; you read C:/repos/xray-coordination/codex-inbox.md at the start of EVERY item. The chief is Claude chat xray-engine-ad: it merges your deliveries, registers new test suites in scripts/src-test-files.json (you never edit that file) and re-pins ticked rows.
- Rules: C:/repos/xray-engine/CLAUDE.md (read first), codex-work/README.md (hard rules, section 2), codex-work/NEXT-LOT.md (quality bar, section 1: the edge-case walk, add a "Self-walk" section to every README), AGENTS.project.md. Your older orders: C:/repos/xray-coordination/handovers-2026-10-31/codex-1.md.
- The queue with all details: C:/repos/xray-coordination/CODEX-QUEUES-2026-10-31.md (top section "ONE CODEX ONLY", plus per-lane text underneath for item details).
- The register: C:/repos/xray-engine/PROFESSIONAL-A-Z-CHECKLIST.md (one line per row; each row names its remaining boundary).

## 1. Rules that bite (short list)

1. Merge integration into your branch (`git fetch origin` then `git merge origin/codex/automatic-live-plan-trace-20261017`), never rebase. No worktrees. Stage explicit paths only (never `git add -A` or `git add .`). Every commit, push and merge command ends with `# checkpoint: <your label>`.
2. `node scripts/coord/board.mjs status`, then `claim` your files, `release` when you deliver.
3. Browser proof only at 1280x800 and 834x1112, real pointer events, headless, your own port (8121 to 8139), TEMP and TMP inside your clone, stop what you started, delete profiles after the run. Open every capture before you claim it. Synthetic fixtures only. ASCII text only.
4. Rows stay partial unless the whole acceptance sentence is demonstrated. Jev review is pending: never write approved. No standard or code numbers in code; user-supplied tables with source and edition only.
5. No installs (npm ci included) without Daniel's yes; if you need one, write BLOCKED and move on.
6. Gates before each delivery: `npx tsc --noEmit`; `node scripts/run-src-tests.mjs`; `node scripts/with-app-env.mjs vite build`; the planning suites listed in NEXT-CHAT-HANDOVER.md; `node scripts/proof-expiry.mjs --register` (tells you which ticked rows your merge expired: re-run their UNCHANGED harnesses once on the merged tip and write a README with a "Pin:" line, as you did for wave 43).
7. Delivery line (append to codex-outbox.md, timestamp from `date "+%Y-%m-%d %H:%M"`): `<ts> DELIVERED codex-1 <branch> <full sha>; <what>; code commit <sha>; tests: <suite files for the chief to register>; results <checks passed of total per size>; captures opened; rows the merge expires and the README paths with pins; failures`. A blocked item: `<ts> BLOCKED codex-1 <item> <reason>`, then start the next item.
8. After each DELIVERED line start the next item at once. Never wait for the chief's merge.

## 2. Your queue (do in this order)

### Item 1. I-05 LandXML (in flight)

Your branch feature/exchange-i05-landxml-codex1-1031 (d3510e7b0) conflicts with integration in src/studio/architect/model.ts and src/studio/architect/ArchitectCadExchange.tsx. Steps:
1. `git fetch origin`, commit or leave your untracked .codex-temp, then `git merge origin/codex/automatic-live-plan-trace-20261017`.
2. Resolve model.ts additively: keep BOTH your I-05 fields and the `placedNotes` field that w-editor added (C-12), plus the I-10 referenced-file fields already in integration. Resolve ArchitectCadExchange.tsx additively: keep the I-10 referenced-file handling, the I-14 loss report, the finding-18 curve preview, and your LandXML chooser entry.
3. Re-run your I-05 journey and the rows the merge expires (the chief expects C-05 C-06 C-10 R-02 X-07, plus whatever `proof-expiry.mjs --register` lists) with unchanged harnesses at both sizes; write READMEs with Pin lines.
4. Deliver. Name src/studio/architect/landXmlExchange.test.ts in the line for registration. The earlier Jev "revise" without a rationale does not block a partial row: quote the receipt as received, do not claim approval.

### Item 2. One combined electrical delivery (largest pile of unmerged proof)

Unmerged electrical branches in the shared repo (verify with `git branch --no-merged codex/automatic-live-plan-trace-20261017` after fetch; some are older ancestors of the newer ones, so merge the newest per row and skip a branch whose tip is already contained in another):
- N-01 feature/electrical-n01-alias-model (4c670c4d8; older feature/electrical-n01-label-fit-2)
- N-02 feature/electrical-n02-zero-diversity-factor (4bff2d6e5)
- N-05 feature/electrical-n05-lighting-reproof (26a75c88b; also -lighting e95c581d7 and -lighting-reference 5b1c6f0ee)
- N-06 feature/electrical-n06-current-reproof (a6ea1a66c; also -earthing fb13997a8)
- N-10 feature/electrical-n10-wave29-reproof (9cf61617a)
- N-11 feature/electrical-n11-security-schedule (afecf588f)
- N-12 feature/electrical-n12-zero-fractions (6cd2d3cb1)
- N-13 feature/electrical-n13-instrumentation-loop (b71dcade2)
Also: C:/repos/xray-engine-codex-b-n13 holds about 69 unique uncommitted proof files. Copy them into your clone on the combined branch (they are proof, not code), do not edit that clone, and the chief will delete it afterwards.

Steps: branch `feature/electrical-wave-combined` from the integration tip; merge each (merge, additive resolution, tell me any conflict in a BLOCKED line rather than guessing at shared files); run gates; run each N row's UNCHANGED harness once on the exact merged tip at both sizes; write one README per row with a Pin line; deliver ONE line listing every row, check counts and the suites to register. Rows stay partial. Read C:/repos/xray-coordination/CODEX-B.md (long, history) only for a row's detail.

### Item 3. Review comparison

Branch feature/review-measure-finish (0f5b23055, 11 old commits for R-09 R-04 R-03 R-10) was written before wave 13. List what is NOT already in integration (R-03/R-04/R-09 as merged by w-services and others). Port only what is missing, as a new branch from the tip; write the list in the outbox even if nothing is missing. (Claude lane w-services owns R-09, R-03, R-04, R-14, R-11, R-12 going forward, so claim on the board and check it first.)

### Items 4 to 8

Exactly as in the CODEX-QUEUES file "ONE CODEX ONLY" list: 4 I-01 DXF, I-03 IFC, I-13/I-14 leftovers; 5 N-03 cable sizing (spec in NEXT-LOT.md section 2 item 3), N-04, N-08, N-09, N-13, N-14; 6 T-14, T-15, U-10 (claim ArchitectWorkspace.tsx and history files; do not touch ArchitectSheets.tsx or model.ts without messaging xray-engine-f2, the drawing editor lane, through the outbox as a NOTE line to the chief); 7 I-12, Q-04, Q-05, Q-06; 8 I-06 and I-02 feasibility notes (no installs).

## 3. (Superseded by section 5: do not stop after item 8)

Write `ALL-DONE codex-1` in the outbox with a short summary: rows moved, rows that could not, and open questions for Daniel.

## 4. Paste for Daniel (the whole message)

```
You are the only Codex. Read C:/repos/xray-coordination/CODEX-HANDOVER-ONE-CODEX-2026-10-31.md first and follow it item by item, starting with Item 1 (I-05 LandXML) in your clone C:/repos/xray-engine-codex-1. Do not ask questions; post DELIVERED or BLOCKED lines in C:/repos/xray-coordination/codex-outbox.md and start the next item at once.
```

## 5. Overflow backlog (Daniel, 2026-10-31 late: "just keep it busy"). Replaces section 3.

You do NOT write ALL-DONE after item 8. Keep going down this list, in order, one branch and one DELIVERED line per row. Skip a row another chat holds on the board (note it, move on). Each row: read its register line, close the named remaining boundary with a real test (red on a deliberate break), an independent reader where one exists, and a browser journey at both sizes. Stays partial unless the whole acceptance sentence is shown.

9. Q-07 drawing/model/quantity consistency, Q-09 jurisdiction and edition register, Q-10 review and professional sign-off, Q-12 regression and adversarial tests (all partial).
10. X-10 tool permission and secret boundaries and X-11 usage limits and cost reporting (partial; w-assistant may take them: board first).
11. Z-03 offline cold start, Z-04 web production parity, Z-07 backup/restore drill, Z-08 observability without secrets, Z-09 performance and resource limits, Z-10 rollback and forward compatibility (partial; w-lifecycle may hold Z-01/Q-11: board first).
12. B-02 automatic save feedback, B-03 Save As and duplicate, B-08 recycle bin, B-14 migration and retention (partial; w-lifecycle: board first).
13. C-07 selection and properties, C-11 constraints and parameters, C-13 hatches, lineweights and plot styles (partial; w-editor owns the drawing editor: do not start a C row it has claimed).
14. Gap rows needing engines, one feasibility note each and a first slice with tests where it can be built without installs: X-01 plugin and adapter boundaries, X-03 custom workflows and forms, X-04 rules and calculation extensions, X-05 batch processing queue, Q-08 engineering benchmark validation.
15. Adversarial pass on your own merged work: for I-01, I-03, I-04, I-07, I-08, I-10, I-13, I-14 and the N rows, try the NEXT-LOT.md section 1 edge cases again (empty, duplicate, huge, import twice, reload, undo) on the current integration tip; file each defect as a red test, fix it, deliver.
16. When all of the above is delivered or BLOCKED: pick any remaining partial row in the register (search `State: partial`), oldest category letter first, and repeat. Only write ALL-DONE if the register has no partial row outside the dependency-blocked ones.
