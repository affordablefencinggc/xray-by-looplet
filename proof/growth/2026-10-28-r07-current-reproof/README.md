# R-07 current high-density PNG proof

Application-source baseline: `e96d7d04efdf2418c5488b4683381859ffb0d844`. The green report is pinned at H1 with no application-source changes. The expected-red report is also pinned at H1 and records the deliberate `SourceBuildingViewer.tsx` section omission; its control restores the file byte-for-byte. The application code remains unchanged from the baseline.

The green browser journey uses the bundled public Ruffles reconstruction at desktop 1280x800 and tablet 834x1112 with device scale factor 2. It records the camera and note, changes the live camera with a real pointer drag, restores the saved camera, and downloads the model PNG. All 16 checks pass. The restored camera is within 0.001 model units of the saved position after the live camera moved by more than 0.5 units.

The desktop canvas is 620x360 CSS pixels and renders at 1240x720; its exported PNG is 1240x916. The tablet canvas is 834x360 CSS pixels and renders at 1668x720; its exported PNG is 1668x916. Both include the exact note `High-density saved view note: west gable` in a 22 px footer font.

The expected-red control removes section state only from the PNG publication, runs both viewports, then restores `SourceBuildingViewer.tsx` byte-for-byte. The downloads remain valid PNGs but lose the recorded-view note because the exported view no longer matches the saved section.

## Checks

- Focused model-view, recorded-PNG and source-building viewer suites: 33 passed, 0 failed.
- `npm run typecheck`: passed.
- Green browser: 2 viewport walks, 16 checks, 10 screenshots and 2 downloaded PNGs; zero browser errors.
- Expected red: 2 viewport walks, one note-match failure at each size, 10 screenshots and 2 downloaded PNGs; zero browser errors.
- All 20 browser screenshots and four downloaded PNGs were visually inspected. Contact sheets and the image index are in `inspection/final/`.

## Boundary

R-07 remains partial. This proof covers one bundled reconstruction and saved-camera PNG output. It does not establish lighting or weather parity, AI-render parity with saved settings, other reconstruction types, native rendering, production use, or hardware performance.

See [the row proof](steps/R-07.md), the machine-readable [green report](browser/r07-current-green.json), the [expected-red report](browser/r07-current-red-section-omitted.json), and [verification log](verification.log).
