# R-01 current-code reproof

This package refreshes the expired R-01 browser evidence after the 2026-10-28 viewer changes. Code under test is branch HEAD `006b19edc6de9f0427574385adebaa573a90bd64`; the H1 proof commit and H2 pin commit are recorded in `verification.log`.

The green Chromium journey covers four loaded models at 1280x800 and 834x1112: the synthetic plan trace, the demonstration design, that authored design in Visualise, and the bundled public Ruffles reconstruction. It records 8 walks, 138 checks, 48 captures and zero browser errors.

The expected-red control temporarily removes the orbit-target reset from Fit, runs the browser regression at each viewport, and restores `SourceModelViewer.tsx` byte-for-byte. Both red reports fail at `fit-restores-the-opening-view`; the four red captures and source restoration digest are retained.

All green and expected-red captures were opened and inspected. Evidence is limited to the named sample models and a local development browser. Touch gestures, extreme model extents, customer models, production, native, and hardware behavior are not claimed.
