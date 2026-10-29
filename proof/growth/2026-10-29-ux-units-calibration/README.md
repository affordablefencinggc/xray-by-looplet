# U-11 delivery 3: calibration in feet and inches, and imperial printed scales (w-services, 2026-10-29)

Branch `feature/ux-units-calibration`, from integration 558acd24, with U-11 delivery 2 (45c01b1be) merged in at 98ad6048c.
Delivery 2 is not on 558acd24 yet. Merging this branch brings delivery 2 with it.
- Code commit: 458596769.
- Proof commits: 0c4d12234 (green), 56b5d767c (red).
- Re-proofs: 0b17472e9.

## What changed

- Known distance, two-point calibration (`CalibrationPanel.tsx`, `checkKnownDistance`):
  - With ft or in in the Unit box, the distance can be typed as written on a drawing: 13' 1 1/2", 13'-6", 6", 13 ft 1.5 in.
  - It is read exactly, as a whole number of inches: 13' 1 1/2" = 157.5 in = 13.125 ft.
  - A plain number reads in the Unit box as before.
  - In a metric Unit box, feet and inches are refused and the message says to choose ft.
  - With imperial chosen in Settings, the Unit box lists ft and in first and starts on ft. In `Studio.tsx` it follows the
    choice while still on the default.
- Imperial printed scales (`printedScaleText.ts`, `PrintedScaleAction.tsx`):
  - The sheet's text is searched for imperial architect's and engineer's scales as well as 1:n. Examples: 1/4" = 1'-0",
    3/4"=1'-0", 1" = 20'-0", 1-1/2" = 1'-0".
  - Typographic feet and inch marks are read too. PDF text often turns ' into a right quote.
  - A found scale is named as printed with its ratio: "Scale text found on this sheet: 1/4" = 1'-0" (1:48)". The field
    gets 48.
  - The ratio field now takes 100, 1:100 or an imperial scale, and says what an imperial one reads as:
    `1/8" = 1'-0" reads as 1:96.`
  - Applying uses the ratio. The evidence names the printed imperial scale when one was typed; that wording is in the code but is not exercised by the browser run, which applies a found scale.
- `units.ts` gains:
  - `parseFeetAndInches`: exact inches; a plain number is refused, so the Unit box decides
  - `readPrintedScale`: 100, 1:100, or an imperial scale; denominator 1 to 100000, as before

What is saved does not change kind. A two-point candidate keeps the typed distance in the unit chosen (13.125 ft), as
calibrations always have; the scale itself is metres per unit. A printed scale is saved as its ratio.

## Tests (hand-worked figures in the comments)

- `src/studio/units.test.ts` (now registered on this base) gains 2 tests.
  - Feet and inches in every written form: 13' 1 1/2" = 157.5 in; 13' = 156; 6" = 6; 3/8" = 0.375; 12.5' = 150.
  - Refusals: plain number, 12' 13", zero, negative, 1/0".
  - Printed scales: 1/4" = 1'-0" = 48; 1" = 20' = 240.
- `src/studio/printedScaleText.test.ts` gains 3 tests:
  - imperial scales found and counted beside metric ones, named as printed
  - the field reads them and says what they read as
  - typographic marks
- `src/studio/calibrationPanel.test.ts` gains 4 tests:
  - 13' 1 1/2" in ft = 13.125 and in in = 157.5
  - written-out feet and inches
  - the metric box says to choose ft
  - bad feet and inches refused
  - ft listed first and selected when imperial is chosen, with a feet-and-inches example in the box
  This suite now compiles units.ts beside the panel.

Red runs:
- Red before the code: `tests/red-before-code.log`.
- Break A, `tests/red-break-imperial-scale-text.log`: imperial scales on a sheet are not read. 2 tests go red.
- Break B, `tests/red-break-feet-inches-distance.log`: feet and inches are not read in a ft box. 1 test goes red.

Gates, `tests/gates.log`, at 0b17472e9:
- run-src-tests: 5177 tests, 5176 pass, 0 fail, 1 skipped
- tsc: clean
- build: passes
- planning suites: 34 of 34

## Browser journey

`browser/units-calibration.mjs` runs headless installed Chrome at 1280x800 and 834x1112 with a fresh profile, the real
file chooser, mouse picks on the drawing, and real clicks and typing.

