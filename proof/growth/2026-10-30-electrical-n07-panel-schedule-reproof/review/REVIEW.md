# N-07 fresh review - current integration

Date: 2026-10-30
Branch baseline: `feature/electrical-n07-panel-schedule-reproof` at `b614b730c6094de2b12fa9868b89c87b63eecc19`.

## Requirement and state

N-07 accepts panel and switchboard schedules where ways, phases and equipment reconcile connected circuits. The chief-owned register currently leaves this row partial and unchecked. This review keeps it partial and unchecked; the review does not edit the register, coverage outputs or shared source-test manifest.

## Current code review

- `boardSchedule.ts` validates listed boards and positive whole way numbers, checks duplicate boards, unknown boards, out-of-range ways and occupied-way clashes, counts used and spare ways, and reports incomplete equipment records. An equipment entry is retained only when device, rating and revision are present together; rating and row source references stay attached. Older assignments default to phase `not stated`.
- `circuitBoardJoin.ts` joins exact circuit ids to their recorded board and way. It reports unknown, cross-board, unassigned and mismatched records. A 3-phase circuit needs one declared way on L1, L2 and L3. Missing phase data yields an unknown comparison; it is not guessed. The current wording states the three-way or recorded 3-pole-device alternatives and says the supplied records do not identify which applies.
- `loadScheduleImport.ts` and `LoadScheduleImportBox.tsx` allow optional circuit phase, way phase and equipment columns. Older headers stay valid with phases marked `not stated`; source file and physical line are retained. Invalid phase/equipment combinations and other structural/data errors refuse the batch as a whole. No column aliases or electrical standard values are supplied by the application.
- The result panel presents board totals, spare way numbers, phase/load cards and sourced way-equipment details. Existing source suites cover the board schedule, circuit-board join, electrical form and load import. Those suites are already in the chief-owned manifest.

## Change since prior N-07 H1 proof

The prior 3-phase wording proof is pinned to the N-07 H0 follow-up. Comparing that pin with current integration `b614b730c6094de2b12fa9868b89c87b63eecc19` shows changes to `ElectricalDraftPanel.tsx` and `ElectricalDraftResult.tsx`; the reviewed board/join/import modules are unchanged. Therefore this wave replays the visible phase/equipment journey on current integration rather than reusing old screenshots as current proof. The older proof remains useful as the expected-red baseline and is not overwritten.

## Reproof boundary

Use synthetic board and CSV records only. Re-run focused source tests, a headless real-pointer expected-red run against the pre-guidance baseline, and a green run on current integration at desktop 1280x800 and tablet 834x1112. Inspect each newly captured image and hand-check the displayed way counts and supplied load/phase totals. Then run the repository source suite, typecheck, build under the local 20 percent CPU hard cap, planning suites and proof-expiry commands.

## Remaining limits and decision

No schedule is derived from a drawing; no wiring standard is encoded; equipment is not selected; no discrimination study or qualified electrical review is supplied. Synthetic equipment ratings are not a standard or manufacturer table. N-07 remains partial and unchecked. There is no production, native, hardware, safety or compliance claim.

Decision taken: this is a proof-only current-integration recheck because the relevant calculations and imports already exist and the row remains partial for the boundaries above. If the current browser run exposes a product defect, pause this proof-only plan and claim the affected source paths before changing them.

## Reproof results

- The scoped expected-red mutation removed only the 3-phase unknown-way guidance return. The focused test failed only on the missing sentence (9 pass, 1 expected fail), the expected-red browser assertions passed at 1280x800 and 834x1112, and the source was restored byte-for-byte.
- Current integration green browser runs passed at 1280x800 and 834x1112 with real import, calculation, save/reload and result checks. The focused electrical suites passed 96/96; the repository source suite passed 103/103; the planning verifiers and planning test files passed 70/70; `npx tsc --noEmit` exited 0.
- `npm run build` exited 0 under a Windows Job Object hard cap of 20 percent. The cap was read back before the process resumed, and no child processes remained at exit. The build skipped database migration because `DATABASE_URL` was not set.
- Twenty captured PNGs were opened, reviewed and hash-checked by the H2 verifier. The manual result check is 19 kW total, L1/L2/L3 11/5/3 kW, 72.7 percent imbalance against the entered 20 percent threshold, and DB-1 with 6 ways, 4 used and spare ways 5 and 6.
- The global multi-view-audit phone and MVA tablet frames displayed the existing workspace Read-Only Mode lease. The lease was not taken over. Those frames therefore do not verify the electrical result at phone or MVA tablet size; the direct 834x1112 tablet run is separate evidence.

Decision remains proof-only: no application source changed, and N-07 remains partial and unchecked. No register, coverage output or shared test manifest was changed.
