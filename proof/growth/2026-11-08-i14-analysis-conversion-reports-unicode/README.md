# I-14 analysis: i14-conversion-reports, the 2026-10-30 D-03 re-proof copy (corrected for the Unicode PDF font), run unchanged

**FAIL** at the same first count check: `the-report-is-offered-before-export: 2 report control(s)`.

It checks that the same as the 2026-10-29 journey, with the PDF design name now expected to print as typed (a macron) and the PDF report to list only the editable design as lost.

`browser/i14-conversion-reports.mjs` is a **byte-identical copy** of `proof/growth/2026-10-30-w-editor-d03-i14-unicode/browser/i14-conversion-reports.mjs` (SHA-256 starts 71411359dc03, checked with `cmp`). NOTHING was edited.

Why: The same cause as `../2026-11-08-i14-analysis-conversion-reports/`: the second disclosure in the CAD exchange footer. This copy has the macron expectation already corrected, so the locator is the only thing left. The `verify/` readers are byte-identical copies too (`cmp`).

Run on 2026-11-08 on the integration tip bdcfbb130 (wave 111), one browser job at a time on my dev server (port 8127), from `browser/`: `node i14-conversion-reports.mjs --base=http://127.0.0.1:8127/`. Green run only; the package's own red runs (deliberate breaks of src) were not repeated.

Console output of the run:

```
# i14-conversion-reports.mjs.out.txt
desktop-1280x800: the-report-is-offered-before-export: 2 report control(s)
```

Captures: 0 PNG. None: the run stopped at its first check, before its first capture.

What the whole analysis found, the verdict and the questions: `../2026-11-08-i14-analysis/README.md`.
