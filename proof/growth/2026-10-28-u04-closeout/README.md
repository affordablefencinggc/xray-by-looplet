# U-04 large plan and model navigation closeout

This package refreshes browser evidence for the U-04 synthetic large-plan and large-model journeys at code pin `6fa7908016ad2228d15cf5cbebb8e3c436fe5ec4` (R-07 H2). It adds no application code and installs no packages.

## Results

- The 13-page, roughly 1 MB vector-plan fixture passed the recorded local timing budgets at 1280×800 and 834×1112. Its printed scale was locked and a synthetic 1000-point run measured about 10.08 m.
- The expected-red run tightened every budget to 5%. In both viewports it failed the page-ready, page-turn, median page-turn, zoom and calibrate/measure checks; opening and long-task checks remained within the tightened values.
- A runtime-only 1,180-object reconstruction sample stayed visible through orbit, pan, wheel zoom and Fit in both viewports. Every navigation action met the proof's 3000 ms check. First-frame waits were 13.724 s and 13.887 s and are reported separately; they are not covered by that action check.
- The required multi-view audit captured the desktop app beside phone and tablet frames. The desktop workspace shell was visible. Both device frames reached a read-only session-lock screen because the same project was open in the desktop page. “Take Over Session” and “Retry” were left untouched. This is a partial audit of the app workspace on device sizes; it does not establish responsive behavior for the loaded plan or model.

All timings are observations from these synthetic fixtures and this local browser run. They are not product targets, a hardware guarantee or a production performance claim. The 908 added model objects are synthetic inferred geometry; they are not traced, measured or suitable as a construction model.

## Evidence map

- `steps/U-04.md` records the journey, checks, observed boundaries and capture paths.
- `browser/` contains the green and expected-red browser runners, current reports and multi-view audit runner.
- `runs/`, `runs-red/` and `runs/u04-heavy-model/` contain the 18 browser captures. All 18 were visually inspected; contact sheets are in `inspection/final/`.
- `inspection/multi-view-audit/` contains the desktop, phone-frame and tablet-frame screenshots plus the multi-view report.
- `verify.mjs` checks the code pin, source and fixture hashes, results, expected failures, capture hashes/dimensions and the honest multi-view status.

The chief owns the register, coverage and test manifest. This package does not change them.

The final `node scripts/proof-expiry.mjs` output is saved under `steps/`. U-04 is fresh. Its R-01/R-02 rows still read expired against the old chief-owned register pins, while the current-reproof packages test code pin `006b19edc6de9f0427574385adebaa573a90bd64`; no R-01/R-02 viewer source changed from that code pin to U-04 H1. The chief must repin the register after re-gating. Other stale rows reported by the script remain outside this package's register ownership.
