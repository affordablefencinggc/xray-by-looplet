# Electrical worksheet: a screen for the draft electrical checks

Date: 2026-10-22. Lane: Chat 3 (new engines), orchestrator session xray-engine-b0. This is not a register row and ticks nothing. It puts eight of the draft electrical checks (N-02 load schedule, N-03 voltage drop, N-07 board schedule, N-05 lighting, N-04 protection, N-06 earthing, N-14 test records, N-12 solar, battery and charging) on a screen a person can use, following the plumbing worksheet's pattern.

## Where to see it

From the first screen: Estimate (main workflow bar) > Costs & pricing (the default sub-tab) > "Industry worksheets" (collapsed, near the top) > choose "Electrical - voltage drop, load schedule, board ways and spares, lighting, protection, earthing, test records, solar and charging" in the Worksheet list.

## What it does

- Voltage drop: for each circuit you enter nominal voltage, load current, route length, the cable's mV per amp per metre figure and the drop you allow, each with its source reference. The result shows the drop in volts and percent and whether it is inside the limit you entered.
- Load schedule: connected load per circuit and board, with an optional diversity factor. Demand is shown only where every circuit on a board has a factor; otherwise it reads Unknown, never zero.
- Board ways and spares: boards with their number of ways, and which circuit is on which way. The result shows used and spare ways and says in words when a way is used twice.
- Lighting: fixture types with their light output in lumens, and rooms with area, target lux, fixture type, number of fixtures and optional utilisation and maintenance factors. The result is the average lux by the lumen method against your target, judged in exact integers. A blank factor makes the average Unknown, not assumed to be 1, and zero fixtures is a real 0 lux. It is an average over the room, not a layout, and the screen says so.
- Protection: circuits with design current, cable capacity and fault level, and devices with rating, breaking capacity and an optional upstream device. It compares your figures with each other (rating between design current and cable capacity, breaking capacity at least the fault level, a downstream device rated below its upstream one) and reports each disagreement as a sentence. It reads no time-current curves and proves no discrimination, and the screen says so in the result.
- Earthing and bonding: circuits with the protective conductor installed (optional) against the minimum you require, electrodes with resistance against the limit you set, and two lists of bond names (required, and recorded as bonded) matched as exact text. A blank conductor size means none recorded, reported and never taken as adequate. It selects no conductor and designs no earthing or lightning protection, and the screen says so.
- Test records and handover: tests required on each circuit with the pass limit you set (at least, or at most), the unit and its source; results with the measured value, unit, test date, who tested and which instrument; and instruments with their calibration due date. The handover is complete only when every required test has a result inside your limit, in the same unit (never converted) and measured with an instrument whose calibration was in date on the test day. Where a test has several results the latest test date is judged. A measured 0 is a real reading; a blank measured value is refused. Dates are YYYY-MM-DD and must be real. It holds no limits and no test methods and is not a certificate, and the screen says so.
- Solar, battery and EV charging: inverters (maximum DC voltage, maximum DC power, AC rating), strings (modules in series, module power, and the module voltage you give for the coldest temperature you expect), batteries (nominal capacity and usable fraction) and EV chargers, plus an optional supply and an optional share of charger rating running at once. It shows each inverter's array power and DC to AC ratio (shown, not judged), the usable battery energy, and the charger load. A string over the inverter voltage limit and a charger load over the supply are reported as sentences. An inverter with no strings has an unknown array power, and charger load is Unknown (not the full rating) until a simultaneity is entered. It is not a design and not a yield estimate, and the screen says so.
- A blank row is skipped. A half-filled row is refused with one plain sentence naming the row and the field (for example "Voltage drop run 3 nominal voltage: enter the value."). A number with no source reference is refused. An empty field is never read as zero.
- Any edit removes the result at once. The draft is saved with the project on this device and survives a reload. A project saved before this existed still opens.

## Evidence

