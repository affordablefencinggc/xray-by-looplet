# I-14 analysis: i14-conversion-reports, the 2026-10-30 copy with two lines changed

**PASS: 34 checks, 12 captures** (6 at desktop 1280x800, 6 at tablet 834x1112; every capture was inspected).

It checks that the DXF, DWG, IFC and vector PDF reports for the demonstration design list each loss with its count before the export and in the notice after it, and each downloaded file (web-ifc, ezdxf, PyMuPDF) keeps what the report says it keeps and lacks what it calls lost.

`browser/i14-conversion-reports.mjs` is a **derived copy** of `proof/growth/2026-10-30-w-editor-d03-i14-unicode/browser/i14-conversion-reports.mjs` (that file's SHA-256 starts 71411359dc03); the exact `diff -u` is in `browser/diffs/`.

Why: A derived copy: the unchanged 2026-10-30 file with ONLY the two lines that find the CAD report changed (`details.conversion-report[data-conversion-report~="dxf"]` instead of every `details.conversion-report`), a marker comment on top, and the exact `diff -u` in `browser/diffs/i14-conversion-reports.mjs.diff`. `browser/step-1-selector-only/` keeps the earlier derived run (the 2026-10-29 file with the same two lines), its console, its evidence and its four captures: it fails at the macron check, which is why this copy is built on the 2026-10-30 file.

Run on 2026-11-08 on the integration tip bdcfbb130 (wave 111), one browser job at a time on my dev server (port 8127), from `browser/`: `node i14-conversion-reports.mjs --base=http://127.0.0.1:8127/`. Green run only; the package's own red runs (deliberate breaks of src) were not repeated.

Console output of the run:

```
# i14-conversion-reports.mjs.out.txt
I-14 PASS: 34 checks, 12 captures
```

Captures: 12 PNG

What the whole analysis found, the verdict and the questions: `../2026-11-08-i14-analysis/README.md`.
