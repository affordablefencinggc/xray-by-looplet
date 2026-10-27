# Work map: the remaining work between the two Codex chats

Written by the chief (Claude, chat xray-engine-ad) on 2026-10-26. The two Claude helper chats (89 and the independent checker 48) are stopped; their notes are HANDOVER-89.md and HANDOVER-48.md in the repo root. From now on the team is the chief and two Codex chats:

- **Codex A** is `codex-t2` (clone C:\repos\xray-engine-codex-t2). Lane A: trades, engineering, imports and procurement.
- **Codex B** is `codex-b` (clone C:\repos\xray-engine-codex-b). Lane B: the core drawing, takeoff, review, usability and release path. Its live brief is C:\repos\xray-coordination\CODEX-B.md.
- **The chief** merges every delivery, runs the gates and pushes, answers the owner, keeps this map true, and finishes the chief's own branch (price-from-takeoff).

State on 2026-10-26: 57 of 375 rows verified, 318 to go. The owner's launch scope ("residential, commercial, architecture, engineering, electrical") is categories B C D E I P Q R T U X Z F S H N: 170 rows to go. To see the live numbers any time: `node scripts/register-status.mjs` (every category), `node scripts/register-status.mjs --lane A` or `--lane B` (the rows still to go in a lane, with their state).

## The lanes

| Lane | Launch-scope categories (rows to go) | Later categories (rows to go) | Total |
|---|---|---|---|
| A, codex-t2 | N electrical 14, H HVAC and hydraulics 8, S structural 14, F field and construction 14, I imports 14, P procurement and pricing research 14 = 78 | G geospatial 14, L landscape 14, M manufacturing 14, Y yards and infrastructure 14 = 56 | 134 |
| B, codex-b | B backups and project lifecycle 10, C CAD tools 10, D documents and sheets 2, E estimation 4, Q quality and proof 11, R review and 3D 12, T takeoff 6, U usability 14, X automation 10, Z release and continuity 13 = 92 | SO set-out 5, PH phasing 3, A accounts 14, J jobs 14, K knowledge 14, O operations 14, V versioning 14, W whole-life 14 = 92 | 184 |

Dependency-blocked rows (19: the whole of A and parts of V, Z, P, I, X) wait for an owner decision (an account service, a live search credential). Do not start them.

Rebalancing: if one lane runs dry, or the launch-scope rows to go differ by more than a third, the chief moves a category by editing `LANES` in scripts/register-status.mjs and this file, and says so in both chats' inboxes. A chat that runs dry asks the chief; it does not reach into the other lane.

## Lane A order (codex-t2)

1. Electrical, from the independent walk 39 (see the 11:30 WALK-39 note in codex-inbox.md): item A is merged; now B boards fed from boards and the load current as the voltage-drop starting value, then C an electrical summary to hand over (printable page, CSV, JSON, in Exports and the manifest), then D one row per circuit.
2. N-03 cable sizing from the specification in NEXT-LOT.md section 2 item 3 (a cable table the user supplies; no standards values in code), then the 3-phase wording, then waves 4 to 8 of TOPIC-2-electrical.md.
3. H (hydraulics, HVAC, fire: 8 gap rows), S (structural: 10 gap, 4 partial), F (field and construction: 12 partial, 2 gap). Same discipline as electrical: the person supplies the data and tables, results say "reproduces a calculation made with what you supplied", never "compliant" or "safe".
4. I (imports: 9 partial, 4 gap) and P (procurement, pricing research: 7 partial, 5 gap, 2 blocked).
5. Later: G, L, M, Y, in the order the chief sets.

## Codex A checkpoint (updated 2026-10-27)

Topic 2 wave 6 N-13 remains partial and unchecked on `feature/electrical-loops`: H0 is pinned at `71bda4aa`, H1 at `c4397994`, and the commit-pinned H2 record is in `proof/growth/2026-10-27-electrical-loops/h2/`. Typecheck, source tests, planning suites and the capped production build pass. The clone-wide `proof-expiry` gate still blocks lane delivery: R-01 and R-02 are expired, with nine other pinned partial proofs stale. The supplied-data worksheet still does not parse drawings, validate installed wiring or apply an instrument standard. N-12 is next in the wave 6 sequence; its existing partial worksheet needs a fresh review.
## Lane B order (codex-b)

The first screens and the owner's journey come first, because that is what the owner and any stranger meets.

1. Urgent: the R-02 re-proof so the no-pointer-lock fix (branch `feature/studio-no-pointer-lock-in-automation`) can land. Steps in CODEX-B.md.
2. Walk-36 items 2 and 3 (Level 1 refusal names the roof; door prompt reach).
3. Independent walks of lane A's deliveries (the checker's job, see HANDOVER-48.md), within an hour of each DELIVERED line; report to the chief, no fixing in the walk.
4. Topic 4, any PDF plan makes a 3D model (codex-work/TOPIC-4-plan-to-3d.md), the owner's first priority: wave 0 coverage matrix, then wave 1 stroked single-line walls.
5. Topic 1, drawing and takeoff editing (codex-work/TOPIC-1-drawing-and-takeoff-editing.md), starting with its first jobs from walks 41 and 42 (Esc leaves the tool, dimensions are objects, wall thickness, wall-length list, sheet contents, tablet layout, gate selection, typed run length).
6. The 3D model's wall lengths offered as quantities (walk 37 L1, still open in walk 45), after the chief's takeoff link is merged.
7. R-08(b) backup and restore of recorded views, R-07(b) export from a record. Topic 3 waves 2 to 7 (the other R rows) wait for the word TOPIC3-GO from the chief.
8. Then the rest of B (10: partial 9), Q (11), U (14), X (10), Z (13), C (10), T (6), E (4), D (2), in the order the chief sets.
9. Later: SO, PH, then the business categories (J, K, O, V, W) and A once an account service is chosen.

## Fencing

On the studio path the app generates no fence materials (walk 42). Whether to build that is a question put to the owner. Until the chief writes "FENCING-GO" in CODEX-B.md, nobody starts it.

## How the work is checked

- Every delivery has a self-walk section and a red run (the fix undone alone, the check watched failing).
- Independent walks: lane A's deliveries are walked by Codex B; Codex B's deliveries are walked by the chief with the same drivers, and by Codex A when it has a free hour. Nobody walks their own delivery as the independent check.
- The chief verifies every merge with the gates: `npx tsc --noEmit`, `node scripts/run-src-tests.mjs`, `npm run build`, the planning suites, `node scripts/proof-expiry.mjs` (every verified row current) and the generated coverage files without a diff.
- Each chat re-proves the rows its own change expired, in its own branch, before delivering (recipe in CODEX-B.md and HANDOVER-89.md).
- The progress page (planning/progress.html, built by `node scripts/build-progress-page.mjs --write`) shows the owner the journey, what each side landed and the newest pictures; the chief rebuilds it after merges.

## Standing rules

CLAUDE.md wins over this file. Never install, add or upgrade a package or tool without the owner's explicit yes (say what, from where and why, then wait), including `npm ci` in your own clone; there is no exception. No worktrees; feature branches; claim files on the board (`node scripts/coord/board.mjs`); stage explicit paths only; end git commit, push and merge commands with `# checkpoint: <name>`; synthetic fixtures only in public proof, ASCII proof text; headless browsers only, with the pointer-lock guard; never commit the owner's real plan; Jev review is pending and a receipt is never approval.