- Unit tests: `src/studio/industries/electrical/electricalForm.test.ts` (27 tests in `electricalForm.test.ts` plus 6 in `electricalTestRecordsForm.test.ts` and 7 in `electricalEnergyForm.test.ts`, each blank-row filter and each refusal, including the lighting ones, broken on purpose and seen red), `electricalIssueText.test.ts` (9 tests on the plain sentences), `lightingCheck.test.ts` (9 tests, the engine now also returns each room target), `draftStorage.test.ts` (the electrical slot and an old library without it).
- Browser harness: `browser/electrical-worksheet.mjs`, real Playwright locator clicks in installed Chrome with an isolated profile at 1280x800 and 834x1112. Result in `browser/electrical-worksheet.json`: PASS, 13 checks per viewport, 0 browser errors.
- Captures (22; the set was fully inspected when it was 14. Since then only the new and a few re-taken ones were inspected individually: both protection captures, both earthing captures, both handover captures, both energy captures, the desktop error, the tablet lighting and the desktop result; the others are the same screens re-taken at different scroll positions): `runs/desktop-1280x800/` and `runs/tablet-834x1112/`, files 01-empty-worksheet, 02-filled-worksheet, 03-result, 03b-board-ways, 04-plain-error, 03c-lighting, 03d-protection, 03e-earthing, 03f-handover, 03g-energy, 05-after-reload.
- What the journey asserts: C1 drops 4 V (1.739 percent) inside a 5 percent limit; the energy system reports a 14-module string at 630 V over a 600 V limit, array 5.6 kW with a DC to AC ratio of 1.12 shown and not judged, 12.15 kWh usable battery, and a charger load of 7.4 kW over a 6 kW supply, as sentences; the handover reports not complete (0 of 2 required tests) with a result of 0.5 below an at-least-1 limit, an instrument whose calibration fell due the day before the test, and a loop test with no result, all as sentences; earthing reports a 1.5 mm2 conductor below the 2.5 mm2 minimum, an electrode at 12 ohm over its 10 ohm limit, and a required bond named gas not matched by the recorded Gas, as sentences; protection reports D1 rated 10 A below the 16 A design current, D2 with 4.5 kA below the 6 kA fault level, and D2 not rated below its upstream D1, all as sentences; lighting R1 reads 384 lux against 300 (Yes), R2 reads Unknown because no utilisation factor was entered (with its sentence), R3 reads 384 against 400 (No, with its sentence); C2 drops 40 V (17.391 percent) and reads No; board demand reads Unknown because C2 has no diversity factor; DB-1 shows 5 spare ways (2 to 6) and "Board DB-1 way 1 is used by C1 and C2."; no raw issue kind or JSON in the text; editing an input removes the result; a half-filled row gives the exact sentence above with no result beside it; the entered values, the blank diversity factor, the ways and the board survive a reload.
- Gates on the final tree: full `node scripts/run-src-tests.mjs` exit 0 with 3761 tests and 0 fail; `npx tsc --noEmit` clean; `scripts/smoke-all-screens.mjs` 90 screens, 0 problems.

## Captures that were weak the first time

The first set passed every assertion, but inspecting the captures showed "02 filled" scrolled to the Calculate button and the Price books section instead of the filled row, and the desktop result capture cut off before the board section. The harness now scrolls each capture to the thing its label names (and adds 03b for the board results), and the set was re-taken and re-inspected.

## Limits

- Eight sections. Not on the screen: containment route lengths and the circuit registry and board join. Every other built electrical check is now reachable. Those engines exist and are tested but are not yet reachable from the app.
- The worksheet is not tied to a drawing or a source revision: the values are the ones typed. Plumbing's worksheet checks its inputs against a bound source; this one does not.
- Draft arithmetic only. No cable selection, no protection design, no standard, no compliance statement; a licensed electrical designer must review. No register row is ticked.
- Dev browser only; no production or native claim. Jev review pending.
- The form is long (one section per check with every field stacked at tablet width), and the Calculate button sits at the bottom of it.

## Process notes

