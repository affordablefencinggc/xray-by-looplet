# R-02 viewer dependency reproof

This package re-proves R-02 walking and flying behavior after the T7 change to `SourceBuildingViewer.tsx`. The green run and desktop expected-red runs record source commit `8fe4fd11d7a87e74a8cefe38e93114fd1f17ba86`; the tablet expected-red runs record later proof-only tip `fdeaa64374584ed437654ee2be5e1ca912987948`. `verify.mjs` confirms the R-02 source files are unchanged between those commits, and the green run recorded no modified source paths.

## Results

- Green: 4 viewer journeys, 106 checks, 38 captures, and 0 browser errors.
- Expected red A: disabling collision caused the Ground FFL check to fail after movement dropped below 0.000 m at desktop and tablet; 15 checks and 3 captures per viewport.
- Expected red B: forcing the blocked signal to `false` while retaining physical collision made the west-wall check report `never blocked` at desktop and tablet; 19 checks and 5 captures per viewport.
- All red mutations were restored byte-for-byte; the green run uses the original collision source.
- Viewports: desktop 1280x800 and tablet 834x1112. The green run includes fly movement, floor-picker and level checks, walls, window, closed and open door behavior, floor-edge behavior, and supported-level selection.

## Visual review and limits

Every captured screenshot was read in the inspection sheets under `inspection/`. The sheets map back to each screenshot manifest and include each capture once. These are local browser checks on the demonstration design and bundled authored model; they are not customer-plan evidence or a production claim.

`node verify.mjs` validates the run results, source pin, screenshot hashes, capture-to-sheet mapping, and complete package index without installing packages.