# I-09 capture review

All 32 retained PNGs in this package were opened and visually read: 7 direct
green captures at each of desktop, tablet and phone sizes; one expected-red
capture at each size; and 8 desktop multi-view captures. Result JSON records
the viewport dimensions, document widths, checks, and capture hashes.

## Desktop — 1280×800

- Green: `runs/desktop-1280x800/01-takeoff-item.png`,
  `02-takeoff-exports.png`, `03-priced-worksheet.png`, `04-quote-handover.png`,
  `05-export-history.png`, `06-material-register.png`, and
  `07-material-register-exported.png`.
- Expected-red: `runs/expected-red-desktop-1280x800/01-before-mutated-expectation.png`.
- MVA: `mva/01-overview-desktop-phone.png`,
  `mva/02-overview-desktop-tablet.png`, `mva/03-measure-desktop-phone.png`,
  `mva/04-measure-desktop-tablet.png`, `mva/05-components-desktop-phone.png`,
  `mva/06-components-desktop-tablet.png`, `mva/07-estimate-desktop-phone.png`,
  and `mva/08-estimate-desktop-tablet.png`. The desktop page is visible in each;
  embedded phone/tablet pages show the existing read-only session lock. No
  takeover action was used.

## Tablet — 834×1112

- Green: `runs/tablet-834x1112/01-takeoff-item.png`,
  `02-takeoff-exports.png`, `03-priced-worksheet.png`, `04-quote-handover.png`,
  `05-export-history.png`, `06-material-register.png`, and
  `07-material-register-exported.png`.
- Expected-red: `runs/expected-red-tablet-834x1112/01-before-mutated-expectation.png`.

## Phone — 390×844

- Green: `runs/phone-390x844/01-takeoff-item.png`,
  `02-takeoff-exports.png`, `03-priced-worksheet.png`, `04-quote-handover.png`,
  `05-export-history.png`, `06-material-register.png`, and
  `07-material-register-exported.png`.
- Expected-red: `runs/expected-red-phone-390x844/01-before-mutated-expectation.png`.

The export controls and result states are visible in all three direct viewport
runs. The phone capture shows the project navigation condensed at the edge of
the 390-pixel viewport; the run JSON records document width 390 pixels. The
expected-red screenshots show the deliberately changed item before the
independent reader rejects a numeric XLSX cell expected to be text.