- A drafted regular expression lost its backslash (a count of 4 was refused because the pattern matched the letter d); the unit tests caught it before any browser run. The same slip had made some test patterns read as groups, so the test patterns were corrected with the editor and not by script.
- An older saved draft (no lighting arrays) still opens: the lighting arrays default to empty, and a test pins that.

- The test-record dropdown first had no usable accessible name (a label wrapping a select takes its name from the label text plus every option). The browser harness could not find it by its label, which exposed the problem; the select now carries its own accessible name.
- Two attempts to patch files through the shell failed on quoting before running anything, so nothing was half-applied; the edit scripts and the new test file were written with the file tool instead.

## Addition: containment routes section (24 Oct 2026)

Routes (id, the circuits they carry separated by commas, an optional allowance with a source reference) and segments (route, id, length with a source reference). Each route is its segments plus the allowance you entered (none means zero); a circuit on several routes travels them in series, so its cable length is the sum, and the order length rounds up to a whole metre. Duplicate route, circuit and segment ids, a segment on an unknown route, a route with no segment, and a route with no circuit are each refused in a sentence. No cable, fill, support spacing or bend radius is judged.

- Tests: electricalForm 31 of 31 (four new), full suite 0 failures, `tsc` clean. Three older deep-equality tests were updated for the new `containment: null` field.
- Break-on-purpose: ten breaks (need a route, duplicate route, segment route must exist, at least one circuit, duplicate circuit, route needs a segment, duplicate segment, blank route rows, blank segment rows, older-draft default) each turned a test red.
- Chrome: R1 15.5 + 2 allowance = 17.5 m; R2 5 m, allowance 0; C1 over both routes 22.5 m, order 23 m; C2 17.5 m, order 18 m; survives reload. 14 checks and 12 captures per viewport; the 03h captures were inspected.
- The other eight captures of this package were regenerated by the same run (same journey, new timestamps and pixels).

## Addition: circuits against board ways (24 Oct 2026)

No new inputs: the load schedule already says which board owns each circuit, and the board schedule says which ways they sit on, so a result section compares the two when both have rows. It reports a way given to a circuit that is not in the load schedule, a circuit whose way is on a different board than the load schedule says, and a circuit with no way, each in a sentence. Way numbers and clashes stay in the board section.

- Tests: electrical 139 of 139 (two new form tests, one new issue-text test); full suite 0 failures; `tsc` clean.
- Break-on-purpose: four breaks (runs with no loads, runs with no ways, never runs, registry reads the wrong field) each turned a test red.
- Chrome: with C1 and C2 on DB-1 in both records the section says they agree; changing way 2 to board DB-9 gives "Circuit C2 belongs to board DB-1 in the load schedule, but way 1 on board DB-9 is given to it."; changing it to circuit C7 gives the unknown-circuit and no-way sentences; both changes are restored before the later steps. 16 checks and 14 captures per viewport; 03i and 03j inspected.

## Addition: circuit identity section (24 Oct 2026)

Listed circuits (id, board, description, source reference), drawings and schedules (type, id, revision), and the circuits each mentions with the board it shows them on. Names are matched exactly as typed, so C1 and c1 are different circuits and are reported, not merged. Reports in sentences: a document putting a circuit on another board than the list, a mention of a circuit not in the list, a repeated mention, and a circuit on no drawing or no schedule. Duplicate document ids, a mention naming an unknown document, and missing fields are refused in a sentence.

- Tests: electrical 144 of 144 (four new form tests, one new issue-text test); full suite 0 failures; `tsc` clean. The `duplicate-circuit-id` kind is shared by three engines and keeps its one existing sentence.
- Break-on-purpose: eight breaks (need a circuit, duplicate document, mention needs a document, circuit source reference, drawings and schedules swapped, blank circuit rows, blank document rows, older-draft default) each turned a test red.
- Chrome: L1 and L2 listed on DB-1; E-01 puts L2 on DB-2, S-01 mentions an unlisted L9, so L2 is on no schedule; three sentences shown; survives reload. 17 checks and 15 captures per viewport; 03k inspected.
- With this, every electrical engine under `src/studio/industries/electrical` is reachable from the worksheet.
