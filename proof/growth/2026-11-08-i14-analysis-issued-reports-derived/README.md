# I-14 analysis: issued-reports with the device-frame step switched off

**PASS** at desktop 1280x800, tablet 834x1112 and phone 390x844 (12 captures, 4 per size; every capture was inspected).

It checks that the issue-set PDF report (scope, page counts, the one text that prints as a question mark) before the export, the notice after it, and the recreated issued sheet PDF's report and notice; the PDFs are read by pdfjs-dist.

`browser/issued-reports.mjs` is a **derived copy** of `proof/growth/2026-10-30-exchange-i14-issued-reports/browser/issued-reports.mjs` (that file's SHA-256 starts f07aa8b25c65); the exact `diff -u` is in `browser/diffs/`.

Why: A derived copy: the unchanged 2026-10-30 file with ONE line changed (`if (false && spec.name === "desktop-1280x800" && !red) {` around the device-frame step), a marker comment on top, and the exact `diff -u` in `browser/diffs/issued-reports.mjs.diff`. The phone run is the journey's own plain 390x844 viewport, look only.

Run on 2026-11-08 on the integration tip bdcfbb130 (wave 111), one browser job at a time on my dev server (port 8127), from `browser/`: `node issued-reports.mjs --base=http://127.0.0.1:8127/`. Green run only; the package's own red runs (deliberate breaks of src) were not repeated.

Console output of the run:

```
# issued-reports.mjs.out.txt
I-14 issue-report proof passed at desktop-1280x800 and tablet-834x1112 and phone-390x844.
```

Captures: 12 PNG

What the whole analysis found, the verdict and the questions: `../2026-11-08-i14-analysis/README.md`.
