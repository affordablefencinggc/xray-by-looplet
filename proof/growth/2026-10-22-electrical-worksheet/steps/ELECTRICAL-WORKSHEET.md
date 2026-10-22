# Electrical worksheet: a screen for the draft electrical checks

Date: 2026-10-22. Lane: Chat 3 (new engines), orchestrator session xray-engine-b0. This is not a register row and ticks nothing. It puts seven of the draft electrical checks (N-02 load schedule, N-03 voltage drop, N-07 board schedule, N-05 lighting, N-04 protection, N-06 earthing, N-14 test records) on a screen a person can use, following the plumbing worksheet's pattern.

## Where to see it

From the first screen: Estimate (main workflow bar) > Costs & pricing (the default sub-tab) > "Industry worksheets" (collapsed, near the top) > choose "Electrical - voltage drop, load schedule, board ways and spares, lighting, protection, earthing, test records" in the Worksheet list.

## What it does

- Voltage drop: for each circuit you enter nominal voltage, load current, route length, the cable's mV per amp per metre figure and the drop you allow, each with its source reference. The result shows the drop in volts and percent and whether it is inside the limit you entered.
- Load schedule: connected load per circuit and board, with an optional diversity factor. Demand is shown only where every circuit on a board has a factor; otherwise it reads Unknown, never zero.
- Board ways and spares: boards with their number of ways, and which circuit is on which way. The result shows used and spare ways and says in words when a way is used twice.
- Lighting: fixture types with their light output in lumens, and rooms with area, target lux, fixture type, number of fixtures and optional utilisation and maintenance factors. The result is the average lux by the lumen method against your target, judged in exact integers. A blank factor makes the average Unknown, not assumed to be 1, and zero fixtures is a real 0 lux. It is an average over the room, not a layout, and the screen says so.
- Protection: circuits with design current, cable capacity and fault level, and devices with rating, breaking capacity and an optional upstream device. It compares your figures with each other (rating between design current and cable capacity, breaking capacity at least the fault level, a downstream device rated below its upstream one) and reports each disagreement as a sentence. It reads no time-current curves and proves no discrimination, and the screen says so in the result.
- Earthing and bonding: circuits with the protective conductor installed (optional) against the minimum you require, electrodes with resistance against the limit you set, and two lists of bond names (required, and recorded as bonded) matched as exact text. A blank conductor size means none recorded, reported and never taken as adequate. It selects no conductor and designs no earthing or lightning protection, and the screen says so.
- Test records and handover: tests required on each circuit with the pass limit you set (at least, or at most), the unit and its source; results with the measured value, unit, test date, who tested and which instrument; and instruments with their calibration due date. The handover is complete only when every required test has a result inside your limit, in the same unit (never converted) and measured with an instrument whose calibration was in date on the test day. Where a test has several results the latest test date is judged. A measured 0 is a real reading; a blank measured value is refused. Dates are YYYY-MM-DD and must be real. It holds no limits and no test methods and is not a certificate, and the screen says so.
- A blank row is skipped. A half-filled row is refused with one plain sentence naming the row and the field (for example "Voltage drop run 3 nominal voltage: enter the value."). A number with no source reference is refused. An empty field is never read as zero.
- Any edit removes the result at once. The draft is saved with the project on this device and survives a reload. A project saved before this existed still opens.

## Evidence

- Unit tests: `src/studio/industries/electrical/electricalForm.test.ts` (27 tests in `electricalForm.test.ts` plus 6 in `electricalTestRecordsForm.test.ts`, each blank-row filter and each refusal, including the lighting ones, broken on purpose and seen red), `electricalIssueText.test.ts` (8 tests on the plain sentences), `lightingCheck.test.ts` (9 tests, the engine now also returns each room target), `draftStorage.test.ts` (the electrical slot and an old library without it).
- Browser harness: `browser/electrical-worksheet.mjs`, real Playwright locator clicks in installed Chrome with an isolated profile at 1280x800 and 834x1112. Result in `browser/electrical-worksheet.json`: PASS, 12 checks per viewport, 0 browser errors.
- Captures (20; the set was fully inspected when it was 14. Since then only the new and a few re-taken ones were inspected individually: both protection captures, both earthing captures, both handover captures, the desktop error, the tablet lighting and the desktop result; the others are the same screens re-taken at different scroll positions): `runs/desktop-1280x800/` and `runs/tablet-834x1112/`, files 01-empty-worksheet, 02-filled-worksheet, 03-result, 03b-board-ways, 04-plain-error, 03c-lighting, 03d-protection, 03e-earthing, 03f-handover, 05-after-reload.
- What the journey asserts: C1 drops 4 V (1.739 percent) inside a 5 percent limit; the handover reports not complete (0 of 2 required tests) with a result of 0.5 below an at-least-1 limit, an instrument whose calibration fell due the day before the test, and a loop test with no result, all as sentences; earthing reports a 1.5 mm2 conductor below the 2.5 mm2 minimum, an electrode at 12 ohm over its 10 ohm limit, and a required bond named gas not matched by the recorded Gas, as sentences; protection reports D1 rated 10 A below the 16 A design current, D2 with 4.5 kA below the 6 kA fault level, and D2 not rated below its upstream D1, all as sentences; lighting R1 reads 384 lux against 300 (Yes), R2 reads Unknown because no utilisation factor was entered (with its sentence), R3 reads 384 against 400 (No, with its sentence); C2 drops 40 V (17.391 percent) and reads No; board demand reads Unknown because C2 has no diversity factor; DB-1 shows 5 spare ways (2 to 6) and "Board DB-1 way 1 is used by C1 and C2."; no raw issue kind or JSON in the text; editing an input removes the result; a half-filled row gives the exact sentence above with no result beside it; the entered values, the blank diversity factor, the ways and the board survive a reload.
- Gates on the final tree: full `node scripts/run-src-tests.mjs` exit 0 with 3749 tests and 0 fail; `npx tsc --noEmit` clean; `scripts/smoke-all-screens.mjs` 90 screens, 0 problems.

## Captures that were weak the first time

The first set passed every assertion, but inspecting the captures showed "02 filled" scrolled to the Calculate button and the Price books section instead of the filled row, and the desktop result capture cut off before the board section. The harness now scrolls each capture to the thing its label names (and adds 03b for the board results), and the set was re-taken and re-inspected.

## Limits

- Seven sections. Not on the screen: containment route lengths, the circuit registry and board join, energy systems. Those engines exist and are tested but are not yet reachable from the app.
- The worksheet is not tied to a drawing or a source revision: the values are the ones typed. Plumbing's worksheet checks its inputs against a bound source; this one does not.
- Draft arithmetic only. No cable selection, no protection design, no standard, no compliance statement; a licensed electrical designer must review. No register row is ticked.
- Dev browser only; no production or native claim. Jev review pending.
- The form is long (one section per check with every field stacked at tablet width), and the Calculate button sits at the bottom of it.

## Process notes

- A drafted regular expression lost its backslash (a count of 4 was refused because the pattern matched the letter d); the unit tests caught it before any browser run. The same slip had made some test patterns read as groups, so the test patterns were corrected with the editor and not by script.
- An older saved draft (no lighting arrays) still opens: the lighting arrays default to empty, and a test pins that.

- The test-record dropdown first had no usable accessible name (a label wrapping a select takes its name from the label text plus every option). The browser harness could not find it by its label, which exposed the problem; the select now carries its own accessible name.
- Two attempts to patch files through the shell failed on quoting before running anything, so nothing was half-applied; the edit scripts and the new test file were written with the file tool instead.
