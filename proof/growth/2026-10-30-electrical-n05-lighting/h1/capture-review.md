# N-05 retained capture review

Counted evidence has 16 screenshots: 14 green and 2 expected-red. All 16 were opened and read. One additional screenshot from an excluded server-environment attempt was also opened; see `h1/attempt-notes.md`.

## Desktop 1280x800

- `runs-red-r5/desktop-1280x800/01-baseline-without-import-or-reference.png` ? original 384 lux versus 300 lux target; importer and supplied-reference controls absent.
- `runs-green-r6/desktop-1280x800/01-invalid-fixture-csv-refused.png` ? duplicate fixture ID is named on line 3; old fixture list remains visible, so no partial import is implied.
- `runs-green-r6/desktop-1280x800/02-calculated-boundary-match.png` ? result cards show 4,000 lm source and 384 lux; supplied 390 lux and 6-lux tolerance; difference -6 lux is within tolerance. Content remains legible in the center panel.
- `runs-green-r6/desktop-1280x800/03-outside-tolerance-finding.png` ? 5-lux tolerance and outside-tolerance result are visible, with the -6 lux difference. The issue sentence is shown below.
- `runs-green-r6/desktop-1280x800/04-reloaded-source-and-reference.png` ? reloaded 6-lux tolerance, CSV file/line source, 390 lux, and within-tolerance result remain visible.
- `runs-green-r6/desktop-1280x800/05-mva-phone.png` ? desktop page plus phone frame; the frame reports Read-Only Mode because the project is open in the main page. I did not take over.
- `runs-green-r6/desktop-1280x800/06-mva-tablet.png` ? desktop page plus tablet frame; the frame reports Read-Only Mode. I did not take over.
- `runs-red-r4/desktop-1280x800/01-baseline-without-import-or-reference.png` ? opened and read, but excluded from counted evidence because the direct-Vite harness attempt reported an auth endpoint 404; it shows the same baseline state as the later corrected red run.

## Phone 390x844

- `runs-green-r6/phone-390x844/01-invalid-fixture-csv-refused.png` ? duplicate line is visible and the all-or-nothing refusal is readable.
- `runs-green-r6/phone-390x844/02-calculated-boundary-match.png` ? stacked result values and source text fit the narrow viewport; 384 lux, 390 lux, tolerance 6, and -6 within tolerance are readable.
- `runs-green-r6/phone-390x844/03-outside-tolerance-finding.png` ? tolerance 5 and outside-tolerance comparison are readable in stacked cards.
- `runs-green-r6/phone-390x844/04-reloaded-source-and-reference.png` ? reloaded source and inclusive comparison are readable; cards do not use the previous cramped table.

## Tablet 834x1112

- `runs-red-r5/tablet-834x1112/01-baseline-without-import-or-reference.png` ? old target-only row is legible; there are no importer or supplied-reference fields.
- `runs-green-r6/tablet-834x1112/01-invalid-fixture-csv-refused.png` ? metadata and duplicate rejection are readable; imported list stays unchanged.
- `runs-green-r6/tablet-834x1112/02-calculated-boundary-match.png` ? calculated 384 lux, 300 target, measured 390 lux, and inclusive 6-lux match are readable.
- `runs-green-r6/tablet-834x1112/03-outside-tolerance-finding.png` ? outside-tolerance finding and handover draft status are readable.
- `runs-green-r6/tablet-834x1112/04-reloaded-source-and-reference.png` ? reloaded source and within-tolerance result remain visible after reload.

## Browser state

The green JSON records zero browser errors and the page tests check horizontal document overflow. The feature journey was directly exercised at all three viewport sizes. The MVA device frames were checked but are read-only shells; they do not count as feature interaction proof. No Take Over control was clicked.
