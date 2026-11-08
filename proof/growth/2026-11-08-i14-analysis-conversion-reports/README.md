# I-14 analysis: i14-conversion-reports, the 2026-10-29 journey, run unchanged

**FAIL** at its first count check: `the-report-is-offered-before-export: 2 report control(s)` (it expects exactly one).

It checks that the DXF, DWG, IFC and vector PDF reports for the demonstration design list each loss with its count before the export and in the notice after it, and each downloaded file, read by a reader that is not X-Ray's (web-ifc, ezdxf, PyMuPDF), keeps what the report says it keeps and lacks what it calls lost.

`browser/i14-conversion-reports.mjs` is a **byte-identical copy** of `proof/growth/2026-10-29-exchange-i14/browser/i14-conversion-reports.mjs` (SHA-256 starts 3268b9935e76, checked with `cmp`). NOTHING was edited.

Why: Since wave 89 (2026-11-06) the CAD exchange footer holds a second "What ... keeps and does not carry" disclosure (GeoJSON), so the journey's locator `details.conversion-report > summary` matches two. The app is right; the journey's locator was one disclosure short. Behind it the journey has a second stale expectation (the macron name no longer prints as a question mark since the Unicode PDF font; the D-03 re-proof of 2026-10-30 already corrected that, see `../2026-10-30-w-editor-d03-i14-unicode/`). A copy with only the locator fixed is in `../2026-11-08-i14-analysis-conversion-reports-derived/browser/step-1-selector-only/` and fails at that second check, which is how the second cause was measured, not guessed.

Run on 2026-11-08 on the integration tip bdcfbb130 (wave 111), one browser job at a time on my dev server (port 8127), from `browser/`: `node i14-conversion-reports.mjs --base=http://127.0.0.1:8127/`. Green run only; the package's own red runs (deliberate breaks of src) were not repeated.

Console output of the run:

```
# i14-conversion-reports.mjs.out.txt
desktop-1280x800: the-report-is-offered-before-export: 2 report control(s)
```

Captures: 0 PNG. None: the run stopped at its first check, before its first capture.

What the whole analysis found, the verdict and the questions: `../2026-11-08-i14-analysis/README.md`.
