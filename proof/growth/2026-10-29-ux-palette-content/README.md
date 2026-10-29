# U-02: find project content in the command list (w-services, 2026-10-29)

Branch `feature/ux-palette-content` (from `feature/ux-focus-walk` 38178a3a0). Code commits 982f80f56 (content commands and tests)
and ba9300bf4 (focus a found takeoff item without shifting the page; browser journey).

## What changed

Before this, the Ctrl+K command list held only screens and actions. Now, once something is typed, it also lists
what is in the open project, under the group "In this project", after any screens that match:

- Drawings: every drawing in the project except the bundled sample. Enter opens that drawing on Drawings.
- Sheets of the open drawing, using the names Drawings gives them (renamed sheets keep their new name). Archived
  sheets are left out. Enter opens Takeoff on that page.
- Measured runs: label, length and sheet. Enter opens the run's drawing if needed, goes to Takeoff on that page and
  selects the run.
- Takeoff items: name and what they measure. Enter goes to Takeoff and focuses the item's name field. Only the panels
  holding the field scroll, not the page. An earlier attempt used scrollIntoView, which shifted the fixed page and
  left a blank band; the second red run below shows that.

With nothing typed, the list is the same as before, so the first view stays short. There are no new modes or settings.

Files: `src/studio/paletteCommands.ts` (`projectCommands`, `searchCommands`), `src/studio/CommandPalette.tsx` (reads
the project from the store and the sheet names from `useSheetLifecycle`, and carries out the content actions itself).
`Studio.tsx` is not touched by this row, so no ticked row is newly expired by it.

## Limits (not done)

- Price books and their rates are not searched. They live in IndexedDB behind the price book panel (w-pricing's file),
  and the list does not read them.
- Calibrations, gates, areas, markers, annotations and saved views are not listed. The four kinds above are.
- Only the open drawing's sheets are listed. Other drawings are reached by their own Drawing entry.
- Matching is plain word matching: every typed word must appear in the line. There is no fuzzy or misspelling match.

## Tests

- `src/studio/paletteCommands.test.ts` (already registered) has two new tests:
  - content becomes commands: no sample, named sheets, archived sheets left out, runs, items
  - the empty query is unchanged, screens rank first, and an archived sheet is not offered
- Red before the code: `tests/red-before-code.log` (the module had no `projectCommands` export).
- Break 1, `tests/red-break-content-off.log`: content is never added. Test 6 goes red.
- Break 2, `tests/red-break-archived.log`: archived sheets are offered. Tests 5 and 6 go red.
- Gates, `tests/gates.log`:
  - run-src-tests: 4871 tests, 4870 pass, 0 fail, 1 skipped
  - tsc: clean
  - build: passes
  - planning suites: 34 of 34 pass
  - proof-expiry: run. The only rows my lane expires are T-01, T-09 and D-02, through Studio.tsx in U-13/U-08. They were
    re-run in `2026-10-29-ux-reprove2-*` at f01c958c3, and Studio.tsx has not changed since.

## Browser journey

`browser/palette-content.mjs` runs headless installed Chrome with a fresh profile, at 1280x800 and 834x1112. It uses the
real file chooser, real mouse picks on the drawing, and the real keyboard: Ctrl+K, typing and Enter. The fixture is
reused unchanged: `proof/growth/2026-10-18-audit-to-az/fixtures/rotation-calibration-two-sheet-synthetic.pdf`.

1. Open the drawing. Add "Synthetic retaining wall" with the Add item form. Calibrate page 1 on its 4 m line and
   measure it as Run 01. Move to page 2 and to Estimate.
2. Ctrl+K with nothing typed: screens and actions only (`01-empty-list.png`).
3. Type "run 01". The first line is "Measured run: Run 01 (4.00 m, sheet 1)". Press Enter: Takeoff opens on page 1
   with Run 01 selected, shown in Trace details as Selected run Run 01, 4.00 m (`02`, `03`).
4. Type "page 2", then Enter: page 2 shows and the sheet rail is on 02 Sheet 2 (`04`).
5. From Estimate, type "retaining", then Enter. The item's name field has focus, is on screen and is not covered. The
   page has not moved: page scroll 0, workbench top 0 (`05`).

Runs:

- Green: `browser/palette-content.json`, result PASS, no browser errors. Captures are in `runs/`.
- Red with break 1 (content off): `browser/palette-content-red-content-off.json`, RED-AS-EXPECTED. Both sizes stop at
  step 3, where the list says 'Nothing matches "run 01"'. Captures are in `runs-red-content-off/`.
- Red with break 2 (scrollIntoView put back): `browser/palette-content-red-page-shift.json`, RED-AS-EXPECTED. The page
  scroll is 61 px at desktop and 84 px at tablet. The header is cut off and a blank band shows at the bottom. Captures
  are in `runs-red-page-shift/`.

I opened and read every capture listed above.

## Seen in passing (not changed)

- At 834x1112, when the Measure panel is scrolled down to the takeoff items, the plan's floating page control
  (Page n / n, zoom, Snap) sticks over the tool row at the top of the panel (`runs/tablet-834x1112/05-went-to-item.png`).
  This is existing layout, and manual scrolling does the same.
- At 834x1112 the Measure panel's scroller (`.workspace-central-content`) is `overflow: hidden`, with content of
  2606 px in 945 px. Wheel or touch scrolling there was not checked in this row.

## Proposed register wording (U-02)

partial. Ctrl+K now finds project content as well as screens. With something typed, the list shows drawings (not the
bundled sample), the open drawing's sheets by their Drawings names (archived sheets left out), measured runs (label,
length, sheet) and takeoff items. Enter goes to each one: the drawing, Takeoff on that page, the run selected, or the
item's name field focused without moving the page. With nothing typed, the list is unchanged.
Proof is `proof/growth/2026-10-29-ux-palette-content`:
- unit tests in paletteCommands.test.ts, red before code and under two deliberate breaks
- a headless Chrome journey at 1280x800 and 834x1112 with real keyboard and pointer: green, plus two expected-red runs
Remaining: price books and rates are not searched; calibrations, gates, areas, markers, annotations and saved views
are not listed; matching is plain word matching.
