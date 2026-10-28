# R-01 viewer dependency reproof

This package re-proves the R-01 viewer behavior after the T7 change to `SourceBuildingViewer.tsx`. The run is pinned to code commit `8fe4fd11d7a87e74a8cefe38e93114fd1f17ba86` on `feature/t7-review-fixes`; the green run recorded no modified source paths.

## Results

- Green: 8 viewer journeys, 138 checks, 48 captures, and 0 browser errors.
- Expected red: 6 checks before failure and 2 captures. A temporary no-op Fit handler caused `fit-restores-the-opening-view` to fail on the traced synthetic plan, as expected. `SourceModelViewer.tsx` was restored byte-for-byte before the green run.
- Viewports: desktop 1280x800 and tablet 834x1112, including real pointer and keyboard navigation, Fit, zoom, pan, and alternate-aspect Fit checks.
- Models: the synthetic printed-scale plan, authored demonstration design, and bundled Ruffles sample reconstruction.

## Visual review and limits

Every captured screenshot was read in the inspection sheets under `inspection/`. The sheets map back to each screenshot manifest and include each capture once. These are local browser checks on a synthetic plan and bundled demonstration/sample models; they are not customer-plan evidence or a production claim.

`node verify.mjs` validates the run results, source pin, screenshot hashes, capture-to-sheet mapping, and complete package index without installing packages.

proof-expiry-after-reproof.log records the unchanged chief register pin: the old R-01/R-02 pins at b13d9c82 still report expired, and R-14 remains partial and stale. The new R-01/R-02 packages provide fresh branch evidence for the chief to re-pin; this lane did not edit the register.
