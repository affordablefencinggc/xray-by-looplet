# Codex work queues (chief xray-engine-ad, 2026-10-31 evening, integration fb93b3c27)

## ONE CODEX ONLY (Daniel, 2026-10-31 21:10): work this single queue top to bottom

Whichever Codex chat you are, you are the only one. Use your own clone (codex-1 uses C:/repos/xray-engine-codex-1; fetch the other lanes' pushed branches into it, do not create clones). One item at a time, one DELIVERED line each, next item at once.

1. I-05 LandXML (merge fb93b3c27, resolve model.ts and ArchitectCadExchange.tsx, re-run, re-deliver). Already in flight.
2. Electrical combined delivery (codex-b section item 1): the biggest pile of unmerged proof. Fetch the pushed N branches, merge into one branch from fb93b3c27, one unchanged re-run per row on the merged tip. Commit the unique proof in C:/repos/xray-engine-codex-b-n13 first (read it from there; copying files into your clone is fine).
3. Review: compare feature/review-measure-finish with integration, then R-09, R-03, R-04 (codex-a section items 1 and 2).
4. I-01 DXF, I-03 IFC, then I-13/I-14 leftovers (codex-1 section items 2 to 4).
5. N-03 cable sizing, then N-04, N-08, N-09, N-13, N-14 (codex-b section items 2 to 6).
6. R-14, R-11, R-12, then T-14, T-15, U-10 (codex-a section items 3 and 4).
7. I-12, Q-04, Q-05, Q-06 (the build items).
8. I-06 and I-02 feasibility notes (no installs).

chrome-qa is not Codex; Daniel starts it separately.

Original per-lane text follows; read it for the details of each item.

---

Purpose: no Codex lane ever waits. Each lane has an ordered queue. Finish an item (DELIVERED line in codex-outbox.md), then start the next at once. Never wait for the chief's merge. A blocked item gets a BLOCKED line and you move to the next one. Re-read C:/repos/xray-coordination/codex-inbox.md at the start of every item.

Rules that apply to every item (unchanged, see codex-work/README.md and codex-work/NEXT-LOT.md section 1):
- Own clone, feature branch from the integration tip (merge integration into your branch, never rebase). No worktrees. Stage explicit paths only.
- Run `node scripts/coord/board.mjs status` and claim files before editing; release at delivery. If a path is claimed, do the next item and say so.
- Row shape H0 (code + test, deliberate break goes red), H1 (proof package, README with self-walk), H2 (commit-pinned verify). Browser proof at 1280x800 and 834x1112 only, real pointer events, headless, your own port, stop what you started.
- A new test suite is listed in your delivery line; the chief registers it in scripts/src-test-files.json (shared file, chief-owned).
- Rows stay partial unless the whole acceptance sentence is demonstrated. Honest partial is a good outcome. Jev: pending, never approved. No standard or code numbers in code; user-supplied tables with source and edition only.
- Disk is tight: no new clones; headless profiles inside your own clone; delete them after the run.
- Ask Daniel before any install (npm ci included).

## Lane codex-1 (exchange, clone C:/repos/xray-engine-codex-1)

1. I-05 LandXML: merge fb93b3c27 into feature/exchange-i05-landxml-codex1-1031, resolve model.ts (w-editor added placedNotes; keep both) and ArchitectCadExchange.tsx additively, re-run your I-05 journey and the rows the merge expires (C-05 C-06 C-10 R-02 X-07) with unchanged harnesses, re-deliver with the pin READMEs. Chief registers landXmlExchange.test.ts.
2. I-01 DXF import/export (partial): close the named remaining boundary in the register row; independent reader (ezdxf) and a round trip.
3. I-03 IFC geometry and property exchange (partial): same shape; independent reader.
4. I-13 / I-14 residuals (partial): whatever the row text still names after finding 18 and the loss report; do not re-open merged work.
5. I-12 versioned API and webhooks (gap, build): schema-versioned local API surface with signed webhook payload shape, tests first; no network calls to paid services; stays partial unless an external receiver was exercised.
6. Q-04 model geometry validation and Q-05 information requirement checking (partial): reuse the IFC reader; list what is checked and what is not.
7. I-06 STEP / IGES (gap): write a one-page feasibility note (what reader exists in the repo or engine, what would need installing), then BLOCKED-ask Daniel via the chief for the install; do not install.
8. I-02 native Windows DWG: write what can be proven without the native tool; the rest is dependency-blocked; say so in the row note.

## Lane codex-b (electrical N-rows, clone C:/repos/xray-engine-codex-b; the n13 clone has unique uncommitted proof: commit it first)

0. Housekeeping first (30 minutes): commit the 69 unique proof files in xray-engine-codex-b-n13 on a feature branch and push; list in the outbox every electrical branch not yet merged into integration (known: N-01 4c670c4d8, N-05 5395b1c81, N-06 a6ea1a66, and N-02 N-07 N-10 N-11 N-12 N-13 proof-only branches).
1. ONE combined electrical delivery: branch feature/electrical-wave-combined from fb93b3c27, merge those branches in (resolve additively), then re-run each row's UNCHANGED harness once on that exact merged tip at both sizes, and deliver one DELIVERED line (as codex-1 did for wave 43 with feature/exchange-wave43-reprove). The chief merges it as a wave and pins rows from your READMEs.
2. N-03 cable sizing and voltage drop: specification in codex-work/NEXT-LOT.md section 2 item 3 (user-supplied cable table, no standard numbers, "reproduces a calculation made with the table you supplied").
3. N-04 protection and fault coordination (version-bound curves supplied by the user).
4. N-08 cable tray and containment routes (drawn containment, fill from user table).
5. N-09 controls, PLC and I/O schedules.
6. N-13 instrumentation and loop diagrams, N-14 testing and electrical handover pack.
7. Back to any N row still partial: close its named boundary with the edge-case walk (NEXT-LOT section 1).

## Lane codex-a / codex-t2 (3D review R-rows and bulk edit, clone C:/repos/xray-engine-codex-t2)

1. Compare feature/review-measure-finish (0f5b23055, 11 old commits for R-09 R-04 R-03 R-10) with what is merged: list what is still missing; port only that, as a new branch from fb93b3c27.
2. R-09 measurement in 3D, then R-03 section boxes and clipping, then R-04 visibility by discipline and phase (partial rows, close the named boundary; independent geometry check of the numbers).
3. R-14 image/video export and accessibility; R-11 design options and comparisons; R-12 federated coordination (partial).
4. T-14 bulk edit undo and recovery, T-15 cost code and classification binding, U-10 bulk operations and multi-selection: claim ArchitectWorkspace.tsx / history files on the board first; w-editor (xray-engine-f2) is in ArchitectSheets.tsx and model.ts: do not touch those without messaging it. Every schema field optional, old files round-trip byte for byte, one undo for a whole batch.
5. Q-06 clash and clearance checking (gap, build): box-vs-box and clearance distance on the tagged parts, results listed with element ids, "could not be checked" where it cannot.

## Lane chrome-qa (independent walks, no code)

Walk, at 1280x800 and 834x1112, look-only: C-12 placed notes, I-13 CAD preview (curves counted), I-10 referenced files, I-08 sheet export, D-12 section target, C-08 copy to another level. Report each as PASS or a numbered finding with a capture path to codex-outbox.md. File captures with shot-filer.mjs.

---

# CLAUDE lanes (Daniel, 2026-10-31 21:15: "and claude"; only one Codex is running, so the review rows move to Claude)

REBALANCE: the R rows (R-09 R-03 R-04 R-14 R-11 R-12) move from the single Codex queue to w-services (Claude). Codex keeps items 1, 2, 4, 5, 7, 8 and the T-14/T-15/U-10 part of item 6. Do not do the same row in two chats: board status first.

Start order if disk allows (about 3 to 4 GB per clone, keep at most 4 Claude clones live; delete a lane's clone after its last branch is merged): w-editor (running), w-services, w-quality, w-lifecycle, then w-assistant, w-plan, w-field. Each lane: own clone from the handover table in HANDOVER-FULL-2026-10-31.md, feature branch from integration fb93b3c27, claim files, deliver by SendMessage to xray-engine-ad (the chief) with branch, sha, README path, new suites, rows it expects to expire. Re-read this file and the register between items. Same row shape and rules as above.

| Lane | Queue, in order |
|---|---|
| w-editor (running, xray-engine-f2) | D-12 (3) click-to-reference (in progress); C-12 (b) DXF/PDF paper height; C-12 (c) click tool; C-11 constraints; C-07 selection and properties; C-13 hatches, lineweights and plot styles (owner question on ten project-wide roles is open: take the conservative default and say so) |
| w-services | R-09 measurement in 3D (independent reading of a known plan dimension); R-03 section boxes; R-04 visibility by discipline and phase; R-14 image/video export and accessibility; R-11 design options; R-12 Float32 precision finding. Compare feature/review-measure-finish (0f5b23055) first and port only what is missing |
| w-quality | E-08; PriceBookPanel.tsx Amount column fix bundled with every other change to that file in ONE branch (a change expires 14 rows: the chief re-pins); findings 12 (E-15) and 14 (E-14); then the remaining E rows by the register's dependency order |
| w-lifecycle | Z-01 reproducible build identity; Q-11 reproduced build (no native claim); Z-13 re-run; finding 9 (B-09 restore wording); saveStateOf label; answer the eng.traineddata question; then B-02, B-03, B-08, B-14 partial rows and D lifecycle gaps |
| w-assistant | X-10 tool permission and secret boundaries; Z-11 and Z-08 remaining; hand PriceBookPanel error wording to w-quality (do not edit that file) ; X-11 usage limits and cost reporting |
| w-plan | real-plan regression on Daniel's Wardoo PDF (local only, never committed); then the F or T framing row with the biggest named boundary; keep the too-tall-opening naming fix proven |
| w-field | F-01 offline packages, F-03 submittals, then the other F rows (13 of 14 left); coordinate SourceBuildingViewer.tsx with w-services (a change there expires R-01 R-02) |

Paste line for any Claude lane (replace the lane name):

  You are lane <name>. Read C:/repos/xray-coordination/CODEX-QUEUES-2026-10-31.md (CLAUDE lanes table), your section of C:/repos/xray-coordination/handovers-2026-10-30/claude-workers.md and the register rows you own. Work your queue in order: board status, claim, branch from fb93b3c27, H0/H1/H2, then SendMessage the chief (xray-engine-ad) with branch, sha, README path, new suites and the rows you expect to expire. Start the next item at once; do not wait for a merge; never ask Daniel questions, take the conservative default and record it.