The fixture is `fixture/synthetic-imperial-two-sheet.pdf`, made by `fixture/make-imperial-fixture.mjs`. It is a
synthetic US Letter landscape sheet set.
- Page 1 prints SCALE: 1/4" = 1'-0" and a 360 pt line labelled 20'-0".
- Page 2 has no scale, a 400 pt line A labelled 13' 1 1/2", and a 200 pt line B.

Steps:
1. Choose Imperial, open the drawing, go to Takeoff.
2. Page 1:
   - The card says "Scale text found on this sheet: 1/4" = 1'-0" (1:48)", and the field holds 48.
   - Apply printed scale: "Scale set: 1:48 - Sheet 1" (the screen uses a middle dot).
   - The 20'-0" line measures 20' 0". Hand check: 360 pt x 48 / 72 = 240 in.
3. Page 2: typing 1/8" = 1'-0" into the field shows "1/8" = 1'-0" reads as 1:96." It is not applied.
4. Page 2, two-point calibration:
   - The Unit box lists ft, in, m, cm, mm and is on ft.
   - Type 13' 1 1/2", pick the ends of line A, then lock.
   - Metres per unit = 4.0005 / 400.
   - Line B, half of A, measures 6' 6 3/4". Hand check: 78.75 in.

Runs:
- Green: `browser/units-calibration.json`, PASS at both sizes, no browser errors. 5 captures per size, all read.
  - The first green attempt at 458596769 timed out at its first navigation while the dev server rebuilt after the
    branch switch. Its evidence file was overwritten by the next attempt.
  - The next attempt passed and is committed at a86fbdacf.
  - The harness was then changed to capture the found-scale note before checking it, so that a red run pictures the
    wrong note. It was re-run green at 0c4d12234. Three captures differ in hash from the first green run; I read them
    again and their content is the same.
- Red, break A: `browser/units-calibration-red-imperial-scale-text.json`, RED-AS-EXPECTED at both sizes. The card
  says "No scale text was found on this sheet". Captures are in `runs-red-imperial-scale-text/`, read.
- Red, break B: `browser/units-calibration-red-feet-inches-distance.json`, RED-AS-EXPECTED at both sizes. 13' 1 1/2"
  is refused and Pick two points stays off. Captures are in `runs-red-feet-inches-distance/` (04 read at both sizes).

## Rows this expires (proof-expiry --register)

T-01, T-09 and D-02 (Studio.tsx) and D-09 (CalibrationPanel.tsx) were re-run in metric. All PASS at both sizes:
- `proof/growth/2026-10-29-ux-units-calibration-reprove-T-01`
- `proof/growth/2026-10-29-ux-units-calibration-reprove-T-09`
- `proof/growth/2026-10-29-ux-units-calibration-reprove-D-02`
- `proof/growth/2026-10-29-ux-units-calibration-reprove-D-09`

The harnesses are unchanged. T-09 tablet logged the intermittent ERR_FILE_NOT_FOUND once again; that attempt is kept.

The register also lists E-01 to E-05, E-07 and E-10 to E-13 as expired by PriceBookPanel.tsx. That is delivery 2's
change. The chief re-pins those E rows when delivery 2 is merged.

## Not done

- Applying a typed imperial scale still assumes the PDF is printed at its original size, as the 1:n path does.
- The calibration evidence lines still show "1 unit = 0.0167 m" (metres per drawing unit).
- The "Scale set: 1:48" line shows the ratio, not the imperial scale it came from.
- Scales in a scale bar drawing (not text) are not read.
- A scan or raster PDF has no text to search.

## Proposed register wording (U-11, append)

"Calibration 2026-10-29 (w-services): with ft or in chosen (the default box when imperial is chosen), the known
distance can be typed in feet and inches as written on a drawing (13' 1 1/2", 13'-6", 6"). It is read exactly in
inches, so 13' 1 1/2" = 13.125 ft. Imperial printed scales are read from a sheet's text and from the ratio field:
1/4" = 1'-0" is 1:48, 1" = 20'-0" is 1:240. The card names the scale as printed with its ratio. A synthetic Letter
sheet at 1/4" = 1'-0" measures its 20'-0" line as 20' 0", and a sheet calibrated on 13' 1 1/2" measures a half-length
line as 6' 6 3/4". Green at both sizes; red at both sizes with either reader disconnected. Code commit 458596769. Proof:
proof/growth/2026-10-29-ux-units-calibration/README.md.
Remaining:
- scale bars drawn as graphics
- scanned sheets
- the calibration panel's metres-per-unit line
- Design, Visualise, Checks, worksheets and sheet PDFs (still metric)
- a per-user setting once accounts exist"
