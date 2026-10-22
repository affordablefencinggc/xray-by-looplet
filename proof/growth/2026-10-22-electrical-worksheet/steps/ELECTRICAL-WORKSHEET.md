# Electrical worksheet: a screen for the draft electrical checks

Date: 2026-10-22. Lane: Chat 3 (new engines), orchestrator session xray-engine-b0. This is not a register row and ticks nothing. It puts three of the draft electrical checks (N-02 load schedule, N-03 voltage drop, N-07 board schedule) on a screen a person can use, following the plumbing worksheet's pattern.

## Where to see it

From the first screen: Estimate (main workflow bar) > Costs & pricing (the default sub-tab) > "Industry worksheets" (collapsed, near the top) > choose "Electrical - voltage drop, load schedule, board ways and spares" in the Worksheet list.

## What it does

- Voltage drop: for each circuit you enter nominal voltage, load current, route length, the cable's mV per amp per metre figure and the drop you allow, each with its source reference. The result shows the drop in volts and percent and whether it is inside the limit you entered.
- Load schedule: connected load per circuit and board, with an optional diversity factor. Demand is shown only where every circuit on a board has a factor; otherwise it reads Unknown, never zero.
- Board ways and spares: boards with their number of ways, and which circuit is on which way. The result shows used and spare ways and says in words when a way is used twice.
- A blank row is skipped. A half-filled row is refused with one plain sentence naming the row and the field (for example "Voltage drop run 3 nominal voltage: enter the value."). A number with no source reference is refused. An empty field is never read as zero.
- Any edit removes the result at once. The draft is saved with the project on this device and survives a reload. A project saved before this existed still opens.

## Evidence

- Unit tests: `src/studio/industries/electrical/electricalForm.test.ts` (13 tests, each blank-row filter and each refusal broken on purpose and seen red), `draftStorage.test.ts` (the electrical slot and an old library without it).
- Browser harness: `browser/electrical-worksheet.mjs`, real Playwright locator clicks in installed Chrome with an isolated profile at 1280x800 and 834x1112. Result in `browser/electrical-worksheet.json`: PASS, 8 checks per viewport, 0 browser errors.
- Captures (12, all inspected): `runs/desktop-1280x800/` and `runs/tablet-834x1112/`, files 01-empty-worksheet, 02-filled-worksheet, 03-result, 03b-board-ways, 04-plain-error, 05-after-reload.
- What the journey asserts: C1 drops 4 V (1.739 percent) inside a 5 percent limit; C2 drops 40 V (17.391 percent) and reads No; board demand reads Unknown because C2 has no diversity factor; DB-1 shows 5 spare ways (2 to 6) and "Board DB-1 way 1 is used by C1 and C2."; no raw issue kind or JSON in the text; editing an input removes the result; a half-filled row gives the exact sentence above with no result beside it; the entered values, the blank diversity factor, the ways and the board survive a reload.
- Gates on the final tree: full `node scripts/run-src-tests.mjs` exit 0 with 3712 tests and 0 fail; `npx tsc --noEmit` clean; `scripts/smoke-all-screens.mjs` 90 screens, 0 problems.

## Captures that were weak the first time

The first set passed every assertion, but inspecting the captures showed "02 filled" scrolled to the Calculate button and the Price books section instead of the filled row, and the desktop result capture cut off before the board section. The harness now scrolls each capture to the thing its label names (and adds 03b for the board results), and the set was re-taken and re-inspected.

## Limits

- Three sections only. Not on the screen: containment route lengths, the circuit registry and board join, protection and earthing comparisons, energy systems, lighting, test records. Those engines exist and are tested but are not yet reachable from the app.
- The worksheet is not tied to a drawing or a source revision: the values are the ones typed. Plumbing's worksheet checks its inputs against a bound source; this one does not.
- Draft arithmetic only. No cable selection, no protection design, no standard, no compliance statement; a licensed electrical designer must review. No register row is ticked.
- Dev browser only; no production or native claim. Jev review pending.
- The form is long (one section per check with every field stacked at tablet width), and the Calculate button sits at the bottom of it.
