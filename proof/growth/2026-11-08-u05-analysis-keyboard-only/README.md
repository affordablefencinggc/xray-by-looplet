# U-05 analysis: the core workflow with the keyboard alone (2026-11-09)

Proof only; nothing here ticks a row; Jev review is pending and nothing here is an approval. The reading, the verdict and the other probes are in `../2026-11-09-u05-analysis/README.md`.

## What it is

`browser/keyboard-only-journey.mjs` does the core workflow of the cited U-06 journey with **no mouse and no touch at all**: only Tab, Shift+Tab, typed text, Enter, Space, the arrow keys and the letter L (the Run tool's own shortcut). It opens a drawing, goes to Takeoff, types the known distance (4), presses Pick two points, steers the plan's cross-hair with the arrow keys onto the two ends of a 400 pt line (Shift+arrow 40 px, arrow 4 px, Alt+arrow 1 px, as the keyboard placement of 2026-10-29 provides) and places each point with Enter, chooses the scale evidence with Space, locks the scale, presses L, places the two ends of a run and finishes it with Enter (a 4 m run), goes to Estimate, opens Import price sheet, chooses a file, fills the form, reviews the import and saves the reviewed price book (ending at "Library (1)"). The two file choosers are the browser's own: Playwright answers each with the synthetic fixture (`../2026-10-29-u05-keyboard-points/fixture/u05-synthetic-4m-plan.pdf` and `../2026-10-22-e14-cost-control/fixtures/e14-aud.csv`); nothing else is set programmatically. Every step is recorded (ok, or the first line of its error, and the number of Tab presses it took) and the run goes on after a failure, so one failing step does not hide the rest. The steering helpers (`tabTo`, `steer`) are those of `../2026-10-29-u05-keyboard-points/browser/u05-keyboard-points.mjs`, the harness the register cites for keyboard placement.

## Result on the tip (the final run)

`browser/keyboard-only-final.json` and `.out.txt` (the final run, on the integration tip `126d1248e`, headless, 1280x800 and 834x1112, fresh browser context per size): **24 of 24 steps at both sizes, 0 browser errors, 174 Tab presses at 1280x800 and 162 at 834x1112.**

| Step | Tab presses 1280 | 834 |
|---|---|---|
| Tab to Open drawing (the first control reached from the top of the page) | 20 | 20 |
| Enter: the file chooser opens and the drawing loads | 0 | 0 |
| Tab to the Takeoff tab, Enter | 13 | 10 |
| Tab to the known distance field, type 4 | 33 | 30 |
| Tab to Pick two points, Enter | 2 | 2 |
| Shift+Tab back to the plan | 13 | 13 |
| steer and place the two calibration points (arrow keys, Enter): "Calibration point 2 of 2 placed" | 0 | 0 |
| Tab to the scale evidence, Space; Tab to Lock scale, Enter: metres per unit 0.01 | 17 + 1 | 17 + 1 |
| Shift+Tab back to the plan, L, place the two ends, Enter: a 4 m run | 13 + 0 | 13 + 0 |
| Tab to the Estimate tab, Enter | 25 | 22 |
| Tab to Import price sheet, Enter; Tab to Choose CSV or Excel workbook, Enter (chooser) | 13 + 2 | 10 + 2 |
| Price book name, Supplier, Currency code typed | 5 + 1 + 1 | 5 + 1 + 1 |
| Tax basis: the Down arrow, value read back "exclusive"; Tax percent; Effective date (value read back "2026-10-22"); Source reference | 2 + 1 + 1 + 2 | 2 + 1 + 1 + 2 |
| Tab to Review import, Enter; Tab to Save reviewed price book, Enter: Library (1) | 8 + 1 | 8 + 1 |

Captures (`runs/final/<size>/`): `01-drawing-open`, `02-scale-locked`, `03-run-measured`, `04-price-book-saved`. **Opened:** `runs/tip8/tablet-834x1112/03-run-measured.png` (the 4.00 m run, the cross-hair snapped to the line end, its announcement, the plan's blue focus ring), `runs/tip8/desktop-1280x800/02-scale-locked.png` (LOCKED, "1 unit = 0.01 m"), `runs/tip6/desktop-1280x800/04-price-book-saved.png` (the saved "Keyboard price book", tax excluded, effective 2026-10-22), and `runs/tip4/tablet-834x1112/04-price-book-saved.png` (the screen after the fourth run's blocked review, see below). The final run's own captures (`runs/final`) were checked by their recorded names and checks, the final run is the same script as the run of `tip8`; the two earlier runs' captures are kept (`tip4`, `tip6`, `tip8`); the other runs' captures were deleted because they only showed a harness failure.

## What the runs found (the script's history, said plainly)

The journey took eight runs on `b6683c9d2`; a ninth, the final run, repeated the eighth on the merged tip `126d1248e` (row 9 below). Seven of the first eight failed for reasons in my script, not in the app, and each fix is in the script's comments; the app was changed by none of them. All the result files are kept (`keyboard-only-tip*.*`, `keyboard-only-final.*`).

| Run | Result | Cause |
|---|---|---|
| 1 | 1280: 15 of 24; 834: hung until the 25-minute cap, no result file | the script looked for the file `<input>`, which is `hidden` (the keyboard reaches the button "Choose CSV or Excel workbook"); every later step failed, 200 Tab presses each |
| 2 | 1280: 16 of 24; 834: 22 of 24 | the file chooser was lost at 1280x800 (see run 5); Tax percent was filled before a tax basis was chosen, and that field only exists once a basis is chosen |
| 3 | same | typed "e" into the Tax basis select; its options are "Unspecified", "Tax excluded", "Tax included", so nothing matched: the Down arrow is used now, and the value read back |
| 4 | 23 of 24 at both sizes | the Effective date is a date input: typed ISO text, which a keyboard cannot do |
| 5 | 1280: 16 of 24; 834: 22 of 24 | the date, typed in month-day-year order, read back "22026-02-10": **this machine's browser locale is day first** (Australian); the order is now derived with `Intl.DateTimeFormat(navigator.language).formatToParts`; and the chooser was lost twice at 1280x800 |
| 6 | 1280: **24 of 24**; 834: 15 of 24 | the chooser was lost at the SECOND chooser at 834x1112 |
| 7 | 834 only: 18 of 24 | the chooser was lost twice (40 s each) at the FIRST chooser |
| 8 | **24 of 24 at both sizes** | the file chooser is intercepted by a listener registered at page creation (`page.on("filechooser")`), not by `page.waitForEvent` inside `Promise.all` with the key press |
| 9 (final, on `126d1248e`) | **24 of 24 at both sizes**, the same Tab count at every step as run 8 | none: the same script on the merged tip |

**The one that looked like a barrier and was not:** "Enter on the focused Open drawing button opens no file chooser at 1280x800" (runs 2, 3 and 5). `browser/diag-open-drawing.mjs` (look only) Tabs to the button, presses Enter, then Space, then clicks it with the pointer, at both sizes: **Enter, Space and the pointer each opened the chooser, at both sizes** (`diag-open-drawing-tip.out.txt`). The loss moved between steps and sizes from run to run (the first chooser at 1280x800 in runs 2, 3, 5; the second chooser at 834x1112 in run 6; the first chooser at 834x1112 in run 7), so it is the harness: with `Promise.all([page.waitForEvent("filechooser"), press()])` the interception can be switched on after the key press has already opened the native chooser, which headless Chrome discards, and no event arrives. Run 8 removed it and lost none. I did not find a way to prove the race itself (I would have to slow the CDP command), so "a Playwright race" is the explanation that fits all nine runs, not a measured cause.

## What this does not prove

That a person with a screen reader can do it (the arrow-key steering relies on the announcement being read: it is a live region, which the cited keyboard proof checks, and not tested with a real reader); that the 3D viewer, the Design canvas beyond a wall, or keyboard vertex editing can be used without a pointer (the register lists them as remaining); the date entry depends on the browser's locale order (derived here, but only this machine's locale, day first, was run); the plan's keyboard cross-hair was steered by a script that reads the announced coordinates and computes the keys, which a person does by eye.
