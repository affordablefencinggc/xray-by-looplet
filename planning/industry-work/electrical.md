# Electrical work: N-01 to N-03 (launch scope, 2026-10-22)

Authorization: Daniel's launch scope of 2026-10-22 ("residential. commercial. architecture. engineering, electrical") brings category N back from POST-V1-BACKLOG. Lane: Chat 3 (new engines), orchestrated by session xray-engine-b0.
Branch: `codex/automatic-live-plan-trace-20261017`. Nothing committed yet.

All results are draft arithmetic over supplied records. They are never verified takeoff, cable selection, protection design, or compliance with a wiring standard. The register still requires a validated solver or licensed adapter plus qualified review before any N row can be called verified.

Scope: `src/studio/industries/electrical/**`, `scripts/src-test-files.json` (suites registered) and this file only. No shared schema, UI, persistence or dependency changes.

## SC-01 Circuit identity across registry, drawings and schedules [implemented; integration open]
- [x] `circuitRegistry.ts`: exact-id matching, reports duplicate ids, duplicate references, unknown circuits, board mismatches, circuits missing from every drawing or schedule. Case differences are different circuits.
- [x] 7 tests. Break-on-purpose: removing the board-mismatch comparison turned the board-mismatch test red.

## SC-02 Load schedule [implemented; integration open]
- [x] `loadSchedule.ts`: connected kW per board, demand only where every load has a supplied diversity factor (otherwise null, never zero), reconciliation against declared board totals, duplicate circuits counted once and reported. No rounding; any caller that rounds demand must round up.
- [x] 8 tests. The first break-on-purpose attempt stayed green, which exposed a test gap (a missing factor followed by a load with a factor). That case is now covered and the break turns it red.

## SC-03 Voltage drop [implemented; integration open]
- [x] `voltageDrop.ts`: drop = mV/A·m x current x length / 1000 from supplied operands, percent of nominal voltage, comparison with the user's own limit (equal is within). Excludes cable selection, current-carrying capacity, temperature correction, grouping, fault loop impedance and start-up current.
- [x] 5 tests. Changing `<=` to `<` turned the at-limit test red. A first draft carried an overflow guard that cannot trigger with operands capped at MAX_SAFE_INTEGER; it was removed rather than kept as dead code.

## SC-04 Board schedule, way mapping and spare ways (supports N-07) [implemented; integration open]
- [x] `boardSchedule.ts`: circuit-to-way mapping per board; reports way out of range, a way used twice, a circuit on several ways or boards, unknown and duplicate boards; lists spare way numbers. Sets no minimum spare capacity.
- [x] 7 tests. Break-on-purpose: removing the range check turned the out-of-range test red.

## SC-05 Containment route lengths (supports N-08) [implemented; integration open]
- [x] `containmentRoute.ts`: route length = supplied segments + the designer's allowance (none added by default); a circuit on several routes sums them in series; `orderLengthM` rounds up to a whole metre, never down. `routeLengthM` feeds `voltageDrop.ts` unchanged (covered by a test).
- [x] 6 tests. Break-on-purpose: `ceil` to `floor` turned the round-up test red; replacing the series sum with an overwrite turned the series test red.
- Excludes tray or conduit fill, support spacing and bend radius. Lengths are as entered, not authenticated against a drawing.

## SC-06 Circuit registry to board schedule join (supports N-01 and N-07) [implemented; integration open]
- [x] `circuitBoardJoin.ts`: assigned circuit missing from the registry, circuit assigned to another board than the registry says, registry circuit with no way. Way ranges and clashes stay in `boardSchedule.ts`; a multi-pole device entered one way each passes the join and is flagged separately by the board check (covered by a test using both).
- [x] 6 tests. Break-on-purpose: removing the board comparison turned the other-board test red; removing the no-way check turned the no-way test red.

## Evidence so far
Targeted run: 39 tests across the six suites pass. `npx tsc --noEmit` clean. `node scripts/run-src-tests.mjs` passes in every shard (one shard reports 406 of 407 passing with 0 failures, so one test is skipped or todo; not investigated). `npm run build` and browser proof not yet run.

## Open before any row tick
- No UI, assistant tool or persistence wiring exists; these are pure functions only.
- No source-binding adapter that revalidates source revision, calibration and evidence identity.
- No qualified electrical review, and no jurisdiction or standard is encoded.
- N-01 also needs an actual drawn single-line diagram, which is not started.
- No electrical industry spec exists yet in `planning/industry-specs/` (template drafted, validator exists).

## SC-07 Electrical industry spec [drafted; validated]
- [x] `planning/industry-specs/electrical.md` drafted from `TEMPLATE.md` (six tasks, all `[P]`, no authored availability, no external source). IND-33 is confirmed from `industries.mjs`.
- [x] `node planning/industry-specs/validate.mjs` now runs with no errors. It was blocked first by an unknown-state error and then by register rows written with a hyphen and a `planned` state; both were fixed in commit 8d097f5e.

