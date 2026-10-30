# Setup attempts

These setup attempts did not produce a passing row result:

- Expected-red r1 stopped before browser launch because the new runner resolved the repository root one directory too high. Its finally source restore passed. The corrected run is r2.
- Green r1 and r2 stopped before browser launch because Fast CDP found existing temp profiles from Oct 27. No matching Chrome process was running. The old profiles were left untouched; later runs use a b614-specific profile prefix.
- Green r3 passed the five regular feature operations/screenshots but failed its first MVA condition because the iframe showed the existing Read-Only Mode lease instead of the form. No browser errors were reported. Its captures were reviewed; the raw lease reference image is preserved in the local temporary review folder and a redacted image is in the proof package.
- Green r4 passed the full desktop journey, including both MVA frame states, and the full 834x1112 tablet journey.

The failed runs are retained as diagnostics, not counted as passing evidence. See the command logs in this folder and the per-run browser results.