## SC-08 Protection comparison (N-04) [implemented; integration open]
- [x] `protectionCheck.ts`: compares supplied figures only. Design current <= device rating <= cable capacity (equal is fine at both ends); device breaking capacity >= the stated prospective fault level (equal is adequate); each downstream device rated strictly below its upstream device. Also flags an unknown upstream device, a device that is its own upstream, an upstream loop, a device for an unknown circuit, a circuit with no device, and duplicate ids. The result lists its exclusions: time-current curves, discrimination and back-up proof, earth fault loop impedance, device selection, let-through energy.
- [x] 8 tests. Break-on-purpose: `<` to `<=` on design current, `>` to `>=` on cable capacity, `<` to `<=` on breaking capacity, `>=` to `>` on the upstream comparison, and removing the loop check each turned the matching test red. A first fixture error (a 40 A device on a 25 A cable, which correctly raised a second issue) made one test red before any break, so the first round of break results meant nothing; the fixture was fixed and all five breaks were redone.
- Open: it is a comparison, not a coordination study. No curves, no discrimination, no standard, no UI, no persistence, no review. N-04 stays gap.

## SC-09 Earthing and bonding comparison (N-06) [implemented; integration open]
- [x] `earthingCheck.ts`: protective conductor cross-section against the designer's stated minimum (equal is adequate; none recorded is reported, never taken as zero or as adequate); electrode resistance against the stated limit (equal is within it); bonded items against the list the designer says must be bonded, matched as exact text, with a required-but-not-recorded and a recorded-but-not-required report. Duplicates are reported and counted once. Empty lists are valid so a design with nothing yet entered is not called wrong. Exclusions listed: conductor selection, fault current and touch voltage, soil resistivity, lightning protection design, earth fault loop impedance.
- [x] 8 tests. Break-on-purpose: `<` to `<=` on conductor size, dropping the no-conductor-recorded check, `>` to `>=` on electrode resistance, and dropping each of the two bond checks turned the matching test red.
- Open: comparison only; no lightning protection design despite the row title, no UI, no persistence, no review. N-06 stays gap.

## SC-10 Energy system comparison (N-12) [implemented; integration open]
- [x] `energySystemCheck.ts`: a string's cold open-circuit voltage (modules in series x the per-module figure the designer supplies for the coldest temperature) against the inverter's maximum DC input voltage (equal is within it); array power summed in whole watts against the inverter's DC limit (equal is within it), with the DC/AC ratio reported and not judged; battery usable energy as nominal x the supplied usable fraction; charger load as total rating x the supplied simultaneity against the supply (equal is within it). With no simultaneity entered the charger load is unknown (null), never the full rating and never zero; an inverter with no strings has an unknown array power, never zero; no chargers means no charger figures. No site climate or temperature coefficient is held. Exclusions listed: energy yield, shading and orientation, temperature derating, battery cycle life, grid connection requirements, protection and earthing.
- [x] 10 tests. Break-on-purpose: string voltage `>` to `>=`, array power `>` to `>=`, zero in place of null for a no-string inverter, full rating in place of null for charger load, supply `>` to `>=`, and ignoring the usable fraction each turned a test red. A type error from an untyped result union (flatMap) was fixed in the earlier energy slice pattern with an explicit result type.
- Open: comparison only; no yield, no design, no UI, no persistence, no review. N-12 stays gap.

## SC-11 Lighting, lumen method (N-05) [implemented; integration open]
- [x] `lightingCheck.ts`: average lux = fixture count x lumens x utilisation factor x maintenance factor / room area, compared with the stated target by exact integer arithmetic (BigInt; area in hundredths, factors in thousandths), so a result exactly on target meets it. With either factor missing the average is unknown (null), never zero and never assumed to be 1; zero fixtures is a real 0 lux and below target. Reports an unknown fixture type, duplicate fixture types and rooms. Exclusions listed: point-by-point layout, uniformity, glare, emergency lighting, recommended illuminance values, energy limits. Holds no recommended values.
- [x] 8 tests. Break-on-purpose: `>=` to `>` on the target comparison and removing the missing-factor guard each turned a test red. Truncating instead of rounding the factors stayed green and was shown to be equivalent code: every three-decimal factor up to 1 converts exactly. The same break on the area conversion did expose a gap (0.29 m2 is 28.999999999999996 hundredths in floating point), so a 0.29 m2 test was added and now catches it.
- Open: an average over a room, not a layout; no UI, no persistence, no review. N-05 stays gap.

## SC-12 Test and handover records (N-14) [implemented; integration open]
- [x] `testHandover.ts`: every required test on every circuit needs a recorded result that meets the limit the project supplies (at-least or at-most; equal passes), is in the limit's unit (never converted), and used an instrument whose calibration due date is on or after the test day (the due day itself is in date). With several results for one circuit and test the latest test date is judged, so a retest after a failure can pass and a later worse result fails. Reports a required test with no result, a result for a test nobody required, an unknown instrument, and duplicate requirements, result ids and instruments. Test types match as exact text. The handover is complete only with no issues. Exclusions listed: test methods, pass limits, certification, retest scheduling.
- [x] 9 tests. Break-on-purpose: `>=`/`<=` to `>`/`<` on the limits, `<` to `<=` on instrument calibration, judging the first result instead of the latest, skipping the unit check, and skipping the unrequired-test check each turned a test red.
- Open: it holds no limits and no test methods; no UI, no persistence, no signature or identity (tester is a supplied name), no certification. N-14 stays gap.

## Next slices
The electrical rows with no draft check left are N-09 controls and PLC I/O schedules, N-10 telecommunications and fibre, N-11 security and CCTV and N-13 instrumentation loops. They are lower priority for the residential, commercial, architecture and engineering launch scope.
